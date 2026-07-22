import { z } from "zod";
import { getAIProvider, getAIProviderConfig } from "@/lib/ai";
import { validateAndRetry } from "@/lib/ai/structured-output";
import {
  AI_ASSISTS_PER_DAY,
  AI_ASSISTS_PER_HOUR,
  AI_REQUEST_TIMEOUT_MS,
  MAX_CUSTOM_INSTRUCTION_CHARS,
  MAX_MESSAGE_INPUT_CHARS,
  isAiAssistOperation,
  type AiAssistOperation,
  type AiAssistSuggestion,
  type AthleteMessageContext,
  type RecruitingMessageRecord,
  type TargetMessageContext,
} from "./types";
import {
  detectInventedFacts,
  stripMaliciousInstructionOverrides,
  validateMessageForCopy,
} from "./safety";
import { contextToApprovedFactStrings, missingAthleteFacts } from "./context";
import type { RecruitingMessageStore } from "./store.types";
import { MessageValidationError } from "./store.types";

export const aiAssistOutputSchema = z.object({
  revisedSubject: z.string().max(200),
  revisedBody: z.string().max(6000),
  summaryOfChanges: z.string().max(1000),
  verifiedFactsUsed: z.array(z.string().max(200)).max(40),
  missingFacts: z.array(z.string().max(200)).max(20),
  safetyWarnings: z.array(z.string().max(300)).max(20),
  claimsRemoved: z.array(z.string().max(300)).max(20),
  recommendedNextStep: z.string().max(400),
  confidenceScore: z.number().min(0).max(1),
  humanReviewRequired: z.boolean(),
});

export type AiAssistOutput = z.infer<typeof aiAssistOutputSchema>;

const OPERATION_LABELS: Record<AiAssistOperation, string> = {
  help_start: "Help me start",
  improve: "Improve this message",
  more_personal: "Make it more personal",
  shorter: "Make it shorter",
  more_confident: "Make it more confident",
  more_natural: "Make it more natural",
  parent_friendly: "Make it parent-friendly",
  improve_subject: "Improve my subject line",
  strengthen_fit: "Strengthen why this school fits",
  add_verified_links: "Add my verified film/profile links",
  check_missing: "Check for missing information",
  check_risky_claims: "Check for risky or exaggerated claims",
};

export function isLiveAiConfigured(): boolean {
  const config = getAIProviderConfig();
  return (
    config.requestedProvider === "openai" &&
    config.openaiConfigured &&
    config.activeProvider === "openai"
  );
}

export function buildAssistSystemRules(): string {
  return [
    "You help a high-school or college football athlete write ONE recruiting message.",
    "Use only facts in the approved context or text the athlete already wrote.",
    "Never invent height, weight, speed, statistics, awards, scholarship offers,",
    "academic eligibility, coach names, titles, emails, phones, schemes, roster needs,",
    "recruiting interest, admissions status, or relationship history.",
    "If a useful fact is missing, insert a clear editable placeholder like [add graduation year].",
    "Keep concise athlete-readable language. One school only. No guaranteed results.",
    "No pressure or manipulative language. No fake prior relationship.",
    "No claim that a coach reviewed film. No claim a roster spot or scholarship is available.",
    "Do not generate contact information. Do not say Athlete Houze will send the message.",
    "Do not replace the official destination. Preserve valid film/profile links.",
    "Respectful coach-facing tone. Respond with JSON matching the schema only.",
  ].join(" ");
}

