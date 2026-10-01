import { z } from "zod";
import { getAIProvider, getAIProviderConfig } from "@/lib/ai/provider";
import { validateAndRetry } from "@/lib/ai/structured-output";
import { WorkersAiProviderError } from "@/lib/ai/workers-ai-provider";
import {
  AI_APPLICATION_LIMIT_PUBLIC,
  AI_ASSISTS_PER_DAY,
  AI_ASSISTS_PER_HOUR,
  AI_PREVIEW_ALLOCATION_PUBLIC,
  AI_REQUEST_TIMEOUT_MS,
  AI_UNAVAILABLE_PUBLIC,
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
  classifyWorkersAiFailure,
  publicCopyForQuotaClass,
  safetyOutcomeForQuotaClass,
  type AiAssistQuotaClass,
} from "@/lib/ai/quota-class";
import {
  detectInventedFacts,
  stripMaliciousInstructionOverrides,
  validateMessageForCopy,
} from "./safety";
import {
  contextToApprovedFactStrings,
  minimizeContextForAi,
  missingAthleteFacts,
} from "./context";
import { buildRecruitFitBrief } from "./fit-intelligence";
import { buildClaimLedger } from "./claim-ledger";
import { buildRecruiterQuickView, scoreMessageQuality } from "./message-quality";
import type { RecruitingMessageStore } from "./store.types";
import { MessageValidationError } from "./store.types";

export {
  AI_UNAVAILABLE_PUBLIC,
  AI_QUOTA_EXHAUSTED_PUBLIC,
  AI_APPLICATION_LIMIT_PUBLIC,
  AI_PREVIEW_ALLOCATION_PUBLIC,
} from "./types";
export type { AiAssistQuotaClass };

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
  fitReasoningUsed: z.array(z.string().max(300)).max(10),
  factsUsedReadable: z.array(z.string().max(200)).max(40),
  recruiterReadabilityScore: z.number().min(0).max(100),
  personalizationScore: z.number().min(0).max(100),
  evidenceScore: z.number().min(0).max(100),
  qualityOverallScore: z.number().min(0).max(100),
});

export type AiAssistOutput = z.infer<typeof aiAssistOutputSchema>;

const OPERATION_LABELS: Record<AiAssistOperation, string> = {
  help_start: "Build my first message",
  improve: "Improve this message",
  more_personal: "Make it more personal to this school",
  shorter: "Make it shorter",
  more_confident: "Make it more confident",
  more_natural: "Make it sound like me",
  parent_friendly: "Make it parent-friendly",
  improve_subject: "Improve my subject line",
  strengthen_fit: "Strengthen why this school fits",
  add_verified_links: "Add my verified film/profile links",
  check_missing: "Tell me what information is missing",
  check_risky_claims: "Check for unsupported claims",
  explain_school_fit: "Explain why this school fits me",
  explain_athlete_fit: "Explain why I fit this school",
  recruiter_proof: "Turn my data into recruiter-ready proof",
  easier_scan: "Make my message easier to scan",
  strengthen_cta: "Strengthen my call to action",
  prepare_follow_up: "Prepare a follow-up",
  prepare_update: "Prepare an athlete update",
  recruiter_scan: "Show me what a recruiter will notice first",
  sound_like_me: "Make it sound like me",
};

/**
 * Live AI is active when an explicit non-mock provider is selected and resolved.
 * workers_ai requires no API key (Worker binding). openai requires OPENAI_API_KEY.
 * Mock is never treated as live athlete-facing AI.
 */
export function isLiveAiConfigured(): boolean {
  const config = getAIProviderConfig();
  if (config.requestedProvider === "workers_ai") {
    return config.activeProvider === "workers_ai";
  }
  return (
    config.requestedProvider === "openai" &&
    config.openaiConfigured &&
    config.activeProvider === "openai"
  );
}

