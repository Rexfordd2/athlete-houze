/**
 * Session Momentum — evidence / readiness progress, not athletic talent.
 * Deterministic: identical snapshots produce identical results.
 */

import type { PublicPreviewResult } from "@/lib/recruiting-board/public-preview-match";
import type {
  SessionAuthorizedIntake,
  SessionEvidenceRegistry,
  SessionMomentumDimension,
  SessionMomentumView,
} from "./types";

function countByType(
  evidence: SessionEvidenceRegistry,
  type: SessionEvidenceRegistry["items"][number]["sourceType"],
): number {
  return evidence.items.filter((i) => i.sourceType === type).length;
}

function intakeCompletenessPercent(intake: SessionAuthorizedIntake | null): number | null {
  if (!intake) return null;
  const fields = [
    intake.position,
    intake.gradYear,
    intake.currentLevel,
    intake.desiredLevels.length > 0 ? "yes" : "",
    intake.statesRegions.length > 0 ? "yes" : "",
    intake.footballType,
  ];
  const filled = fields.filter((f) => Boolean(f && String(f).trim())).length;
  return Math.round((filled / fields.length) * 100);
}

/**
 * Opportunity readiness from matching density — completeness of public fit
 * coverage, not scholarship probability.
 */
function opportunityReadiness(
  matching: PublicPreviewResult | null,
  calculatedAt: string,
): SessionMomentumDimension {
  if (!matching) {
    return {
      id: "opportunity_readiness",
      label: "Opportunity readiness",
      status: "information_needed",
      currentValue: null,
      plainLanguageMeaning:
        "Public school-fit matching has not run yet for this session.",
      inputsUsed: [],
      reasonCodes: ["MATCHING_NOT_RUN"],
      missingInputs: ["session intake", "public matching result"],
      calculatedAt,
      actionThatCouldChangeIt: "Complete the progressive recruiting intake.",
      isDemonstration: false,
    };
  }

  if (matching.mode === "empty") {
    return {
      id: "opportunity_readiness",
      label: "Opportunity readiness",
      status: "completeness",
      currentValue: 0,
      plainLanguageMeaning:
        "No public programs survived the current filters. This is a filter completeness signal, not a talent score.",
      inputsUsed: [
        "desiredLevels",
        "statesRegions",
        "footballType",
        "public college catalog",
      ],
      reasonCodes: ["EMPTY_MATCH_SET", "RESTRICTIVE_FILTERS"],
      missingInputs: [],
      calculatedAt,
      actionThatCouldChangeIt:
        "Revise competition levels, state/region, or football type and recalculate.",
      isDemonstration: false,
    };
  }

  // Documented readiness: share of displayed best-25 relative to scored set,
  // capped — never treats missing film/GPA as zero talent.
  const coverage = Math.min(
    100,
    Math.round((matching.targets.length / Math.max(matching.totalMatches, 1)) * 100),
  );
  const densityBoost = Math.min(40, Math.round(matching.totalMatches / 2));
  const value = Math.min(100, Math.round(coverage * 0.4 + densityBoost + 20));

  return {
    id: "opportunity_readiness",
    label: "Opportunity readiness",
    status: "scored",
    currentValue: value,
    plainLanguageMeaning:
      "How completely this session’s public filters produce ranked school-fit options. Not a prediction of offers or interest.",
    inputsUsed: [
      `totalMatches=${matching.totalMatches}`,
      `displayed=${matching.targets.length}`,
      "public college catalog",
    ],
    reasonCodes: ["PUBLIC_MATCH_COVERAGE", "CATALOG_FILTER_DENSITY"],
    missingInputs: [],
    calculatedAt,
    actionThatCouldChangeIt:
      "Change state/region or competition levels to recalculate public fit coverage.",
    isDemonstration: false,
  };
}

