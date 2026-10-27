"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { autopilotActions } from "@/db/schema";
import { redactProductionError } from "@/lib/dev/mvp-guards";
import { completeAutopilotAction } from "@/lib/autopilot/complete-action";
import {
  authorizeAgentRunReview,
  authorizeAutopilotActionReview,
  authorizeAutopilotActionWrite,
  authorizeAutopilotPlanReview,
  requireAutopilotReviewerAccess,
  requireAutopilotWriteAccess,
} from "@/lib/autopilot/authorize-autopilot-entity";
import {
  actorStillAuthorized,
  autopilotActorFromAccess,
} from "@/lib/autopilot/autopilot-actor";
import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";
import {
  actionStatusSchema,
  completionPayloadSchema,
  type ActionStatus,
  type CompletionPayload,
} from "@/lib/autopilot/action-schemas";
import {
  isDirectlySettableActionStatus,
  updateAutopilotActionStatus,
} from "@/lib/autopilot/update-action-status";
import {
  approveEntity,
  rejectEntity,
  submitForReview,
} from "@/lib/reviews/review-entity";
import type { Reviewer, ReviewerRole } from "@/lib/reviews/types";
import type { AthleteAccessContext } from "@/lib/auth/athlete-authorization";

/**
 * Autopilot writes are authorized by the caller's real relationship to the
 * athlete that owns the row, resolved server-side from the submitted id.
 * The review record names that caller. It does not use the demo operator label.
 */
function reviewerFromAccess(access: AthleteAccessContext): Reviewer {
  const relationship = access.relationship.relationshipType;
  const role: ReviewerRole =
    relationship === "guardian"
      ? "parent"
      : relationship === "coach" || relationship === "trainer"
        ? "coach"
        : relationship === "athlete_self"
          ? "athlete"
          : "operator";
  return {
    id: access.user.id,
    label: access.user.fullName.trim() || access.user.email,
    role,
  };
}

/**
 * Approve and reject additionally require review authority, so an athlete
 * cannot approve their own material.
 */

/*
 * Action readers moved to `@/lib/autopilot/read-actions`, a `server-only`
 * module. Exported from here they were callable server actions that queried a
 * supplied athlete id with no authorization of their own, and a `"use server"`
 * module may only export async functions.
 */

export async function updateActionStatus(
  actionId: string,
  status: ActionStatus,
): Promise<{ success: boolean; error?: string }> {
  const parsed = actionStatusSchema.safeParse(status);
  if (!parsed.success) {
    return { success: false, error: "Invalid status" };
  }

  if (parsed.data === "completed") {
    return {
      success: false,
      error: "Invalid status: completion must go through completeAutopilotAction",
    };
  }
  if (!isDirectlySettableActionStatus(parsed.data)) {
    return { success: false, error: "Invalid status" };
  }

  try {
    const { action, access } = await authorizeAutopilotActionWrite(actionId);
    await updateAutopilotActionStatus(
      db,
      autopilotActorFromAccess(access),
      action.id,
      parsed.data,
    );
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/autopilot");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: redactProductionError(err, "Update failed"),
    };
  }
}

export async function completeAction(
  actionId: string,
  payload: CompletionPayload = {},
) {
  const parsed = completionPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    return { success: false as const, error: "Invalid completion payload" };
  }

  try {
    const { action, access } = await authorizeAutopilotActionWrite(actionId);
    /*
     * Completing an already-completed action is a replay, not an error: report
     * success without recording the work twice.
     */
    if (action.status === "completed") {
      return { success: true as const, alreadyCompleted: true as const };
    }
    const result = await completeAutopilotAction(
      db,
      autopilotActorFromAccess(access),
      action.id,
      parsed.data,
    );
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/autopilot");
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Completion failed"),
    };
  }
}

export async function submitActionForReview(
  actionId: string,
  payload: CompletionPayload = {},
) {
  const parsed = completionPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    return { success: false, error: "Invalid payload" };
  }

  try {
    const { action, access } = await authorizeAutopilotActionWrite(actionId);
    const actor = autopilotActorFromAccess(access);

    const updated = await db
      .update(autopilotActions)
      .set({
        metadata: { ...(action.metadata ?? {}), ...parsed.data },
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(autopilotActions.id, action.id),
          eq(autopilotActions.athleteId, actor.athleteId),
          actorStillAuthorized(actor),
        ),
      )
      .returning({ id: autopilotActions.id });
    if (updated.length === 0) throw new OwnershipAuthorizationError();

    await submitForReview(db, "autopilot_action", action.id, {
      athleteId: action.athleteId,
      metadata: parsed.data,
      actor,
      reviewer: reviewerFromAccess(access),
    });

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/autopilot");
    return { success: true };
  } catch (err) {
    return { success: false, error: redactProductionError(err, "Submit failed") };
  }
}

