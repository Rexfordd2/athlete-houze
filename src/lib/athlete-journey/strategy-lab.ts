import type { AthleteGraphDomain } from "@/db/schema/athlete-graph";
import { isPassportShareSafe } from "@/lib/athlete-graph/passport-allowlist";
import { isEdgeAllowed } from "./decide-cross-system";
import type { JourneyCrossSystemDecision } from "./types";
import type {
  JourneyEvidenceRef,
  JourneyEvidenceSignal,
  LabClaimLevel,
  LabExperimentStatus,
  StrategyLabExperiment,
} from "./types";

export const LAB_METADATA_KEY = "lab_experiment" as const;

export const LAB_VARIATION_CATALOG = [
  { catalogKey: "release_timing", summary: "Change release timing vs press/off coverage" },
  { catalogKey: "stem_variation", summary: "Alternate stem before break" },
  { catalogKey: "leverage_swap", summary: "Attack opposite leverage than default" },
  { catalogKey: "pre_snap_key", summary: "One new pre-snap key to check" },
  { catalogKey: "film_only_tell", summary: "Film study: identify one opponent tell" },
  { catalogKey: "film_cut_order", summary: "Reorder highlight beat for dominant strength first" },
  { catalogKey: "draft_hook_line", summary: "One personalized draft hook tied to verified trait" },
] as const;