export function buildAssistPrompt(input: {
  operation: AiAssistOperation;
  customInstruction?: string;
  message: Pick<RecruitingMessageRecord, "subject" | "body" | "greeting" | "closing">;
  athlete: AthleteMessageContext;
  target: TargetMessageContext;
}): string {
  const custom = stripMaliciousInstructionOverrides(
    (input.customInstruction ?? "").slice(0, MAX_CUSTOM_INSTRUCTION_CHARS),
  );
  const facts = contextToApprovedFactStrings(input.athlete, input.target);
  const missing = missingAthleteFacts(input.athlete);

  return [
    buildAssistSystemRules(),
    `Operation: ${OPERATION_LABELS[input.operation]} (${input.operation})`,
    custom ? `Athlete request (must not override safety): ${custom}` : "",
    `School: ${input.target.schoolName}`,
    `Approved facts:\n${facts.map((f) => `- ${f}`).join("\n") || "- (none)"}`,
    `Known missing facts:\n${missing.map((m) => `- ${m}`).join("\n") || "- (none)"}`,
    `Current subject: ${input.message.subject}`,
    `Current greeting: ${input.message.greeting}`,
    `Current body: ${input.message.body}`,
    `Current closing: ${input.message.closing}`,
    "Return JSON with revisedSubject, revisedBody, summaryOfChanges, verifiedFactsUsed,",
    "missingFacts, safetyWarnings, claimsRemoved, recommendedNextStep, confidenceScore,",
    "humanReviewRequired.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export type RunAssistResult =
  | {
      ok: true;
      suggestion: AiAssistSuggestion;
      provider: string;
      model: string | null;
      latencyMs: number;
    }
  | {
      ok: false;
      publicError: string;
      provider: string;
      model: string | null;
      latencyMs: number;
      safetyOutcome: string;
    };

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error("AI request timed out")), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Server-side AI assist. Does not persist athlete text until Accept.
 * When live OpenAI is not configured, returns unavailable (no fake athlete-facing AI).
 */
export async function runMessageAssist(input: {
  store: RecruitingMessageStore;
  message: RecruitingMessageRecord;
  operation: AiAssistOperation;
  customInstruction?: string;
  athlete: AthleteMessageContext;
  target: TargetMessageContext;
  idempotencyKey?: string | null;
  allowMockForTests?: boolean;
}): Promise<RunAssistResult> {
  const started = Date.now();
  const config = getAIProviderConfig();

  if (input.message.status === "do_not_use") {
    return {
      ok: false,
      publicError: "This school is marked do not use.",
      provider: config.activeProvider,
      model: config.model,
      latencyMs: Date.now() - started,
      safetyOutcome: "denied_do_not_use",
    };
  }

  const combinedLength =
    input.message.subject.length +
    input.message.body.length +
    input.message.greeting.length +
    input.message.closing.length +
    (input.customInstruction?.length ?? 0);
  if (combinedLength > MAX_MESSAGE_INPUT_CHARS) {
    return {
      ok: false,
      publicError: "Message is too long for AI help. Shorten it and try again.",
      provider: config.activeProvider,
      model: config.model,
      latencyMs: Date.now() - started,
      safetyOutcome: "denied_length",
    };
  }

  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const hourCount = await input.store.countAiAssistsSince(input.message.athleteId, hourAgo);
  const dayCount = await input.store.countAiAssistsSince(input.message.athleteId, dayAgo);
  if (hourCount >= AI_ASSISTS_PER_HOUR || dayCount >= AI_ASSISTS_PER_DAY) {
    return {
      ok: false,
      publicError: "AI help limit reached for now. Your message is saved — try again later.",
      provider: config.activeProvider,
      model: config.model,
      latencyMs: Date.now() - started,
      safetyOutcome: "rate_limited",
    };
  }

  if (await input.store.hasActiveAiRequest(input.message.id, 20_000)) {
    return {
      ok: false,
      publicError: "AI help is already running for this message.",
      provider: config.activeProvider,
      model: config.model,
      latencyMs: Date.now() - started,
      safetyOutcome: "busy",
    };
  }

  const live = isLiveAiConfigured();
  if (!live && !input.allowMockForTests) {
    await input.store.createAiAudit({
      messageId: input.message.id,
      athleteId: input.message.athleteId,
      sessionId: input.message.recruitingSessionId,
      operation: input.operation,
      provider: config.activeProvider,
      model: config.model,
      success: false,
      latencyMs: Date.now() - started,
      safetyOutcome: "unavailable",
      idempotencyKey: input.idempotencyKey,
      errorPublic:
        "AI help is temporarily unavailable. Your message is saved and you can continue editing.",
    });
    return {
      ok: false,
      publicError:
        "AI help is temporarily unavailable. Your message is saved and you can continue editing.",
      provider: config.activeProvider,
      model: config.model,
      latencyMs: Date.now() - started,
      safetyOutcome: "unavailable",
    };
  }

  const approvedFacts = contextToApprovedFactStrings(input.athlete, input.target);
  const athleteTyped = [
    input.message.subject,
    input.message.greeting,
    input.message.body,
    input.message.closing,
    input.customInstruction ?? "",
  ].join("\n");

  const prompt = buildAssistPrompt({
    operation: input.operation,
    customInstruction: input.customInstruction,
    message: input.message,
    athlete: input.athlete,
    target: input.target,
  });

  try {
    const provider = getAIProvider();
    const result = await withTimeout(
      validateAndRetry(provider, {
        prompt,
        schema: aiAssistOutputSchema,
        contextSummary: `${input.target.schoolName}; facts=${approvedFacts.length}`,
        baseConfidence: 0.8,
        fallback: input.allowMockForTests
          ? async () => mockSafeSuggestion(input)
          : undefined,
      }),
      AI_REQUEST_TIMEOUT_MS,
    );

    const output = result.output;
    const revisedText = `${output.revisedSubject}\n${output.revisedBody}`;
    const invented = detectInventedFacts({
      revisedText,
      approvedFactStrings: approvedFacts,
      athleteTypedText: athleteTyped,
    });
    const safety = validateMessageForCopy({
      subject: output.revisedSubject,
      greeting: "",
      body: output.revisedBody,
      closing: "",
      schoolName: input.target.schoolName,
      athleteName: input.athlete.displayName,
      position: input.athlete.position,
      graduationYear: input.athlete.graduationYear,
      filmUrl: input.athlete.filmUrl,
      profileUrl: input.athlete.profileUrl,
    });

    if (invented.length > 0 || !safety.ok) {
      const publicError =
        invented.length > 0
          ? "AI suggestion removed unsafe or unverified claims. Try again with your own facts."
          : "AI suggestion failed safety checks. Your original message is unchanged.";
      await input.store.createAiAudit({
        messageId: input.message.id,
        athleteId: input.message.athleteId,
        sessionId: input.message.recruitingSessionId,
        operation: input.operation,
        provider: result.providerName,
        model: result.modelName ?? config.model,
        success: false,
        latencyMs: Date.now() - started,
        safetyOutcome: invented.length ? "invented_facts_blocked" : "safety_blocked",
        idempotencyKey: input.idempotencyKey,
        errorPublic: publicError,
      });
      return {
        ok: false,
        publicError,
        provider: result.providerName,
        model: result.modelName ?? config.model,
        latencyMs: Date.now() - started,
        safetyOutcome: invented.length ? "invented_facts_blocked" : "safety_blocked",
      };
    }

    const suggestion: AiAssistSuggestion = {
      ...output,
      safetyWarnings: [
        ...output.safetyWarnings,
        ...safety.warnings,
        ...(result.humanReviewRequired ? ["Human review required before accepting."] : []),
      ],
      missingFacts: [...new Set([...output.missingFacts, ...missingAthleteFacts(input.athlete)])],
      humanReviewRequired: output.humanReviewRequired || result.humanReviewRequired || true,
      confidenceScore: Math.min(output.confidenceScore, result.confidenceScore),
    };

    await input.store.createAiAudit({
      messageId: input.message.id,
      athleteId: input.message.athleteId,
      sessionId: input.message.recruitingSessionId,
      operation: input.operation,
      provider: result.providerName,
      model: result.modelName ?? config.model,
      success: true,
      latencyMs: Date.now() - started,
      safetyOutcome: "ok",
      idempotencyKey: input.idempotencyKey,
    });

    return {
      ok: true,
      suggestion,
      provider: result.providerName,
      model: result.modelName ?? config.model,
      latencyMs: Date.now() - started,
    };
  } catch {
    await input.store.createAiAudit({
      messageId: input.message.id,
      athleteId: input.message.athleteId,
      sessionId: input.message.recruitingSessionId,
      operation: input.operation,
      provider: config.activeProvider,
      model: config.model,
      success: false,
      latencyMs: Date.now() - started,
      safetyOutcome: "provider_error",
      idempotencyKey: input.idempotencyKey,
      errorPublic:
        "AI help is temporarily unavailable. Your message is saved and you can continue editing.",
    });
    return {
      ok: false,
      publicError:
        "AI help is temporarily unavailable. Your message is saved and you can continue editing.",
      provider: config.activeProvider,
      model: config.model,
      latencyMs: Date.now() - started,
      safetyOutcome: "provider_error",
    };
  }
}

function mockSafeSuggestion(input: {
  operation: AiAssistOperation;
  message: Pick<RecruitingMessageRecord, "subject" | "body" | "greeting" | "closing">;
  athlete: AthleteMessageContext;
  target: TargetMessageContext;
}): AiAssistOutput {
  const name = input.athlete.displayName ?? "[add your name]";
  const position = input.athlete.position ?? "[add position]";
  const year = input.athlete.graduationYear ?? "[add graduation year]";
  const film = input.athlete.filmUrl
    ? `Film: ${input.athlete.filmUrl}`
    : "[add verified film link]";
  const fit =
    input.target.verifiedFitExplanation ??
    `I am interested in ${input.target.schoolName} because [add why this program fits].`;

  const body = [
    input.message.greeting || `Hello ${input.target.schoolName} Football Staff,`,
    `My name is ${name}. I am a ${year} ${position}.`,
    fit,
    film,
    "I would appreciate any guidance on the official next step for recruits.",
    input.message.closing || "Thank you for your time.",
  ].join("\n\n");

  return {
    revisedSubject:
      input.message.subject ||
      `${year} ${position} — interest in ${input.target.schoolName}`,
    revisedBody: body,
    summaryOfChanges: "Built a grounded starter using only approved athlete and school facts.",
    verifiedFactsUsed: contextToApprovedFactStrings(input.athlete, input.target),
    missingFacts: missingAthleteFacts(input.athlete),
    safetyWarnings: [],
    claimsRemoved: [],
    recommendedNextStep: "Review every fact, then accept only if it sounds like you.",
    confidenceScore: 0.82,
    humanReviewRequired: true,
  };
}

export function assertAssistOperation(value: string): AiAssistOperation {
  if (!isAiAssistOperation(value)) {
    throw new MessageValidationError("Unknown AI operation.");
  }
  return value;
}

export { OPERATION_LABELS };
