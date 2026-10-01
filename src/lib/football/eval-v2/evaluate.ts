import { FOOTBALL_IDENTITY_SCALE } from "../identity/types";
import { resolveFootballIdentityQuestions } from "../identity/questions";
import { getFootballTaxonomyConcept } from "../taxonomy-v1";
import { isEligibleProgramEvidence } from "../observations/types";
import { isUnknownProgramUsage, programUsageLabel } from "../observations/normalize";
import {
  FITMAP_EVAL_V2_CONTRACT_VERSION,
  FITMAP_EVAL_V2_COVERAGE_THRESHOLD,
  FITMAP_EVAL_V2_WEIGHTS,
  type FitMapEvalV2FactorId,
} from "./config";
import { factorHasPhase, ROLE_PHASES, TECHNIQUE_TRANSFER_PAIRS } from "./mapping";
import type {
  EvaluateFootballFitV2Input,
  FootballFitFactorResult,
  FootballFitPair,
  FootballFitV2Result,
} from "./types";
import type { ProgramFootballObservation } from "../observations/types";
import type { FitMapHardConstraint } from "@/lib/fitmap/engine/types";

const LESS_DIRECT_TRANSFER =
  "Current evidence shows less direct transfer.";

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function constraintFails(
  constraints: FitMapHardConstraint[] | undefined,
  input: EvaluateFootballFitV2Input,
): boolean {
  if (!constraints?.length) return false;
  for (const constraint of constraints) {
    const field = constraint.field.trim().toLowerCase();
    const actual =
      field === "division" || field === "level"
        ? input.programDivision
        : field === "state"
          ? input.programState
          : field === "conference"
            ? input.programConference
            : null;
    if (!actual) continue;
    const token = actual.trim().toLowerCase();
    const allowed = constraint.values.map((value) => value.trim().toLowerCase());
    const pass = constraint.op === "eq" ? allowed[0] === token : allowed.includes(token);
    if (!pass) return true;
  }
  return false;
}

function eligibleObservation(
  rows: ProgramFootballObservation[],
  taxonomyKey: string,
  now: Date,
): ProgramFootballObservation | null {
  const matches = rows.filter((row) => row.taxonomyKey === taxonomyKey);
  const eligible = matches.filter((row) =>
    isEligibleProgramEvidence(row.evidenceClass, row.lastVerifiedAt, now),
  );
  const known = eligible.filter((row) => !isUnknownProgramUsage(row.usageRating));
  return known.sort((a, b) => (b.lastVerifiedAt ?? "").localeCompare(a.lastVerifiedAt ?? ""))[0] ?? null;
}

function techniqueKeys(athleteKeys: string[], observationKeys: string[]): string[] {
  const wanted = new Set<string>();
  for (const key of athleteKeys) {
    if (observationKeys.includes(key)) wanted.add(key);
    for (const [athleteKey, programKey] of TECHNIQUE_TRANSFER_PAIRS) {
      if (athleteKey === key) wanted.add(`${athleteKey}=>${programKey}`);
    }
  }
  return [...wanted];
}

function pairSimilarity(athleteRating: number, programUsage: number): number {
  return 1 - Math.abs(athleteRating - programUsage) / 5;
}

function explanationFor(pairs: FootballFitPair[], factor: FitMapEvalV2FactorId): string {
  if (pairs.length === 0) {
    return "Not enough stored athlete and program evidence to describe this factor.";
  }
  const top = [...pairs].sort((a, b) => b.athleteRating - a.athleteRating).slice(0, 3);
  const athleteBits = top.map(
    (pair) =>
      `${pair.label} (${pair.athleteRating}/5 ${FOOTBALL_IDENTITY_SCALE[pair.athleteRating as 0 | 1 | 2 | 3 | 4 | 5].shortLabel.toLowerCase()})`,
  );
  const programBits = top.map(
    (pair) => `${pair.label} (${programUsageLabel(pair.programUsage).toLowerCase()})`,
  );
  if (factor === "role_transferability" || factor === "technique_responsibility_transfer") {
    return `Your profile shows ${athleteBits.join(" and ")}. Current program evidence shows ${programBits.join(" and ")}.`;
  }
  return `Stored scheme experience includes ${athleteBits.join(" and ")}. Current program evidence shows ${programBits.join(" and ")}.`;
}

