import { z } from "zod";
import type { AppReportRow } from "@/db/schema";
import type { StakeholderRole } from "./contract";
import type { SpineMomentumResult } from "./momentum";
import type { AthleteGraphViewModel } from "./graph";
import type { AutopilotPlanView } from "./autopilot";
import { sanitizeUntrustedReportText, redactPii } from "./redaction";

export const stakeholderBriefSchema = z
  .object({
    role: z.enum([
      "athlete",
      "parent",
      "coach",
      "recruiter",
      "sponsor",
      "administrator",
    ]),
    whatChanged: z.string().min(1).max(1000),
    whyItMatters: z.string().min(1).max(1000),
    evidenceEventIds: z.array(z.string()).min(0).max(20),
    nextActions: z.array(z.string().max(400)).max(8),
    uncertainties: z.array(z.string().max(400)).max(8),
    alignWith: z.array(z.string().max(120)).max(8),
    disclaimer: z.string().max(500),
    generator: z.enum(["deterministic", "ai"]),
    generatedAt: z.string(),
    evidenceVersion: z.string(),
  })
  .strict();

export type StakeholderBrief = z.infer<typeof stakeholderBriefSchema>;

const DISCLAIMER =
  "This brief explains verified evidence only. It is not medical, legal, compliance, scholarship, recruiting, or financial advice, and nothing here is a guaranteed outcome.";

function roleFocus(role: StakeholderRole): {
  alignWith: string[];
  actionOwner: string;
} {
  switch (role) {
    case "athlete":
      return { alignWith: ["parent", "coach"], actionOwner: "you" };
    case "parent":
      return { alignWith: ["athlete", "coach"], actionOwner: "your athlete" };
    case "coach":
      return { alignWith: ["athlete", "trainer"], actionOwner: "the athlete" };
    case "recruiter":
      return { alignWith: ["athlete", "coach"], actionOwner: "the program staff" };
    case "sponsor":
      return {
        alignWith: ["athlete", "administrator"],
        actionOwner: "brand partnership lead",
      };
    case "administrator":
      return {
        alignWith: ["athlete", "parent", "coach"],
        actionOwner: "operators",
      };
  }
}

export function buildDeterministicBrief(opts: {
  role: StakeholderRole;
  reports: AppReportRow[];
  momentum: SpineMomentumResult;
  graph: AthleteGraphViewModel;
  autopilot: AutopilotPlanView;
  evidenceVersion: string;
  now?: Date;
}): StakeholderBrief {
  const focus = roleFocus(opts.role);
  const sorted = [...opts.reports].sort(
    (a, b) => b.occurredAt.getTime() - a.occurredAt.getTime(),
  );
  const latest = sorted.slice(0, 5);
  const eventIds = latest.map((r) => r.eventId);

  const changes = latest.map((r) => {
    const summary = (r.payload as { summary?: string }).summary;
    const safe = summary
      ? sanitizeUntrustedReportText(summary)
      : `${r.sourceApp}:${r.eventType}`;
    return safe;
  });

  const whatChanged =
    changes.length > 0
      ? changes.join("; ")
      : "No new cross-app evidence for this athlete yet.";

  const mom = opts.momentum.overall;
  const whyItMatters =
    mom.status === "scored"
      ? `Momentum Score is ${mom.score}/100 based only on dimensions with enough evidence.`
      : "Momentum Score is not published yet because one or more core dimensions still lack verified evidence (not scored as zero).";

  const nextActions = opts.autopilot.actions
    .filter((a) => {
      if (opts.role === "coach") return a.owner === "coach" || a.owner === "trainer";
      if (opts.role === "parent") return a.owner === "parent" || a.owner === "athlete";
      if (opts.role === "recruiter") return !a.humanApprovalRequired || a.owner === "recruiter";
      if (opts.role === "sponsor") return a.action.toLowerCase().includes("nil") || a.owner === "operator";
      return true;
    })
    .slice(0, 4)
    .map((a) => a.action);

  const uncertainties: string[] = [];
  for (const [key, dim] of Object.entries(opts.momentum.dimensions)) {
    if (dim.status === "insufficient_data") {
      uncertainties.push(`${key}: ${dim.missing.join(", ")}`);
    }
  }
  if (opts.graph.nodes.some((n) => n.evidenceCount === 0)) {
    uncertainties.push("Some Athlete Graph nodes still have no evidence");
  }

  const brief: StakeholderBrief = {
    role: opts.role,
    whatChanged: redactPii(whatChanged).slice(0, 1000),
    whyItMatters: whyItMatters.slice(0, 1000),
    evidenceEventIds: eventIds,
    nextActions:
      nextActions.length > 0
        ? nextActions
        : [`No urgent actions for ${focus.actionOwner} from current evidence`],
    uncertainties: uncertainties.slice(0, 8),
    alignWith: focus.alignWith,
    disclaimer: DISCLAIMER,
    generator: "deterministic",
    generatedAt: (opts.now ?? new Date()).toISOString(),
    evidenceVersion: opts.evidenceVersion,
  };

  return stakeholderBriefSchema.parse(brief);
}