function addDays(isoOrNow: Date, days: number): string {
  const d = new Date(
    Date.UTC(isoOrNow.getUTCFullYear(), isoOrNow.getUTCMonth(), isoOrNow.getUTCDate()),
  );
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function deriveLabClaimLevel(input: {
  selfReportOnly?: boolean;
  repeatedNotes?: boolean;
  coachOrTrainerConfirmed?: boolean;
}): LabClaimLevel {
  if (input.coachOrTrainerConfirmed) return "verified";
  if (input.repeatedNotes) return "consistent";
  return "emerging";
}

export function computeLabPassportEligible(input: {
  claimLevel: LabClaimLevel;
  visibility: StrategyLabExperiment["visibility"];
  approvalStatus: "draft" | "needs_review" | "approved" | "rejected";
  archivedAt?: string | null;
}): boolean {
  if (input.claimLevel !== "verified") return false;
  return isPassportShareSafe({
    visibility: input.visibility,
    approvalStatus: input.approvalStatus,
    archivedAt: input.archivedAt ? new Date(input.archivedAt) : null,
  });
}

export function canStartLabExperiment(
  decisions: readonly JourneyCrossSystemDecision[],
): { allowed: boolean; reason: string } {
  if (!isEdgeAllowed(decisions)) {
    return {
      allowed: false,
      reason: "Floor or multiple Gaps are active — resolve foundations before Edge Lab work.",
    };
  }
  return { allowed: true, reason: "Floor clear and Gap count ≤ 1." };
}

export function createStrategyLabExperiment(input: {
  experimentId: string;
  athleteId: string;
  dominantStrength: StrategyLabExperiment["dominantStrength"];
  competitiveContext: StrategyLabExperiment["competitiveContext"];
  variationTested: StrategyLabExperiment["variationTested"];
  athleteReasoning: string;
  now?: Date;
}): StrategyLabExperiment {
  const now = input.now ?? new Date();
  const iso = now.toISOString();
  const reviewDate = addDays(now, 7);
  return {
    experimentId: input.experimentId,
    athleteId: input.athleteId,
    status: "planned",
    dominantStrength: input.dominantStrength,
    competitiveContext: input.competitiveContext,
    variationTested: input.variationTested,
    athleteReasoning: input.athleteReasoning,
    result: { outcome: "not_run", summary: "Not run yet." },
    evidence: {
      kind: "note",
      refs: [],
      summary: "Experiment planned — no result evidence yet.",
      passportEligible: false,
    },
    lesson: "",
    nextExperiment: {
      summary: "Run the planned variation once.",
      plannedVariationCatalogKey: input.variationTested.catalogKey,
      actionOwner: "athlete",
      reviewDate,
      recommendedAction: "Start the variation in training or film study.",
    },
    confidence: "low",
    visibility: "support_team",
    actionOwner: "athlete",
    reviewDate,
    linkedDomains: [
      input.dominantStrength.domain,
      input.variationTested.domainFocus,
    ].filter((v, i, a) => a.indexOf(v) === i) as AthleteGraphDomain[],
    recruitingEffect: {
      effectKey: "identity_narrative",
      description: "Lab work may refine identity narrative after verified results.",
    },
    createdAt: iso,
    updatedAt: iso,
  };
}

export function transitionLabExperiment(
  experiment: StrategyLabExperiment,
  next: {
    status: LabExperimentStatus;
    result?: StrategyLabExperiment["result"];
    lesson?: string;
    evidenceRefs?: JourneyEvidenceRef[];
    evidenceSummary?: string;
    approvalStatus?: "draft" | "needs_review" | "approved" | "rejected";
    now?: Date;
  },
): StrategyLabExperiment {
  const now = next.now ?? new Date();
  const status = next.status;
  const claimLevel = experiment.dominantStrength.claimLevel;
  const result = next.result ?? experiment.result;
  const approvalStatus = next.approvalStatus ?? "draft";

  let passportEligible = false;
  if (status === "completed" && result.outcome === "improved") {
    passportEligible = computeLabPassportEligible({
      claimLevel,
      visibility:
        claimLevel === "verified" ? "share_safe_passport" : experiment.visibility,
      approvalStatus,
    });
  }

  const nextExperiment =
    status === "completed"
      ? {
          summary:
            result.outcome === "improved"
              ? "Package the lesson into identity narrative or plan the next one-change variation."
              : "Adjust the variation or close the related Gap before another Edge cycle.",
          actionOwner: "athlete" as const,
          reviewDate: addDays(now, 14),
          blockedByFloorOrGap: result.outcome === "regressed",
          recommendedAction:
            result.outcome === "improved" && passportEligible
              ? "Request Passport review for verified Lab evidence."
              : "Log lesson and pick one next variation.",
        }
      : experiment.nextExperiment;

  return {
    ...experiment,
    status,
    result,
    lesson: next.lesson ?? experiment.lesson,
    evidence: {
      kind: experiment.evidence.kind,
      refs: next.evidenceRefs ?? experiment.evidence.refs,
      summary: next.evidenceSummary ?? experiment.evidence.summary,
      passportEligible,
    },
    nextExperiment,
    confidence:
      status === "completed" && claimLevel === "verified" ? "high" : experiment.confidence,
    visibility:
      passportEligible && approvalStatus === "approved"
        ? "share_safe_passport"
        : experiment.visibility,
    updatedAt: now.toISOString(),
    reviewDate: nextExperiment?.reviewDate ?? experiment.reviewDate,
    recruitingEffect: {
      effectKey: passportEligible
        ? "passport_evidence_candidate"
        : "identity_narrative",
      description: passportEligible
        ? "Verified Lab result may propose Passport evidence — never auto-approve."
        : experiment.recruitingEffect.description,
    },
  };
}

/** Build Graph evidence metadata payload for Lab persistence (no DB write). */
export function labExperimentToEvidenceMetadata(
  experiment: StrategyLabExperiment,
): Record<string, unknown> {
  return {
    [LAB_METADATA_KEY]: experiment,
    kind: "strategy_creativity_lab",
    not_commitment_evidence: true,
  };
}

export function parseLabExperimentFromEvidence(
  evidence: JourneyEvidenceSignal,
): StrategyLabExperiment | null {
  const meta = evidence.metadata ?? {};
  const raw = meta[LAB_METADATA_KEY];
  if (!raw || typeof raw !== "object") return null;
  const exp = raw as StrategyLabExperiment;
  if (!exp.experimentId || !exp.athleteId) return null;
  return {
    ...exp,
    evidenceId: evidence.id,
  };
}

export function listLabExperimentsFromEvidence(
  evidenceRows: readonly JourneyEvidenceSignal[],
): StrategyLabExperiment[] {
  const out: StrategyLabExperiment[] = [];
  for (const row of evidenceRows) {
    const parsed = parseLabExperimentFromEvidence(row);
    if (parsed) out.push(parsed);
  }
  return out;
}

export function pickActiveLabExperiment(
  experiments: readonly StrategyLabExperiment[],
): StrategyLabExperiment | null {
  return (
    experiments.find((e) => e.status === "in_progress") ??
    experiments.find((e) => e.status === "planned") ??
    null
  );
}