function scoreOpportunity(input: EvaluateFootballFitV2Input): FootballFitFactorResult {
  const weight = FITMAP_EVAL_V2_WEIGHTS.position_opportunity;
  if (!input.positionOpportunity || !input.positionOpportunity.eligible) {
    return {
      id: "position_opportunity",
      weight,
      status: "na",
      coverage: null,
      score: null,
      explanation:
        "Position opportunity is not applicable until stored recruiting-opportunity evidence exists. It is not counted as 0% evidence.",
      pairs: [],
      missingEvidence: [],
      nextVerificationActions: [],
    };
  }
  const status = input.positionOpportunity.status;
  if (status === "unknown") {
    return {
      id: "position_opportunity",
      weight,
      status: "insufficient_evidence",
      coverage: 0,
      score: null,
      explanation: input.positionOpportunity.explanation ?? "Position opportunity remains unknown.",
      pairs: [],
      missingEvidence: ["Verified position-opportunity evidence"],
      nextVerificationActions: ["Store verified roster or recruiting-signal evidence, then re-check."],
    };
  }
  const score =
    status === "direct_recruiting_signal"
      ? 1
      : status === "strong_evidence"
        ? 0.8
        : status === "evidence_present"
          ? 0.6
          : 0.4;
  return {
    id: "position_opportunity",
    weight,
    status: "scored",
    coverage: 1,
    score,
    explanation:
      input.positionOpportunity.explanation ??
      "Stored opportunity evidence is contextual only and does not claim the school needs this athlete.",
    pairs: [],
    missingEvidence: [],
    nextVerificationActions: [],
  };
}

function scoreStaff(input: EvaluateFootballFitV2Input): FootballFitFactorResult {
  const weight = FITMAP_EVAL_V2_WEIGHTS.staff_system_continuity;
  if (!input.staffContinuity || !input.staffContinuity.eligible) {
    return {
      id: "staff_system_continuity",
      weight,
      status: "na",
      coverage: null,
      score: null,
      explanation:
        "Staff/system continuity is not applicable until stored staff-tenure evidence exists. It is not counted as 0% evidence.",
      pairs: [],
      missingEvidence: [],
      nextVerificationActions: [],
    };
  }
  if (input.staffContinuity.status === "unknown") {
    return {
      id: "staff_system_continuity",
      weight,
      status: "insufficient_evidence",
      coverage: 0,
      score: null,
      explanation: "Staff continuity is unknown.",
      pairs: [],
      missingEvidence: ["Verified current staff tenure"],
      nextVerificationActions: ["Confirm current coordinators on the official staff page."],
    };
  }
  return {
    id: "staff_system_continuity",
    weight,
    status: "scored",
    coverage: 1,
    score: input.staffContinuity.status === "stable" ? 0.85 : 0.45,
    explanation:
      input.staffContinuity.explanation ??
      (input.staffContinuity.status === "stable"
        ? "Stored staff evidence shows continuity."
        : "Stored staff evidence shows a recent change. That is context, not a prediction."),
    pairs: [],
    missingEvidence: [],
    nextVerificationActions: [],
  };
}

