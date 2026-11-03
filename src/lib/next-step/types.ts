/**
 * The one suggested next step, shared by Home and Autopilot.
 *
 * Home used to run `decideRecruitingNextAction` plus its own Proof Sprint
 * precedence while Autopilot independently took the first row of a persisted
 * action list, so the two surfaces could disagree — Home naming a recruiting
 * action while Autopilot reported no plan. Both now read this model.
 *
 * Client-safe: types only, no database or server imports.
 */

import type {
  DevelopmentHistoryEntry,
  EcosystemHandoff,
} from "@/lib/ecosystem-handoff/types";

/**
 * Precedence tiers, highest first. Ordering is explicit because the previous
 * behaviour depended on incidental ordering — the action_priority enum is
 * declared low to urgent, so taking the first row of an ascending sort
 * surfaced the *least* urgent work.
 */
export const NEXT_STEP_TIERS = [
  /** Data could not be loaded. Never presented as absent data. */
  "unavailable",
  /** Recruiting work that blocks everything downstream. */
  "recruiting_blocking",
  /** A purchased obligation the family is owed. */
  "sprint_obligation",
  /** Saved, actionable, due work the athlete can execute now. */
  "autopilot_due",
  /**
   * A task that is genuinely completed in another ecosystem product.
   *
   * Below every Houze-internal tier on purpose. Athlete Houze is the ecosystem
   * home, so an outbound task never outranks the athlete's own saved or blocking
   * work — it only surfaces once nothing inside Houze is waiting on them.
   */
  "external_task",
  /** Today's saved Autopilot work is finished. */
  "planned_complete",
  /** Useful but non-blocking recruiting suggestion. */
  "recruiting_suggestion",
] as const;

export type NextStepTier = (typeof NEXT_STEP_TIERS)[number];

export interface NextStep {
  /**
   * Stable identifier. The same situation produces the same id on both
   * surfaces, which is what makes "these two agree" testable.
   */
  id: string;
  tier: NextStepTier;
  title: string;
  reason: string;
  /** Where the originating tool actually is. */
  href: string;
  /** Verb for the direct control, e.g. "Verify sources". */
  ctaLabel: string;
  estimatedEffort: string | null;
  blocking: boolean;
  dueAt: string | null;
  /**
   * Set only when this step is a saved Autopilot action the athlete can
   * complete in place, so the emphasized section can offer that control
   * instead of only a link.
   */
  autopilotActionId: string | null;
  /**
   * Set only when this step is completed in another ecosystem product.
   *
   * Carries the External Task Handoff Contract, so the surface can answer why,
   * what, done-when, whether it syncs, and how to return *before* the athlete
   * leaves. Optional so every existing internal step is unchanged.
   */
  handoff?: EcosystemHandoff | null;
}

/**
 * An item that is progressing but is somebody else's turn.
 *
 * Deliberately separate from `NextStep`: work waiting on a reviewer is not the
 * athlete's executable "Do this next", so it is reported as status rather than
 * promoted into the emphasized section.
 */
export interface AwaitingOthers {
  id: string;
  title: string;
  reason: string;
  href: string;
}

/**
 * How a saved recommendation was actually produced.
 *
 * `unrecorded` is the honest answer for a plan generated before provenance was
 * captured. Current environment configuration cannot establish whether an old
 * plan came from a model or a fallback, so it is never used to decide this.
 */
export type RecommendationProvenance =
  | { kind: "ai_model"; providerName: string; modelName: string | null }
  | { kind: "deterministic_rules" }
  | { kind: "unrecorded" };

export interface NextStepModel {
  /** Null when nothing is outstanding. */
  step: NextStep | null;
  awaiting: AwaitingOthers[];
  provenance: RecommendationProvenance;
  /** Present when some input could not be loaded. */
  loadError: string | null;
  /**
   * Linked development reports already on file. Present after a next-step load.
   * A self-report does not add to it, and a refresh recomputes it.
   */
  developmentHistory?: DevelopmentHistoryEntry[];
}

export type NextStepKind =
  | "missing_inputs"
  | "review_required"
  | "ready_to_act"
  | "waiting";

export const NEXT_STEP_KIND_LABELS: Record<NextStepKind, string> = {
  missing_inputs: "Missing inputs",
  review_required: "Review required",
  ready_to_act: "Ready to act",
  waiting: "Waiting for a response",
};

/** Honest status for the emphasized card. Completing a task is not a workout or a sent message. */
export function nextStepKind(step: NextStep): NextStepKind {
  if (step.tier === "unavailable") return "missing_inputs";
  if (step.tier === "recruiting_blocking" || step.blocking) return "review_required";
  if (step.tier === "planned_complete") return "waiting";
  return "ready_to_act";
}

/**
 * True when finishing this step requires leaving Athlete Houze.
 *
 * Read by surfaces that must show the handoff explanation instead of a plain
 * link, so the check lives here rather than being re-derived from the tier at
 * each call site.
 */
export function stepLeavesAthleteHouze(step: NextStep): boolean {
  return step.tier === "external_task" && Boolean(step.handoff);
}
