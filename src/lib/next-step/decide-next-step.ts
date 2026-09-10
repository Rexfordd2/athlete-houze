import type { AutopilotActionRow } from "@/lib/autopilot/create-actions-from-plan";
import { autopilotPriorityRank } from "@/lib/autopilot/action-priority";
import type { RecruitingPrimaryAction } from "@/lib/recruiting-board/decide-recruiting-next-action";
import type {
  AwaitingOthers,
  NextStep,
  NextStepModel,
  RecommendationProvenance,
} from "./types";

/**
 * Choose the one suggested next step.
 *
 * Pure and synchronous so the precedence is testable against fixtures without
 * a database. The recruiting decision is *reused*, not reimplemented: this
 * places its result relative to purchased obligations and saved Autopilot work
 * rather than forming a second opinion about recruiting.
 */

/** Sprint lifecycles that are somebody else's turn, not the athlete's. */
const SPRINT_AWAITING_LIFECYCLES = new Set(["awaiting_acceptance"]);

/**
 * Sprint lifecycles that owe the family nothing.
 *
 * `delivered` still has a family next action for the Proof Sprint page — "use
 * the delivered package" — but it is not outstanding work. Treating it as an
 * obligation would pin the emphasized step to a finished purchase forever and
 * bury every real due task behind it.
 */
const SPRINT_SETTLED_LIFECYCLES = new Set(["delivered"]);

function sprintOwesTheFamily(lifecycle: string): boolean {
  return (
    !SPRINT_AWAITING_LIFECYCLES.has(lifecycle) &&
    !SPRINT_SETTLED_LIFECYCLES.has(lifecycle)
  );
}

/**
 * Action states that are progressing but not executable by the athlete.
 *
 * An item sitting with a reviewer must not be offered as "Do this next" —
 * there is nothing for the athlete to do until somebody else acts.
 */
const AWAITING_REVIEW_STATUSES = new Set(["submitted", "needs_review"]);

export interface DecideNextStepInput {
  /** Result of the existing recruiting decision. Always present. */
  recruitingAction: RecruitingPrimaryAction;
  /** True when a board load failed. Distinct from "no board". */
  sessionUnavailable: boolean;
  /** Purchased Proof Sprint obligation, when the family has a case. */
  sprint: {
    lifecycle: string;
    title: string;
    reason: string;
    href: string;
    dueAt: string | null;
  } | null;
  /** Saved open Autopilot actions, already authorized for this athlete. */
  autopilotActions: readonly AutopilotActionRow[];
  /** True when today's saved Autopilot work exists and is already finished. */
  todayPlanFinished?: boolean;
  provenance: RecommendationProvenance;
  loadError: string | null;
}

function isExecutable(action: AutopilotActionRow): boolean {
  return !AWAITING_REVIEW_STATUSES.has(action.status);
}

/**
 * Most urgent executable action first.
 *
 * Explicit rank, then soonest due date, then a stable tiebreak — never the
 * database enum's declaration order.
 */
export function pickAutopilotAction(
  actions: readonly AutopilotActionRow[],
): AutopilotActionRow | null {
  const executable = actions.filter(isExecutable);
  if (executable.length === 0) return null;

  return [...executable].sort((a, b) => {
    const byPriority =
      autopilotPriorityRank(a.priority) - autopilotPriorityRank(b.priority);
    if (byPriority !== 0) return byPriority;
    const aDue = a.dueDate?.getTime() ?? Number.POSITIVE_INFINITY;
    const bDue = b.dueDate?.getTime() ?? Number.POSITIVE_INFINITY;
    if (aDue !== bDue) return aDue - bDue;
    return a.id.localeCompare(b.id);
  })[0]!;
}

function fromRecruiting(
  action: RecruitingPrimaryAction,
  tier: "unavailable" | "recruiting_blocking" | "recruiting_suggestion",
): NextStep {
  return {
    id: `recruiting:${action.actionKey}`,
    tier,
    title: action.title,
    reason: action.whyItMatters,
    href: action.destinationRoute,
    ctaLabel: action.ctaLabel,
    estimatedEffort: action.estimatedEffort,
    blocking: action.blocking,
    dueAt: null,
    autopilotActionId: null,
  };
}

export function decideNextStep(input: DecideNextStepInput): NextStepModel {
  const awaiting: AwaitingOthers[] = [];

  if (input.sprint && SPRINT_AWAITING_LIFECYCLES.has(input.sprint.lifecycle)) {
    awaiting.push({
      id: `sprint:${input.sprint.lifecycle}`,
      title: input.sprint.title,
      reason: input.sprint.reason,
      href: input.sprint.href,
    });
  }
  for (const action of input.autopilotActions) {
    if (isExecutable(action)) continue;
    awaiting.push({
      id: `autopilot:${action.id}`,
      title: action.title,
      reason:
        action.status === "submitted"
          ? "Submitted and waiting on a reviewer."
          : "Marked needs review and waiting on a reviewer.",
      href: "/dashboard/autopilot",
    });
  }

  const base = { awaiting, provenance: input.provenance, loadError: input.loadError };

  // 1. Unavailable data. Saved work must never be reported as absent.
  if (input.sessionUnavailable) {
    return { ...base, step: fromRecruiting(input.recruitingAction, "unavailable") };
  }

  // 2. Blocking recruiting work.
  if (input.recruitingAction.blocking) {
    return {
      ...base,
      step: fromRecruiting(input.recruitingAction, "recruiting_blocking"),
    };
  }

  // 3. A purchased obligation, when it is actually the family's turn.
  if (input.sprint && sprintOwesTheFamily(input.sprint.lifecycle)) {
    return {
      ...base,
      step: {
        /*
         * Its own id namespace. This used to borrow the recruiting
         * `review_top_programs` key purely to satisfy a type, which made a
         * Proof Sprint obligation indistinguishable from a recruiting action.
         */
        id: `sprint:${input.sprint.lifecycle}`,
        tier: "sprint_obligation",
        title: input.sprint.title,
        reason: input.sprint.reason,
        href: input.sprint.href,
        ctaLabel: "Open Proof Sprint",
        estimatedEffort: null,
        blocking: false,
        dueAt: input.sprint.dueAt,
        autopilotActionId: null,
      },
    };
  }

  // 4. Saved, actionable, due work.
  const action = pickAutopilotAction(input.autopilotActions);
  if (action) {
    return {
      ...base,
      step: {
        id: `autopilot:${action.id}`,
        tier: "autopilot_due",
        title: action.title,
        reason: action.description?.trim() || action.expectedOutcome,
        href: "/dashboard/autopilot",
        ctaLabel: "Open Autopilot",
        estimatedEffort: null,
        blocking: false,
        dueAt: action.dueDate?.toISOString() ?? null,
        autopilotActionId: action.id,
      },
    };
  }

  if (input.todayPlanFinished) {
    return {
      ...base,
      step: {
        id: "autopilot:planned-complete",
        tier: "planned_complete",
        title: "Today's planned work is complete",
        reason:
          "You finished the saved actions for today. Refresh still shows that completed work. New work is not invented just to expose a Complete button.",
        href: "/dashboard/autopilot",
        ctaLabel: "See what you finished",
        estimatedEffort: null,
        blocking: false,
        dueAt: null,
        autopilotActionId: null,
      },
    };
  }

  /*
   * 5. Optional recruiting suggestion.
   *
   * Reached when Autopilot has nothing executable, which is exactly the case
   * an empty generated-plan history produces. An empty plan history therefore
   * cannot hide a real recruiting next step.
   */
  return {
    ...base,
    step: fromRecruiting(input.recruitingAction, "recruiting_suggestion"),
  };
}
