"use server";

import { revalidatePath } from "next/cache";
import { and, asc, eq, inArray } from "drizzle-orm";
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
  actionStatusSchema,
  completionPayloadSchema,
  type ActionStatus,
  type CompletionPayload,
} from "@/lib/autopilot/action-schemas";
import type { AutopilotActionRow } from "@/lib/autopilot/create-actions-from-plan";
import { updateAutopilotActionStatus } from "@/lib/autopilot/update-action-status";
import {
  approveEntity,
  rejectEntity,
  submitForReview,
} from "@/lib/reviews/review-entity";

/**
 * Autopilot writes are authorized by the caller's real relationship to the
 * athlete that owns the row, resolved server-side from the submitted id.
 * Approve and reject additionally require review authority, so an athlete
 * cannot approve their own material.
 */

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export async function getActionsForAthlete(
  athleteId: string,
): Promise<AutopilotActionRow[]> {
  const openStatuses = ["todo", "in_progress", "submitted", "needs_review"] as const;

  return db
    .select()
    .from(autopilotActions)
    .where(
      and(
        eq(autopilotActions.athleteId, athleteId),
        inArray(autopilotActions.status, [...openStatuses]),
      ),
    )
    .orderBy(asc(autopilotActions.priority), asc(autopilotActions.dueDate));
}

export async function getTodaysActionsForAthlete(
  athleteId: string,
): Promise<AutopilotActionRow[]> {
  const actions = await getActionsForAthlete(athleteId);
  const todayStart = startOfToday();
  return actions.filter(
    (a) => !a.dueDate || a.dueDate >= todayStart || a.status !== "completed",
  );
}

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

  try {
    const { action } = await authorizeAutopilotActionWrite(actionId);
    await updateAutopilotActionStatus(db, action.id, parsed.data);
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
    const { action } = await authorizeAutopilotActionWrite(actionId);
    /*
     * Completing an already-completed action is a replay, not an error: report
     * success without recording the work twice.
     */
    if (action.status === "completed") {
      return { success: true as const, alreadyCompleted: true as const };
    }
    const result = await completeAutopilotAction(db, action.id, parsed.data);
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
    const { action } = await authorizeAutopilotActionWrite(actionId);

    await db
      .update(autopilotActions)
      .set({
        metadata: { ...(action.metadata ?? {}), ...parsed.data },
        updatedAt: new Date(),
      })
      .where(eq(autopilotActions.id, action.id));

    await submitForReview(db, "autopilot_action", action.id, {
      athleteId: action.athleteId,
      metadata: parsed.data,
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
    const { action } = await authorizeAutopilotActionReview(actionId);

    await approveEntity(db, "autopilot_action", action.id, undefined, {
      athleteId: action.athleteId,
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
    const { action } = await authorizeAutopilotActionReview(actionId);

    await rejectEntity(db, "autopilot_action", action.id, trimmedReason, undefined, {
      athleteId: action.athleteId,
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
    const { run } = await authorizeAgentRunReview(runId);

    await approveEntity(db, "agent_run", run.id, undefined, {
      athleteId: run.athleteId,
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
    const { run } = await authorizeAgentRunReview(runId);

    await rejectEntity(db, "agent_run", run.id, trimmedReason, undefined, {
      athleteId: run.athleteId,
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
    const { plan } = await authorizeAutopilotPlanReview(planId);

    await approveEntity(db, "autopilot_plan", plan.id, undefined, {
      athleteId: plan.athleteId,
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
    const { plan } = await authorizeAutopilotPlanReview(planId);

    await rejectEntity(db, "autopilot_plan", plan.id, trimmedReason, undefined, {
      athleteId: plan.athleteId,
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
