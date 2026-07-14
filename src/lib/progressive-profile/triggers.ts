import { deriveAgeBand, isYouthAthlete } from "./age-band";
import type {
  ProgressiveProfileExtras,
  ProgressiveRuntimeContext,
  TriggerKey,
} from "./types";

const COLLEGE_BOUND = new Set([
  "college_fbs",
  "college_fcs",
  "college_d2",
  "college_d3",
  "naia",
  "juco",
  "cccaa",
]);

function hasUsableLink(value: string | null | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return trimmed.startsWith("http://") || trimmed.startsWith("https://");
}

function hasGpaSignal(
  extras: ProgressiveProfileExtras,
  intakeGpa: string | null | undefined,
): boolean {
  if (extras.gpaSeasonSkipped) return true;
  if (extras.gpaBand) return true;
  if (intakeGpa && intakeGpa.trim().length > 0) return true;
  return false;
}

function filmMissing(
  extras: ProgressiveProfileExtras,
  ctx: ProgressiveRuntimeContext,
): boolean {
  const status = extras.filmStatus;
  if (status === "no-film" || status === undefined) {
    if (hasUsableLink(ctx.intake.filmLinkOptional)) return false;
    return true;
  }
  return false;
}

/**
 * Deterministic trigger evaluation — no ranking models / no AI.
 */
export function evaluateTriggers(
  extras: ProgressiveProfileExtras,
  ctx: ProgressiveRuntimeContext,
): TriggerKey[] {
  const fired: TriggerKey[] = [];
  const ageBand = deriveAgeBand(ctx.intake.currentLevel, ctx.intake.gradYear, ctx.now);
  const youth = isYouthAthlete(ageBand, ctx.intake.currentLevel);

  if (
    youth &&
    ctx.shareOrSaveAttempted &&
    !extras.guardianPathAcknowledged
  ) {
    fired.push("minor_saving_or_sharing_profile");
  }

  if (
    ctx.suspectedBarrier ||
    (extras.openBarrierDomains && extras.openBarrierDomains.length > 0)
  ) {
    fired.push("suspected_barrier");
  }

  if (
    filmMissing(extras, ctx) ||
    ctx.missingFilmProof ||
    (ctx.hasShortlist && filmMissing(extras, ctx))
  ) {
    fired.push("missing_film");
  }

  if (ctx.proofGapNextAction) {
    fired.push("proof_gap_next_action");
  }

  if (ctx.schoolSelectedForOutreach) {
    fired.push("school_selected_for_outreach");
  }

  const collegeBound = ctx.intake.desiredLevels.some((level) =>
    COLLEGE_BOUND.has(level),
  );
  if (collegeBound && !hasGpaSignal(extras, ctx.intake.academicGpaOptional)) {
    fired.push("missing_gpa_for_academic_fit");
  }

  if (ctx.coachClaimsNeedVerification && !extras.coachVerificationCompleted) {
    fired.push("coach_verification_needed");
  }

  if (
    extras.previousPosition &&
    extras.previousPosition.toUpperCase() !== ctx.intake.position.toUpperCase() &&
    !extras.positionCraftNote
  ) {
    fired.push("new_position");
  }

  if (ctx.decliningConsistencyEvidence) {
    fired.push("declining_consistency");
  } else if (
    extras.previousTrainingConsistency &&
    extras.trainingConsistency === "low" &&
    (extras.previousTrainingConsistency === "building" ||
      extras.previousTrainingConsistency === "consistent")
  ) {
    fired.push("declining_consistency");
  }

  if (
    extras.guardianLinkStatus === "invited" &&
    extras.guardianInvitedAt
  ) {
    const invited = Date.parse(extras.guardianInvitedAt);
    if (Number.isFinite(invited) && ctx.now.getTime() - invited > 7 * 86400000) {
      fired.push("guardian_invited_incomplete");
    }
  }

  if (ctx.passportBuilderOpen && !extras.proofPackageReady) {
    fired.push("passport_publish_incomplete");
  }

  const nearHome =
    extras.stayNearHome ||
    (ctx.intake.notes ?? "").toLowerCase().includes("close to home");
  if (nearHome && (ctx.intake.radiusMiles == null || ctx.intake.radiusMiles === 0)) {
    fired.push("radius_unknown_national");
  }

  if (ctx.intake.boardBuiltAt) {
    const built = Date.parse(ctx.intake.boardBuiltAt);
    const lastTouch = extras.lastProgressiveTouchAt
      ? Date.parse(extras.lastProgressiveTouchAt)
      : null;
    const idleSince = lastTouch && Number.isFinite(lastTouch) ? lastTouch : built;
    if (
      Number.isFinite(idleSince) &&
      ctx.now.getTime() - idleSince >= 86_400_000
    ) {
      fired.push("intake_complete_idle");
    }
  }

  return fired;
}

export function bumpGpaPriorityWhenOutreach(
  triggers: TriggerKey[],
): boolean {
  return (
    triggers.includes("missing_gpa_for_academic_fit") &&
    triggers.includes("school_selected_for_outreach")
  );
}
