import "server-only";

import { db } from "@/db/client";
import { findLatestSessionIdForAthlete } from "@/lib/auth/authenticated-session-owner";
import { getOwnershipStore } from "@/lib/auth/ownership-store";
import type { AutopilotActionRow } from "@/lib/autopilot/create-actions-from-plan";
import { readOpenAutopilotActions, readRecentCompletedAutopilotActions } from "@/lib/autopilot/read-actions";
import { primaryEligibleHandoff, type EcosystemHandoffPlan } from "@/lib/ecosystem-handoff";
import {
  emptyEcosystemHandoffPlan,
  loadEcosystemHandoffPlan,
} from "@/lib/ecosystem-handoff/load-handoffs";
import { deriveLifecycle, familyNextAction } from "@/lib/launch-fulfillment/lifecycle";
import { getProofSprintCaseForAthlete } from "@/lib/launch-fulfillment/store";
import {
  buildReadyToActChecklist,
  decideRecruitingNextAction,
  type DecideRecruitingNextActionInput,
  type ReadyToActItem,
  type RecruitingPrimaryAction,
} from "@/lib/recruiting-board/decide-recruiting-next-action";
import { getOwnedRecruitingBoardFirstPaint } from "@/lib/recruiting-board/owned-board-first-paint";
import type { StakeholderRole } from "@/lib/intelligence-spine/contract";
import { decideNextStep } from "./decide-next-step";
import { readRecommendationProvenance } from "./plan-provenance";
import type { NextStepModel } from "./types";

/**
 * Load every input the next-step decision needs, once, for one athlete.
 *
 * Home and Autopilot both call this, which is what makes them agree. Reading
 * the same inputs is the point: the previous split let Home name a recruiting
 * action while Autopilot independently reported no plan.
 *
 * A failed read is reported as unavailable data, never as absent data — an
 * athlete with saved work must not be told to start over because a query
 * failed.
 */

export interface LoadedNextStep {
  model: NextStepModel;
  /** Board session behind the recruiting decision, when one resolved. */
  sessionId: string | null;
  /** Recruiting decision inputs, reused by Home's supporting panels. */
  decisionInput: DecideRecruitingNextActionInput;
  /**
   * The recruiting decision itself.
   *
   * Home's pipeline and readiness panels describe recruiting specifically, so
   * they read this rather than the emphasized step — which may legitimately be
   * a purchased obligation or a saved Autopilot action instead.
   */
  recruitingAction: RecruitingPrimaryAction;
  readyChecklist: ReadyToActItem[];
  /** Saved open actions, so a surface can render the whole queue. */
  autopilotActions: AutopilotActionRow[];
  /**
   * The saved row behind the emphasized step, when the step is an Autopilot
   * action. Resolved here so Home and Autopilot offer the identical control
   * rather than each re-deriving it from the queue.
   */
  stepAction: AutopilotActionRow | null;
  /**
   * Outbound ecosystem tasks for this athlete, with the reason each omitted
   * provider produced no card. Surfaces read this rather than rebuilding it, so
   * the emphasized handoff and any supporting cards come from one plan.
   */
  handoffPlan: EcosystemHandoffPlan;
}

export async function loadNextStep(input: {
  athleteId: string;
  userId: string;
  /** Latest plan time, so provenance cannot come from a later run. */
  planGeneratedAt?: Date | null;
  /**
   * Who is reading. Coach, recruiter, and sponsor views do not receive
   * schedule or academic timing. The athlete journey defaults to the athlete.
   */
  viewerRole?: StakeholderRole | null;
}): Promise<LoadedNextStep> {
  let sessionId: string | null = null;
  let sessionUnavailable = false;
  try {
    sessionId = await findLatestSessionIdForAthlete(input.athleteId);
  } catch {
    sessionUnavailable = true;
  }

  const sport = await getOwnershipStore()
    .findAthleteById(input.athleteId)
    .then((athlete) => athlete?.primarySport ?? null)
    .catch(() => undefined);
  const decisionInput: DecideRecruitingNextActionInput = { sessionId, sport };

  if (sessionId && !sessionUnavailable) {
    try {
      const firstPaint = await getOwnedRecruitingBoardFirstPaint(sessionId);
      if (firstPaint) {
        const client = firstPaint.client;
        decisionInput.status = client.status;
        decisionInput.package = client.package ?? null;
        decisionInput.verifications = client.verifications ?? [];
        decisionInput.verificationProgress = client.verificationProgress ?? null;
        decisionInput.targetStatuses = client.targetStatuses ?? null;
        decisionInput.targetStatusProgress = client.targetStatusProgress ?? null;
        decisionInput.draftCount = client.draftCount ?? null;
        decisionInput.failure = client.failure ?? null;
      } else {
        // The athlete's session no longer resolves for this viewer. Treat
        // that as unavailable rather than silently recommending a rebuild.
        sessionUnavailable = true;
      }
    } catch {
      sessionUnavailable = true;
    }
  }

  if (sessionUnavailable) {
    decisionInput.sessionUnavailable = true;
  }

  let queueUnavailable = false;
  const [sprintCase, autopilotActions, recentlyCompleted, provenance, handoffPlan] = await Promise.all([
    getProofSprintCaseForAthlete(input.athleteId).catch(() => null),
    readOpenAutopilotActions(input.athleteId).catch(() => {
      queueUnavailable = true;
      return [] as AutopilotActionRow[];
    }),
    readRecentCompletedAutopilotActions(input.athleteId).catch(() => {
      return [] as AutopilotActionRow[];
    }),
    readRecommendationProvenance(db, {
      athleteId: input.athleteId,
      generatedAt: input.planGeneratedAt ?? null,
    }).catch(() => ({ kind: "unrecorded" as const })),
    /*
     * An unreadable connectivity state yields no cards rather than cards with an
     * assumed status. Guessing Connected is the one failure mode this contract
     * exists to prevent, and a failure here must not take Home down with it.
     */
    loadEcosystemHandoffPlan(db, input.athleteId, {}, {
      viewerRole: input.viewerRole ?? "athlete",
    }).catch(() => emptyEcosystemHandoffPlan()),
  ]);

  const sprint = sprintCase
    ? (() => {
        const lifecycle = deriveLifecycle(sprintCase.state);
        const next = familyNextAction(lifecycle);
        return {
          lifecycle,
          title: next.title,
          reason: next.reason,
          href: next.href,
          dueAt: sprintCase.state.dueAt ?? null,
        };
      })()
    : null;

  const recruitingAction = decideRecruitingNextAction(decisionInput);
  const hasExecutable = autopilotActions.some(
    (action) => action.status === "todo" || action.status === "in_progress",
  );
  const decided = decideNextStep({
    recruitingAction,
    sessionUnavailable,
    sprint,
    autopilotActions,
    todayPlanFinished: recentlyCompleted.length > 0 && !hasExecutable,
    externalTask: primaryEligibleHandoff(handoffPlan),
    provenance,
    loadError: sessionUnavailable
      ? "Your recruiting board could not be loaded. Your saved work is unchanged."
      : queueUnavailable
        ? "Your action queue could not be loaded. Your saved work is unchanged."
        : null,
  });

  const model = {
    ...decided,
    developmentHistory: handoffPlan.developmentHistory,
  };
  const stepActionId = model.step?.autopilotActionId ?? null;

  return {
    model,
    sessionId,
    decisionInput,
    recruitingAction,
    readyChecklist: buildReadyToActChecklist(decisionInput),
    autopilotActions,
    stepAction: stepActionId
      ? (autopilotActions.find((action) => action.id === stepActionId) ?? null)
      : null,
    handoffPlan,
  };
}
