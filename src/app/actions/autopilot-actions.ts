"use server";

import { revalidatePath } from "next/cache";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { agentRuns, autopilotActions, autopilotPlans } from "@/db/schema";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import {
  assertDemoMutationsAllowed,
  redactProductionError,
} from "@/lib/dev/mvp-guards";
import { completeAutopilotAction } from "@/lib/autopilot/complete-action";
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
  try {
    assertDemoMutationsAllowed();
  } catch (err) {
    return { success: false, error: redactProductionError(err) };
  }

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
    await updateAutopilotActionStatus(db, actionId, parsed.data);
    revalidatePath("/dashboard");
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
  try {
    assertDemoMutationsAllowed();
  } catch (err) {
    return { success: false as const, error: redactProductionError(err) };
  }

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
      error: redactProductionError(err, "Completion failed"),
    };
  }
}

export async function submitActionForReview(
  actionId: string,
  payload: CompletionPayload = {},
) {
  try {
    assertDemoMutationsAllowed();
  } catch (err) {
    return { success: false, error: redactProductionError(err) };
  }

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
      metadata: { ...(action.metadata ?? {}), ...parsed.data },
      updatedAt: new Date(),
    })
    .where(eq(autopilotActions.id, actionId));

  await submitForReview(db, "autopilot_action", actionId, {
    athleteId: action.athleteId,
    metadata: parsed.data,
  });

  revalidatePath("/dashboard");
  return { success: true };
}

export async function approveAction(actionId: string) {
  try {
    assertDemoMutationsAllowed();
  } catch (err) {
    return { success: false, error: redactProductionError(err) };
  }

  const [action] = await db
    .select()
    .from(autopilotActions)
    .where(eq(autopilotActions.id, actionId))
    .limit(1);

  if (!action) return { success: false, error: "Action not found" };

  await approveEntity(db, "autopilot_action", actionId, undefined, {
    athleteId: action.athleteId,
    metadata: { previousApprovalStatus: action.approvalStatus },
  });

  revalidatePath("/dashboard");
  return { success: true };
}

export async function rejectAction(actionId: string, reason: string) {
  try {
    assertDemoMutationsAllowed();
  } catch (err) {
    return { success: false, error: redactProductionError(err) };
  }

  const [action] = await db
    .select()
    .from(autopilotActions)
    .where(eq(autopilotActions.id, actionId))
    .limit(1);

  if (!action) return { success: false, error: "Action not found" };

  await rejectEntity(db, "autopilot_action", actionId, reason, undefined, {
    athleteId: action.athleteId,
    metadata: { previousApprovalStatus: action.approvalStatus },
  });

  revalidatePath("/dashboard");
  return { success: true };
}

export async function approveAgentRun(runId: string) {
  try {
    assertDemoMutationsAllowed();
  } catch (err) {
    return { success: false, error: redactProductionError(err) };
  }

  const [run] = await db
    .select()
    .from(agentRuns)
    .where(eq(agentRuns.id, runId))
    .limit(1);

  if (!run) return { success: false, error: "Agent run not found" };

  await approveEntity(db, "agent_run", runId, undefined, {
    athleteId: run.athleteId,
    metadata: { agentId: run.agentId },
  });

  revalidatePath("/dashboard");
  return { success: true };
}

export async function rejectAgentRun(runId: string, reason: string) {
  try {
    assertDemoMutationsAllowed();
  } catch (err) {
    return { success: false, error: redactProductionError(err) };
  }

  const [run] = await db
    .select()
    .from(agentRuns)
    .where(eq(agentRuns.id, runId))
    .limit(1);

  if (!run) return { success: false, error: "Agent run not found" };

  await rejectEntity(db, "agent_run", runId, reason, undefined, {
    athleteId: run.athleteId,
    metadata: { agentId: run.agentId },
  });

  revalidatePath("/dashboard");
  return { success: true };
}

export async function approveAutopilotPlan(planId: string) {
  try {
    assertDemoMutationsAllowed();
  } catch (err) {
    return { success: false, error: redactProductionError(err) };
  }

  const [plan] = await db
    .select()
    .from(autopilotPlans)
    .where(eq(autopilotPlans.id, planId))
    .limit(1);

  if (!plan) return { success: false, error: "Plan not found" };

  await approveEntity(db, "autopilot_plan", planId, undefined, {
    athleteId: plan.athleteId,
  });

  revalidatePath("/dashboard");
  return { success: true };
}

export async function rejectAutopilotPlan(planId: string, reason: string) {
  try {
    assertDemoMutationsAllowed();
  } catch (err) {
    return { success: false, error: redactProductionError(err) };
  }

  const [plan] = await db
    .select()
    .from(autopilotPlans)
    .where(eq(autopilotPlans.id, planId))
    .limit(1);

  if (!plan) return { success: false, error: "Plan not found" };

  await rejectEntity(db, "autopilot_plan", planId, reason, undefined, {
    athleteId: plan.athleteId,
  });

  revalidatePath("/dashboard");
  return { success: true };
}