function evidenceCompleteness(
  intake: SessionAuthorizedIntake | null,
  evidence: SessionEvidenceRegistry,
  calculatedAt: string,
): SessionMomentumDimension {
  const missing = evidence.items.filter(
    (i) => i.confidence === "information_needed",
  ).length;
  const sessionFacts = countByType(evidence, "session_intake");
  const completeness = intakeCompletenessPercent(intake);

  if (completeness === null) {
    return {
      id: "evidence_completeness",
      label: "Evidence completeness",
      status: "information_needed",
      currentValue: null,
      plainLanguageMeaning: "No session athlete facts have been entered yet.",
      inputsUsed: [],
      reasonCodes: ["NO_SESSION_INTAKE"],
      missingInputs: ["position", "grad year", "levels", "region", "football type"],
      calculatedAt,
      actionThatCouldChangeIt: "Start the session intake from Overview or Recruiting Board.",
      isDemonstration: false,
    };
  }

  // Explicit readiness penalty for incompleteness (documented): missing
  // performance/academic/brand items reduce completeness, not talent.
  const missingPenalty = Math.min(40, missing * 8);
  const value = Math.max(0, completeness - missingPenalty);

  return {
    id: "evidence_completeness",
    label: "Evidence completeness",
    status: "scored",
    currentValue: value,
    plainLanguageMeaning:
      "Share of authorized session facts present, minus documented gaps for performance proof, academics, and portfolio. Missing items are labeled Information needed — not treated as athletic failure.",
    inputsUsed: [
      `sessionFacts=${sessionFacts}`,
      `missingEvidenceItems=${missing}`,
      `intakeCompleteness=${completeness}`,
    ],
    reasonCodes: ["INTAKE_FIELD_COVERAGE", "DOCUMENTED_GAP_PENALTY"],
    missingInputs: evidence.items
      .filter((i) => i.confidence === "information_needed")
      .map((i) => i.label),
    calculatedAt,
    actionThatCouldChangeIt:
      "Add a verified performance result or academic eligibility note in a future phase that allows those fields.",
    isDemonstration: false,
  };
}

function demoReadinessIllustration(
  intake: SessionAuthorizedIntake | null,
  calculatedAt: string,
): SessionMomentumDimension {
  const completeness = intakeCompletenessPercent(intake);
  if (completeness === null) {
    return {
      id: "demo_readiness",
      label: "Demonstration readiness illustration",
      status: "information_needed",
      currentValue: null,
      plainLanguageMeaning: "Demonstration calculation unavailable until intake is complete.",
      inputsUsed: ["demo:readiness:session-completeness"],
      reasonCodes: ["DEMO_AWAITING_INTAKE"],
      missingInputs: ["session intake"],
      calculatedAt,
      actionThatCouldChangeIt: "Complete session intake to unlock the demonstration calculation.",
      isDemonstration: true,
    };
  }

  return {
    id: "demo_readiness",
    label: "Demonstration readiness illustration",
    status: "scored",
    currentValue: completeness,
    plainLanguageMeaning:
      "Demonstration calculation of session intake completeness. Labeled demo — not a live athletic or scholarship score.",
    inputsUsed: ["demo:readiness:session-completeness", "authorized intake fields"],
    reasonCodes: ["DEMO_SESSION_COMPLETENESS"],
    missingInputs: [],
    calculatedAt,
    actionThatCouldChangeIt: "Revise intake fields to change this demonstration value.",
    isDemonstration: true,
  };
}

export function buildSessionMomentum(opts: {
  intake: SessionAuthorizedIntake | null;
  matching: PublicPreviewResult | null;
  evidence: SessionEvidenceRegistry;
  calculatedAt: string;
}): SessionMomentumView {
  const dimensions = [
    evidenceCompleteness(opts.intake, opts.evidence, opts.calculatedAt),
    opportunityReadiness(opts.matching, opts.calculatedAt),
    demoReadinessIllustration(opts.intake, opts.calculatedAt),
  ];

  const scored = dimensions.filter(
    (d) => d.status === "scored" && typeof d.currentValue === "number" && !d.isDemonstration,
  );

  if (scored.length === 0) {
    return {
      overallStatus: "information_needed",
      overallValue: null,
      overallMeaning:
        "Momentum needs session intake and public matching before a readiness score can be shown.",
      dimensions,
      calculatedAt: opts.calculatedAt,
      label: "Session readiness momentum",
    };
  }

  const overallValue = Math.round(
    scored.reduce((sum, d) => sum + (d.currentValue ?? 0), 0) / scored.length,
  );

  return {
    overallStatus: "scored",
    overallValue,
    overallMeaning:
      "Average of non-demo readiness dimensions from this session’s evidence. Not talent, future success, or scholarship probability.",
    dimensions,
    calculatedAt: opts.calculatedAt,
    label: "Session readiness momentum",
  };
}