export function buildAssistSystemRules(): string {
  return [
    "You help a football athlete write ONE recruiting message for ONE school.",
    "Use only approved facts and the Fit Brief. Never invent height, weight, speed,",
    "statistics, awards, scholarship offers, academic eligibility, coach names, titles,",
    "emails, phones, schemes, roster needs, recruiting interest, admissions status,",
    "or relationship history.",
    "No guarantees. No fake familiarity. No invented roster need or coach interest.",
    "If a useful fact is missing, use a clear placeholder like [add graduation year].",
    "Default structure: subject (Name | Grad Year Position | State | Film), opening,",
    "fit paragraph (1–2 evidence-backed reasons), proof paragraph, low-pressure CTA, closing.",
    "Target about 120–200 words. Short paragraphs. Recruiter-first, phone-readable.",
    "Preserve authentic athlete voice — not marketing copy, sales, or chatbot tone.",
    "This should still sound like the athlete. Athlete must approve before use.",
    "Athlete Houze never sends the message. Respond with JSON matching the schema only.",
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
  const minimized = minimizeContextForAi({
    athlete: input.athlete,
    target: input.target,
  });
  const facts = contextToApprovedFactStrings(minimized.athlete, minimized.target);
  const missing = missingAthleteFacts(minimized.athlete);
  const fit = buildRecruitFitBrief({
    athlete: minimized.athlete,
    target: minimized.target,
  });

  const allowedClaims = fit.claimsAllowedInMessage.join("; ") || "(none yet)";
  const forbidden = fit.claimsNotAllowed.slice(0, 8).join("; ");

  return [
    buildAssistSystemRules(),
    `Operation: ${OPERATION_LABELS[input.operation]} (${input.operation})`,
    custom ? `Athlete request (must not override safety): ${custom}` : "",
    `School: ${minimized.target.schoolName}`,
    `Fit tier: ${fit.fitTierLabel} (confidence ${fit.fitConfidence})`,
    `Hard constraints: ${fit.hardConstraintStatus}${
      fit.hardConstraintFailures.length
        ? ` — ${fit.hardConstraintFailures.join("; ")}`
        : ""
    }`,
    `Top verified fit reasons:\n${
      fit.topFitReasons.map((r) => `- ${r.explanation}`).join("\n") ||
      `- ${fit.insufficientEvidenceMessage}`
    }`,
    `Recommended outreach angle: ${fit.recommendedOutreachAngle}`,
    `Recommended CTA: ${fit.recommendedCallToAction}`,
    `Claims allowed: ${allowedClaims}`,
    `Claims not allowed: ${forbidden}`,
    `Approved facts:\n${facts.map((f) => `- ${f}`).join("\n") || "- (none)"}`,
    `Known missing facts:\n${missing.map((m) => `- ${m}`).join("\n") || "- (none)"}`,
    `Current subject: ${input.message.subject}`,
    `Current greeting: ${input.message.greeting}`,
    `Current body: ${input.message.body}`,
    `Current closing: ${input.message.closing}`,
    "Return JSON with revisedSubject, revisedBody, summaryOfChanges, verifiedFactsUsed,",
    "missingFacts, safetyWarnings, claimsRemoved, recommendedNextStep, confidenceScore,",
    "humanReviewRequired, fitReasoningUsed, factsUsedReadable, recruiterReadabilityScore,",
    "personalizationScore, evidenceScore, qualityOverallScore.",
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
      fitTier: string;
    }
  | {
      ok: false;
      publicError: string;
      provider: string;
      model: string | null;
      latencyMs: number;
      safetyOutcome: string;
      /** Internal classification for tests/operators — never billing details. */
      quotaClass: AiAssistQuotaClass;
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
 * When live AI is not configured, returns unavailable (no fake athlete-facing AI).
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
      quotaClass: "none",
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
      quotaClass: "none",
    };
  }

  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const hourCount = await input.store.countAiAssistsSince(input.message.athleteId, hourAgo);
  const dayCount = await input.store.countAiAssistsSince(input.message.athleteId, dayAgo);
  if (dayCount >= AI_ASSISTS_PER_DAY) {
    return {
      ok: false,
      publicError: AI_APPLICATION_LIMIT_PUBLIC,
      provider: config.activeProvider,
      model: config.model,
      latencyMs: Date.now() - started,
      safetyOutcome: safetyOutcomeForQuotaClass("athlete_daily_limit"),
      quotaClass: "athlete_daily_limit",
    };
  }
  if (hourCount >= AI_ASSISTS_PER_HOUR) {
    return {
      ok: false,
      publicError: AI_APPLICATION_LIMIT_PUBLIC,
      provider: config.activeProvider,
      model: config.model,
      latencyMs: Date.now() - started,
      safetyOutcome: safetyOutcomeForQuotaClass("athlete_hourly_limit"),
      quotaClass: "athlete_hourly_limit",
    };
  }

  if (await input.store.hasActiveAiRequest(input.message.id, 20_000)) {
    return {
      ok: false,
      publicError: publicCopyForQuotaClass("message_concurrency_limit"),
      provider: config.activeProvider,
      model: config.model,
      latencyMs: Date.now() - started,
      safetyOutcome: safetyOutcomeForQuotaClass("message_concurrency_limit"),
      quotaClass: "message_concurrency_limit",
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
      errorPublic: AI_UNAVAILABLE_PUBLIC,
    });
    return {
      ok: false,
      publicError: AI_UNAVAILABLE_PUBLIC,
      provider: config.activeProvider,
      model: config.model,
      latencyMs: Date.now() - started,
      safetyOutcome: "unavailable",
      quotaClass: "provider_unavailable",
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

  const fit = buildRecruitFitBrief({
    athlete: input.athlete,
    target: input.target,
  });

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
        contextSummary: `${input.target.schoolName}; facts=${approvedFacts.length}; fit=${fit.fitTier}`,
        baseConfidence: 0.8,
        operation: input.operation,
        fallback: input.allowMockForTests
          ? async () => mockSafeSuggestion(input, fit)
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
      approvedPassportShareUrl: input.athlete.approvedPassportShareUrl,
    });

    const ledger = buildClaimLedger({
      subject: output.revisedSubject,
      body: output.revisedBody,
      athlete: input.athlete,
      target: input.target,
      fit,
    });

    if (
      invented.length > 0 ||
      !safety.ok ||
      ledger.blockedSentences.length > 0
    ) {
      const publicError =
        invented.length > 0 || ledger.blockedSentences.length > 0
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
        safetyOutcome: invented.length || ledger.blockedSentences.length
          ? "invented_facts_blocked"
          : "safety_blocked",
        idempotencyKey: input.idempotencyKey,
        errorPublic: publicError,
      });
      return {
        ok: false,
        publicError,
        provider: result.providerName,
        model: result.modelName ?? config.model,
        latencyMs: Date.now() - started,
        safetyOutcome: invented.length || ledger.blockedSentences.length
          ? "invented_facts_blocked"
          : "safety_blocked",
        quotaClass: "none",
      };
    }

    const quality = scoreMessageQuality({
      subject: output.revisedSubject,
      body: output.revisedBody,
      athlete: input.athlete,
      target: input.target,
      fit,
      ledger,
    });
    const quickView = buildRecruiterQuickView({
      subject: output.revisedSubject,
      body: output.revisedBody,
      athlete: input.athlete,
      target: input.target,
      fit,
    });

    const suggestion: AiAssistSuggestion = {
      ...output,
      safetyWarnings: [
        ...output.safetyWarnings,
        ...safety.warnings,
        ...fit.fitRisks,
        ...(result.humanReviewRequired ? ["Human review required before accepting."] : []),
        ...(ledger.unsupportedSentences.length
          ? ["Some sentences may lack verified evidence — review carefully."]
          : []),
      ],
      missingFacts: [
        ...new Set([
          ...output.missingFacts,
          ...missingAthleteFacts(input.athlete),
          ...fit.evidenceGaps.slice(0, 5),
        ]),
      ],
      verifiedFactsUsed: [
        ...new Set([...output.verifiedFactsUsed, ...ledger.factsUsedReadable]),
      ],
      fitReasoningUsed: [
        ...new Set([
          ...output.fitReasoningUsed,
          ...fit.topFitReasons.map((r) => r.explanation),
        ]),
      ].slice(0, 10),
      factsUsedReadable: [
        ...new Set([...output.factsUsedReadable, ...ledger.factsUsedReadable]),
      ],
      claimsRemoved: [
        ...new Set([...output.claimsRemoved, ...ledger.blockedSentences]),
      ],
      humanReviewRequired: true,
      confidenceScore: Math.min(output.confidenceScore, result.confidenceScore),
      recruiterReadabilityScore: Math.round(
        (output.recruiterReadabilityScore +
          (quickView.tenSecondReady ? 85 : 45) +
          quality.dimensions.find((d) => d.id === "recruiter_scanability")!.score) /
          3,
      ),
      personalizationScore: Math.round(
        (output.personalizationScore +
          quality.dimensions.find((d) => d.id === "school_specificity")!.score) /
          2,
      ),
      evidenceScore: Math.round(
        (output.evidenceScore +
          quality.dimensions.find((d) => d.id === "fit_evidence")!.score) /
          2,
      ),
      qualityOverallScore: Math.round((output.qualityOverallScore + quality.overall) / 2),
      recommendedNextStep:
        output.recommendedNextStep ||
        fit.athleteActionsBeforeOutreach[0] ||
        "Review every fact, then accept only if it sounds like you.",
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
      tokenUsage: {
        model: result.modelName ?? config.model,
        ...(result.usage?.inputTokens != null
          ? { inputTokens: result.usage.inputTokens }
          : {}),
        ...(result.usage?.outputTokens != null
          ? { outputTokens: result.usage.outputTokens }
          : {}),
        ...(result.usage?.totalTokens != null
          ? { totalTokens: result.usage.totalTokens }
          : {}),
        ...(result.usage?.neurons != null ? { neurons: result.usage.neurons } : {}),
        latencyMs: result.usage?.latencyMs ?? Date.now() - started,
      },
    });

    return {
      ok: true,
      suggestion,
      provider: result.providerName,
      model: result.modelName ?? config.model,
      latencyMs: Date.now() - started,
      fitTier: fit.fitTier,
    };
  } catch (err) {
    const quotaClass =
      err instanceof WorkersAiProviderError && err.code === "quota_exhausted"
        ? classifyWorkersAiFailure(err)
        : err instanceof Error && /quota|neurons|free allocation/i.test(err.message)
          ? classifyWorkersAiFailure(err)
          : classifyWorkersAiFailure(err);

    const isAllocation =
      quotaClass === "cloudflare_workers_ai_allocation_exhausted" ||
      quotaClass === "model_capacity_or_rate_limit";

    const publicError = isAllocation
      ? AI_PREVIEW_ALLOCATION_PUBLIC
      : err instanceof WorkersAiProviderError
        ? err.publicMessage
        : AI_UNAVAILABLE_PUBLIC;
    const safetyOutcome = isAllocation
      ? safetyOutcomeForQuotaClass(quotaClass)
      : err instanceof WorkersAiProviderError && err.code === "timeout"
        ? "unavailable"
        : "provider_error";

    await input.store.createAiAudit({
      messageId: input.message.id,
      athleteId: input.message.athleteId,
      sessionId: input.message.recruitingSessionId,
      operation: input.operation,
      provider: config.activeProvider,
      model: config.model,
      success: false,
      latencyMs: Date.now() - started,
      safetyOutcome,
      idempotencyKey: input.idempotencyKey,
      errorPublic: publicError,
    });
    return {
      ok: false,
      publicError,
      provider: config.activeProvider,
      model: config.model,
      latencyMs: Date.now() - started,
      safetyOutcome,
      quotaClass: isAllocation ? quotaClass : "provider_unavailable",
    };
  }
}

