"use server";

import { revalidatePath } from "next/cache";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { agentRuns, autopilotActions, autopilotPlans } from "@/db/schema";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { completeAutopilotAction } from "@/lib/autopilot/complete-action";
import {
  actionStatusSchema,
  completionPayloadSchema,
  type ActionStatus,
  type CompletionPayload,
} from "@/lib/autopilot/action-schemas";
import type { AutopilotActionRow } from "@/lib/autopilot/create-actions-from-plan";

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export async function getActionsForAthlete(
  athleteId: string = DEMO_ATHLETE_ID,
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
  athleteId: string = DEMO_ATHLETE_ID,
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

  try {
    await db
      .update(autopilotActions)
      .set({ status: parsed.data, updatedAt: new Date() })
      .where(eq(autopilotActions.id, actionId));
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Update failed",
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
    const result = await completeAutopilotAction(db, actionId, parsed.data);
    revalidatePath("/dashboard");
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: err instanceof Error ? err.message : "Completion failed",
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

  const [action] = await db
    .select()
    .from(autopilotActions)
    .where(eq(autopilotActions.id, actionId))
    .limit(1);

  if (!action) return { success: false, error: "Action not found" };

  await db
    .update(autopilotActions)
    .set({
      status: "submitted",
      approvalStatus: "needs_review",
      metadata: { ...(action.metadata ?? {}), ...parsed.data },
      updatedAt: new Date(),
    })
    .where(eq(autopilotActions.id, actionId));

  revalidatePath("/dashboard");
  return { success: true };
}

export async function approveAction(actionId: string) {
  await db
    .update(autopilotActions)
    .set({
      approvalStatus: "approved",
      status: "in_progress",
      updatedAt: new Date(),
    })
    .where(eq(autopilotActions.id, actionId));
  revalidatePath("/dashboard");
  return { success: true };
}

export async function rejectAction(actionId: string, reason: string) {
  await db
    .update(autopilotActions)
    .set({
      approvalStatus: "rejected",
      status: "needs_review",
      metadata: { rejectionReason: reason },
      updatedAt: new Date(),
    })
    .where(eq(autopilotActions.id, actionId));
  revalidatePath("/dashboard");
  return { success: true };
}

export async function approveAgentRun(runId: string) {
  await db
    .update(agentRuns)
    .set({
      approvalStatus: "approved",
      reviewedAt: new Date(),
      reviewedBy: "demo-parent",
    })
    .where(eq(agentRuns.id, runId));
  revalidatePath("/dashboard");
  return { success: true };
}

export async function rejectAgentRun(runId: string, reason: string) {
  await db
    .update(agentRuns)
    .set({
      approvalStatus: "rejected",
      reviewReason: reason,
      reviewedAt: new Date(),
      reviewedBy: "demo-parent",
    })
    .where(eq(agentRuns.id, runId));
  revalidatePath("/dashboard");
  return { success: true };
}

export async function approveAutopilotPlan(planId: string) {
  await db
    .update(autopilotPlans)
    .set({
      approvalStatus: "approved",
      reviewedAt: new Date(),
      reviewedBy: "demo-parent",
    })
    .where(eq(autopilotPlans.id, planId));
  revalidatePath("/dashboard");
  return { success: true };
}

export async function rejectAutopilotPlan(planId: string, reason: string) {
  await db
    .update(autopilotPlans)
    .set({
      approvalStatus: "rejected",
      reviewReason: reason,
      reviewedAt: new Date(),
      reviewedBy: "demo-parent",
    })
    .where(eq(autopilotPlans.id, planId));
  revalidatePath("/dashboard");
  return { success: true };
}