export function evaluateFootballFitV2(input: EvaluateFootballFitV2Input): FootballFitV2Result {
  const now = input.now ?? new Date();
  const questions = resolveFootballIdentityQuestions({
    primaryPosition: input.athlete.primaryPosition,
    secondaryPositions: input.athlete.secondaryPositions,
    includeSpecialTeams: input.athlete.includeSpecialTeams,
  });
  const ratings = new Map(input.athlete.ratings.map((row) => [row.taxonomyKey, row.rating]));
  const observationKeys = input.observations.map((row) => row.taxonomyKey);

  if (constraintFails(input.hardConstraints, input)) {
    return {
      contractVersion: FITMAP_EVAL_V2_CONTRACT_VERSION,
      targetId: input.targetId ?? null,
      organizationName: input.organizationName ?? null,
      footballFit: "blocked_by_constraint",
      fitScore: null,
      evidenceCoverage: 0,
      confidence: "high",
      factors: [],
      missingEvidence: [],
      nextVerificationActions: ["Confirm the stored hard constraint against the official program page."],
      explanations: [LESS_DIRECT_TRANSFER],
      constraintMessage: LESS_DIRECT_TRANSFER,
    };
  }

  const conceptFactors: FitMapEvalV2FactorId[] = [
    "role_transferability",
    "scheme_experience",
    "technique_responsibility_transfer",
  ];

  const scoredFactors: FootballFitFactorResult[] = conceptFactors.map((id) => {
    let candidateKeys: string[] = [];
    if (id === "technique_responsibility_transfer") {
        const athleteRoleKeys = questions.concepts
        .filter((concept) => (ROLE_PHASES as string[]).includes(concept.phaseCategory))
        .map((concept) => concept.key)
        .filter((key) => ratings.has(key));
      candidateKeys = techniqueKeys(athleteRoleKeys, observationKeys).map((token) =>
        token.includes("=>") ? token.split("=>")[0]! : token,
      );
    } else {
      candidateKeys = questions.concepts
        .filter((concept) => factorHasPhase(id, concept.phaseCategory))
        .map((concept) => concept.key)
        .filter((key) => ratings.has(key) || observationKeys.includes(key));
    }

    const uniqueKeys = [...new Set(candidateKeys)];
    if (uniqueKeys.length === 0) {
      return {
        id,
        weight: FITMAP_EVAL_V2_WEIGHTS[id],
        status: "na" as const,
        coverage: null,
        score: null,
        explanation:
          "This factor has no relevant stored concepts for the selected position, so it is N/A and is not counted as 0% evidence.",
        pairs: [],
        missingEvidence: [],
        nextVerificationActions: [],
      };
    }

    const pairs: FootballFitPair[] = [];
    const missing: string[] = [];
    const actions: string[] = [];

    for (const athleteKey of uniqueKeys) {
      const concept = getFootballTaxonomyConcept(athleteKey);
      const programKey =
        TECHNIQUE_TRANSFER_PAIRS.find((pair) => pair[0] === athleteKey)?.[1] ?? athleteKey;
      const athleteRating = ratings.get(athleteKey);
      const observation =
        eligibleObservation(input.observations, athleteKey, now) ??
        eligibleObservation(input.observations, programKey, now);
      if (
        athleteRating == null ||
        athleteRating === 0 ||
        observation == null ||
        observation.usageRating == null
      ) {
        missing.push(concept?.label ?? athleteKey);
        if (athleteRating == null || athleteRating === 0) {
          actions.push(`Record whether ${concept?.label ?? athleteKey} has been part of your actual role, or leave it unknown.`);
        } else {
          actions.push(`Verify current program usage of ${concept?.label ?? athleteKey} from an official source.`);
        }
        continue;
      }
      pairs.push({
        taxonomyKey: athleteKey,
        label: concept?.label ?? athleteKey,
        athleteRating,
        programUsage: observation.usageRating,
        similarity: pairSimilarity(athleteRating, observation.usageRating),
      });
    }

    const coverage = pairs.length / uniqueKeys.length;
    const score = mean(pairs.map((pair) => pair.similarity));
    return {
      id,
      weight: FITMAP_EVAL_V2_WEIGHTS[id],
      status: pairs.length === 0 ? "insufficient_evidence" : "scored",
      coverage,
      score,
      explanation: explanationFor(pairs, id),
      pairs,
      missingEvidence: missing,
      nextVerificationActions: [...new Set(actions)].slice(0, 4),
    };
  });

  const factors = [
    ...scoredFactors,
    scoreOpportunity(input),
    scoreStaff(input),
  ];

  const applicable = factors.filter((factor) => factor.status !== "na");
  const applicableWeight = applicable.reduce((sum, factor) => sum + factor.weight, 0);
  const coverage =
    applicableWeight === 0
      ? 0
      : applicable.reduce((sum, factor) => sum + factor.weight * (factor.coverage ?? 0), 0) /
        applicableWeight;
  const scored = applicable.filter((factor) => factor.score != null);
  const scoredWeight = scored.reduce((sum, factor) => sum + factor.weight, 0);
  const fitScore =
    scoredWeight === 0
      ? null
      : scored.reduce((sum, factor) => sum + factor.weight * (factor.score ?? 0), 0) / scoredWeight;

  const footballFit =
    coverage + 1e-9 < FITMAP_EVAL_V2_COVERAGE_THRESHOLD
      ? "insufficient_evidence"
      : "scored";

  const explanations = factors
    .filter((factor) => factor.status === "scored" && factor.pairs.length > 0)
    .map((factor) => factor.explanation);

  return {
    contractVersion: FITMAP_EVAL_V2_CONTRACT_VERSION,
    targetId: input.targetId ?? null,
    organizationName: input.organizationName ?? null,
    footballFit: footballFit === "scored" && fitScore == null ? "insufficient_evidence" : footballFit,
    fitScore: footballFit === "scored" ? (fitScore != null ? Math.round(fitScore * 100) : null) : null,
    evidenceCoverage: Math.round(coverage * 1000) / 1000,
    confidence:
      coverage >= 0.85 ? "high" : coverage >= FITMAP_EVAL_V2_COVERAGE_THRESHOLD ? "medium" : coverage > 0 ? "low" : "none",
    factors,
    missingEvidence: [...new Set(factors.flatMap((factor) => factor.missingEvidence))],
    nextVerificationActions: [...new Set(factors.flatMap((factor) => factor.nextVerificationActions))],
    explanations,
    constraintMessage: null,
  };
}