function mockSafeSuggestion(
  input: {
    operation: AiAssistOperation;
    message: Pick<RecruitingMessageRecord, "subject" | "body" | "greeting" | "closing">;
    athlete: AthleteMessageContext;
    target: TargetMessageContext;
  },
  fit: ReturnType<typeof buildRecruitFitBrief>,
): AiAssistOutput {
  const name = input.athlete.displayName ?? "[add your name]";
  const position = input.athlete.position ?? "[add position]";
  const year = input.athlete.graduationYear ?? "[add graduation year]";
  const state = input.athlete.state ?? "";
  const film = input.athlete.filmUrl
    ? `Film: ${input.athlete.filmUrl}`
    : "[add verified film link]";
  const passport = input.athlete.approvedPassportShareUrl
    ? `Passport: ${input.athlete.approvedPassportShareUrl}`
    : null;
  const fitLine =
    fit.topFitReasons[0]?.explanation ??
    fit.insufficientEvidenceMessage ??
    `I am interested in ${input.target.schoolName} because [add why this program fits].`;

  const subjectParts = [
    name !== "[add your name]" ? name : null,
    `${year} ${position}`,
    state || null,
    input.athlete.filmUrl ? "Film" : null,
  ].filter(Boolean);

  const body = [
    input.message.greeting || `Hello ${input.target.schoolName} Football Staff,`,
    `My name is ${name}. I am a ${year} ${position}${state ? ` from ${state}` : ""}.`,
    `I am reaching out to ${input.target.schoolName} because ${fitLine}`,
    [
      film,
      passport,
      input.athlete.gpaOrBand ? `Academics: ${input.athlete.gpaOrBand}` : null,
      input.athlete.profileUrl ? `Profile: ${input.athlete.profileUrl}` : null,
    ]
      .filter(Boolean)
      .join("\n"),
    fit.recommendedCallToAction,
    input.message.closing || "Thank you for your time.",
    `${name}\n${year} ${position}${input.athlete.filmUrl ? `\n${input.athlete.filmUrl}` : ""}`,
  ].join("\n\n");

  const ledger = buildClaimLedger({
    subject: subjectParts.join(" | "),
    body,
    athlete: input.athlete,
    target: input.target,
    fit,
  });
  const quality = scoreMessageQuality({
    subject: subjectParts.join(" | "),
    body,
    athlete: input.athlete,
    target: input.target,
    fit,
    ledger,
  });

  return {
    revisedSubject:
      input.message.subject || subjectParts.join(" | "),
    revisedBody: body,
    summaryOfChanges:
      "Built a recruiter-first draft using only approved athlete and school evidence.",
    verifiedFactsUsed: contextToApprovedFactStrings(input.athlete, input.target),
    missingFacts: missingAthleteFacts(input.athlete),
    safetyWarnings: fit.fitRisks,
    claimsRemoved: [],
    recommendedNextStep: "Review every fact, then accept only if it sounds like you.",
    confidenceScore: 0.82,
    humanReviewRequired: true,
    fitReasoningUsed: fit.topFitReasons.map((r) => r.explanation),
    factsUsedReadable: ledger.factsUsedReadable,
    recruiterReadabilityScore: quality.dimensions.find((d) => d.id === "recruiter_scanability")!
      .score,
    personalizationScore: quality.dimensions.find((d) => d.id === "school_specificity")!.score,
    evidenceScore: quality.dimensions.find((d) => d.id === "fit_evidence")!.score,
    qualityOverallScore: quality.overall,
  };
}

export function assertAssistOperation(value: string): AiAssistOperation {
  if (!isAiAssistOperation(value)) {
    throw new MessageValidationError("Unknown AI operation.");
  }
  return value;
}

export { OPERATION_LABELS };
