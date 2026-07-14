import { COMPLETION_GROUP_LABELS } from "./catalog";
import { deriveAgeBand, isYouthAthlete } from "./age-band";
import type {
  CompletionGroupId,
  CompletionGroupStatus,
  CompletionTone,
  ProgressiveProfileState,
  ProgressiveRuntimeContext,
} from "./types";

function tone(strong: boolean, building: boolean): CompletionTone {
  if (strong) return "strong";
  if (building) return "building";
  return "gap";
}

function hasBasics(ctx: ProgressiveRuntimeContext): boolean {
  return (
    Boolean(ctx.intake.position?.trim()) &&
    Boolean(ctx.intake.gradYear?.trim()) &&
    Boolean(ctx.intake.currentLevel?.trim()) &&
    (ctx.intake.desiredLevels?.length ?? 0) > 0 &&
    (ctx.intake.statesRegions?.length ?? 0) > 0
  );
}

/**
 * Outcome-grouped readiness — no global completion percentage.
 */
export function computeCompletionGroups(
  state: ProgressiveProfileState,
  ctx: ProgressiveRuntimeContext,
): CompletionGroupStatus[] {
  const extras = state.extras;
  const ageBand = deriveAgeBand(ctx.intake.currentLevel, ctx.intake.gradYear, ctx.now);
  const youth = isYouthAthlete(ageBand, ctx.intake.currentLevel);
  const basics = hasBasics(ctx);

  const hasSize = extras.heightIn != null || extras.weightLb != null;
  const nearHome =
    extras.stayNearHome ||
    (ctx.intake.notes ?? "").toLowerCase().includes("close to home");
  const radiusOk =
    !nearHome ||
    extras.travelRadiusNoted ||
    (ctx.intake.radiusMiles != null && ctx.intake.radiusMiles > 0);

  const filmKnown = extras.filmStatus !== undefined;
  const filmOk =
    extras.filmStatus !== undefined ||
    Boolean(ctx.intake.filmLinkOptional?.trim());
  const gpaOk =
    Boolean(extras.gpaBand) ||
    extras.gpaSeasonSkipped === true ||
    Boolean(ctx.intake.academicGpaOptional?.trim());

  const groups: Array<{
    id: CompletionGroupId;
    tone: CompletionTone;
    summary: string;
  }> = [
    {
      id: "match_quality",
      tone: tone(basics && radiusOk && hasSize, basics),
      summary: basics
        ? hasSize
          ? "Basics and size context on file"
          : "Basics on file — size optional"
        : "Need position, class, level, and region",
    },
    {
      id: "contact_readiness",
      tone: tone(
        filmKnown && filmOk && (gpaOk || !ctx.schoolSelectedForOutreach),
        filmKnown || gpaOk,
      ),
      summary: filmKnown
        ? "Film stance known"
        : "Film status still open",
    },
    {
      id: "passport_readiness",
      tone: tone(
        filmOk &&
          !(youth && ctx.shareOrSaveAttempted && !extras.guardianPathAcknowledged) &&
          (!ctx.coachClaimsNeedVerification || extras.coachVerificationCompleted === true),
        filmOk,
      ),
      summary:
        youth && ctx.shareOrSaveAttempted && !extras.guardianPathAcknowledged
          ? "Guardian path needed before sharing"
          : filmOk
            ? "Proof path started"
            : "Proof not ready to package",
    },
    {
      id: "academic_readiness",
      tone: tone(gpaOk, extras.gpaSeasonSkipped === true),
      summary: extras.gpaBand
        ? "GPA range on file"
        : extras.gpaSeasonSkipped
          ? "GPA skipped for this season"
          : "GPA range not set",
    },
    {
      id: "support_team_alignment",
      tone: tone(
        extras.supportKnown === "both" ||
          extras.familyReviewedBoard === true ||
          extras.guardianPathAcknowledged === true,
        extras.supportKnown !== undefined && extras.supportKnown !== "unknown",
      ),
      summary:
        extras.supportKnown && extras.supportKnown !== "unknown"
          ? "Support involvement noted"
          : "Support team still unclear",
    },
    {
      id: "journey_understanding",
      tone: tone(
        Boolean(extras.primaryGoal?.trim()) &&
          !(ctx.suspectedBarrier && (extras.barrierTags?.length ?? 0) === 0),
        Boolean(extras.primaryGoal?.trim()),
      ),
      summary: extras.primaryGoal?.trim()
        ? "Primary goal captured"
        : "Primary goal not set",
    },
  ];

  return groups.map((group) => ({
    id: group.id,
    label: COMPLETION_GROUP_LABELS[group.id],
    tone: group.tone,
    summary: group.summary,
  }));
}

/** Product rule: never invent a meaningless global %. */
export function assertNoGlobalCompletionPercent(
  result: { globalPercent?: number } | CompletionGroupStatus[],
): void {
  if (Array.isArray(result)) return;
  if (typeof result.globalPercent === "number") {
    throw new Error("Global completion percent is not allowed");
  }
}