export async function approveAction(actionId: string) {
  try {
    const { action, access } = await authorizeAutopilotActionReview(actionId);

    await approveEntity(db, "autopilot_action", action.id, reviewerFromAccess(access), {
      athleteId: action.athleteId,
      actor: autopilotActorFromAccess(access),
      metadata: { previousApprovalStatus: action.approvalStatus },
    });

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/autopilot");
    return { success: true };
  } catch (err) {
    return { success: false, error: redactProductionError(err, "Approval failed") };
  }
}

export async function rejectAction(actionId: string, reason: string) {
  const trimmedReason = reason?.trim() ?? "";
  if (!trimmedReason) {
    return { success: false, error: "A rejection reason is required" };
  }

  try {
    const { action, access } = await authorizeAutopilotActionReview(actionId);

    await rejectEntity(db, "autopilot_action", action.id, trimmedReason, reviewerFromAccess(access), {
      athleteId: action.athleteId,
      actor: autopilotActorFromAccess(access),
      metadata: { previousApprovalStatus: action.approvalStatus },
    });

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/autopilot");
    return { success: true };
  } catch (err) {
    return { success: false, error: redactProductionError(err, "Rejection failed") };
  }
}

export async function approveAgentRun(runId: string) {
  try {
    const { run, access } = await authorizeAgentRunReview(runId);

    await approveEntity(db, "agent_run", run.id, undefined, {
      athleteId: run.athleteId,
      actor: autopilotActorFromAccess(access),
      metadata: { agentId: run.agentId },
    });

    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return { success: false, error: redactProductionError(err, "Approval failed") };
  }
}

export async function rejectAgentRun(runId: string, reason: string) {
  const trimmedReason = reason?.trim() ?? "";
  if (!trimmedReason) {
    return { success: false, error: "A rejection reason is required" };
  }

  try {
    const { run, access } = await authorizeAgentRunReview(runId);

    await rejectEntity(db, "agent_run", run.id, trimmedReason, undefined, {
      athleteId: run.athleteId,
      actor: autopilotActorFromAccess(access),
      metadata: { agentId: run.agentId },
    });

    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return { success: false, error: redactProductionError(err, "Rejection failed") };
  }
}

export async function approveAutopilotPlan(planId: string) {
  try {
    const { plan, access } = await authorizeAutopilotPlanReview(planId);

    await approveEntity(db, "autopilot_plan", plan.id, undefined, {
      athleteId: plan.athleteId,
      actor: autopilotActorFromAccess(access),
    });

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/autopilot");
    return { success: true };
  } catch (err) {
    return { success: false, error: redactProductionError(err, "Approval failed") };
  }
}

export async function rejectAutopilotPlan(planId: string, reason: string) {
  const trimmedReason = reason?.trim() ?? "";
  if (!trimmedReason) {
    return { success: false, error: "A rejection reason is required" };
  }

  try {
    const { plan, access } = await authorizeAutopilotPlanReview(planId);

    await rejectEntity(db, "autopilot_plan", plan.id, trimmedReason, undefined, {
      athleteId: plan.athleteId,
      actor: autopilotActorFromAccess(access),
    });

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/autopilot");
    return { success: true };
  } catch (err) {
    return { success: false, error: redactProductionError(err, "Rejection failed") };
  }
}

/**
 * Read-only helper for surfaces that already resolved an authorized athlete.
 * Exposed so callers can confirm write access before rendering a control that
 * would otherwise fail on submit.
 */
export async function canWriteAutopilotForAthlete(
  athleteId: string,
): Promise<boolean> {
  try {
    await requireAutopilotWriteAccess(athleteId);
    return true;
  } catch {
    return false;
  }
}

/** True only when the caller may review this athlete's material. */
export async function canReviewAutopilotForAthlete(
  athleteId: string,
): Promise<boolean> {
  try {
    await requireAutopilotReviewerAccess(athleteId);
    return true;
  } catch {
    return false;
  }
}
