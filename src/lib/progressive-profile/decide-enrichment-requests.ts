import { deriveAgeBand, isYouthAthlete } from "./age-band";
import {
  TRIGGER_SURFACE_ORDER,
  templateForTrigger,
} from "./catalog";
import { computeCompletionGroups } from "./completion-groups";
import {
  buildRequestFromTrigger,
  enqueueRequest,
  isRequestSuppressed,
  reviveDismissedIfDue,
} from "./profile-state";
import { bumpGpaPriorityWhenOutreach, evaluateTriggers } from "./triggers";
import type {
  DecideProgressiveProfileResult,
  EnrichmentRequestView,
  ProgressiveModule,
  ProgressiveProfileState,
  ProgressiveRuntimeContext,
  TriggerKey,
} from "./types";

const PRIORITY_RANK: Record<string, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

function sortTriggers(triggers: TriggerKey[]): TriggerKey[] {
  return [...triggers].sort((a, b) => {
    const ai = TRIGGER_SURFACE_ORDER.indexOf(a);
    const bi = TRIGGER_SURFACE_ORDER.indexOf(b);
    return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
  });
}

function headlineFor(trigger: TriggerKey, schoolId?: string | null): string {
  const base = templateForTrigger(trigger).headline;
  if (trigger === "school_selected_for_outreach" && schoolId) {
    return `Finish proof for outreach (${schoolId})`;
  }
  if (trigger === "new_position") {
    return base;
  }
  return base;
}

/**
 * Deterministic progressive profile decision.
 * Surfaces one primary request; never all modules at once.
 */
export function decideProgressiveProfile(
  state: ProgressiveProfileState,
  ctx: ProgressiveRuntimeContext,
): DecideProgressiveProfileResult {
  const ageBand = deriveAgeBand(ctx.intake.currentLevel, ctx.intake.gradYear, ctx.now);
  const youth = isYouthAthlete(ageBand, ctx.intake.currentLevel);
  const activeTriggers = sortTriggers(evaluateTriggers(state.extras, ctx));

  let nextState = state;
  const raiseGpa = bumpGpaPriorityWhenOutreach(activeTriggers);

  for (const trigger of activeTriggers) {
    const built = buildRequestFromTrigger(trigger, ctx.now, {
      schoolId:
        trigger === "school_selected_for_outreach"
          ? ctx.selectedSchoolId ?? null
          : null,
      priorityOverride:
        trigger === "missing_gpa_for_academic_fit" && raiseGpa
          ? "high"
          : trigger === "coach_verification_needed" && ctx.sharePromotionRequested
            ? "high"
            : undefined,
      requirementOverride:
        trigger === "missing_gpa_for_academic_fit" && raiseGpa
          ? "required_for_action"
          : undefined,
    });
    nextState = enqueueRequest(nextState, built, ctx.now);
  }

  const revivedRequests = { ...nextState.requests };
  let revivedChanged = false;
  for (const [id, req] of Object.entries(revivedRequests)) {
    const next = reviveDismissedIfDue(req, ctx.now);
    if (next !== req && next.status !== req.status) {
      revivedRequests[id] = next;
      revivedChanged = true;
    }
  }
  if (revivedChanged) {
    nextState = {
      ...nextState,
      requests: revivedRequests,
      updatedAt: ctx.now.toISOString(),
    };
  }

  const views: EnrichmentRequestView[] = [];
  for (const trigger of activeTriggers) {
    const template = templateForTrigger(trigger);
    const idCandidates = Object.values(nextState.requests).filter(
      (r) => r.triggerKey === trigger,
    );
    for (const req of idCandidates) {
      const live = nextState.requests[req.id] ?? req;
      if (isRequestSuppressed(live, ctx.now)) continue;
      if (live.status === "completed" || live.status === "cancelled") continue;

      views.push({
        ...live,
        headline: headlineFor(trigger, live.schoolId),
        isPrimary: false,
        blocksShare: trigger === "minor_saving_or_sharing_profile",
        why: live.why || template.why,
        whoCanSee: live.whoCanSee,
      });
    }
  }

  views.sort((a, b) => {
    const ta = TRIGGER_SURFACE_ORDER.indexOf(a.triggerKey);
    const tb = TRIGGER_SURFACE_ORDER.indexOf(b.triggerKey);
    if (ta !== tb) return ta - tb;
    return (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9);
  });

  const primary = views[0] ? { ...views[0], isPrimary: true } : null;
  const requests = views.map((view, index) =>
    index === 0 ? { ...view, isPrimary: true } : { ...view, isPrimary: false },
  );

  const visibleModules = [
    ...new Set(requests.map((r) => r.module)),
  ] as ProgressiveModule[];

  const shareBlockedForMinor =
    youth &&
    Boolean(ctx.shareOrSaveAttempted) &&
    !state.extras.guardianPathAcknowledged;

  return {
    activeTriggers,
    requests,
    primaryRequest: primary,
    visibleModules,
    completionGroups: computeCompletionGroups(nextState, ctx),
    showsAllModulesAtOnce: false,
    shareBlockedForMinor,
    ageBand,
    isYouthAthlete: youth,
    nextState,
  };
}

/** Helper for tests / UI guards. */
export function countRenderableModuleForms(
  result: DecideProgressiveProfileResult,
): number {
  return result.primaryRequest ? 1 : 0;
}