export function validateAiBrief(
  raw: unknown,
  expected: { role: StakeholderRole; evidenceVersion: string; allowedEventIds: Set<string> },
): { ok: true; brief: StakeholderBrief } | { ok: false; reason: string } {
  const parsed = stakeholderBriefSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, reason: "schema_mismatch" };
  }
  const brief = parsed.data;
  if (brief.role !== expected.role) {
    return { ok: false, reason: "role_mismatch" };
  }
  if (brief.evidenceVersion !== expected.evidenceVersion) {
    return { ok: false, reason: "evidence_version_mismatch" };
  }
  for (const id of brief.evidenceEventIds) {
    if (!expected.allowedEventIds.has(id)) {
      return { ok: false, reason: "uncited_or_unknown_evidence" };
    }
  }
  // Reject invented certainty language
  const blob = `${brief.whatChanged} ${brief.whyItMatters}`.toLowerCase();
  if (
    /\b(guaranteed|definitely will|diagnosed|will receive a scholarship|certain to)\b/.test(
      blob,
    )
  ) {
    return { ok: false, reason: "unsupported_certainty" };
  }
  return { ok: true, brief: { ...brief, disclaimer: DISCLAIMER, generator: "ai" } };
}

export async function generateStakeholderBriefs(opts: {
  reports: AppReportRow[];
  momentum: SpineMomentumResult;
  graph: AthleteGraphViewModel;
  autopilot: AutopilotPlanView;
  evidenceVersion: string;
  roles?: StakeholderRole[];
  /** Optional AI interpreter — must return schema-valid JSON or be ignored. */
  aiInterpret?: (prompt: string) => Promise<unknown>;
}): Promise<{
  briefs: StakeholderBrief[];
  aiUsed: boolean;
  aiFallbackReason: string | null;
}> {
  const roles = opts.roles ?? [
    "athlete",
    "parent",
    "coach",
    "recruiter",
    "sponsor",
    "administrator",
  ];
  const allowedEventIds = new Set(opts.reports.map((r) => r.eventId));
  let aiUsed = false;
  let aiFallbackReason: string | null = null;

  const briefs: StakeholderBrief[] = [];
  for (const role of roles) {
    let brief = buildDeterministicBrief({
      role,
      reports: opts.reports,
      momentum: opts.momentum,
      graph: opts.graph,
      autopilot: opts.autopilot,
      evidenceVersion: opts.evidenceVersion,
    });

    if (opts.aiInterpret) {
      try {
        const safeEvents = opts.reports.slice(0, 12).map((r) => ({
          eventId: r.eventId,
          eventType: r.eventType,
          sourceApp: r.sourceApp,
          occurredAt: r.occurredAt.toISOString(),
          summary: sanitizeUntrustedReportText(
            String((r.payload as { summary?: string }).summary ?? ""),
          ),
        }));
        const prompt = [
          "You explain Athlete Houze intelligence. Cite only provided eventIds.",
          "Do not invent measurements, medical claims, or guaranteed outcomes.",
          `Role: ${role}`,
          `EvidenceVersion: ${opts.evidenceVersion}`,
          `Events: ${JSON.stringify(safeEvents)}`,
          `Momentum: ${JSON.stringify(opts.momentum.overall)}`,
          "Return JSON matching the stakeholder brief schema.",
        ].join("\n");

        const raw = await opts.aiInterpret(prompt);
        const validated = validateAiBrief(raw, {
          role,
          evidenceVersion: opts.evidenceVersion,
          allowedEventIds,
        });
        if (validated.ok) {
          brief = validated.brief;
          aiUsed = true;
        } else {
          aiFallbackReason = validated.reason;
        }
      } catch {
        aiFallbackReason = "ai_unavailable";
      }
    }

    briefs.push(brief);
  }

  return { briefs, aiUsed, aiFallbackReason };
}
