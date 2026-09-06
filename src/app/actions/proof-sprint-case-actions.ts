"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getOwnershipStore } from "@/lib/auth";
import {
  requireAthleteWriteAccess,
  requireAuthenticatedOperator,
} from "@/lib/auth/athlete-authorization";
import { redactProductionError } from "@/lib/dev/mvp-guards";
import {
  acceptComplimentaryCase,
  approveDeliverable,
  markDelivered,
  recordReviewScheduled,
  requestReviewScheduling,
  setTaskCompletion,
  type DeliverableKey,
} from "@/lib/launch-fulfillment/lifecycle";
import {
  getProofSprintCaseForAthlete,
  saveProofSprintCaseState,
} from "@/lib/launch-fulfillment/store";

function revalidateProofSprint() {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/proof-sprint");
  revalidatePath("/dashboard/parent-summary");
  revalidatePath("/dashboard/proof-sprint-cases");
}

async function operatorTokens() {
  const h = await headers();
  return {
    headerToken:
      h.get("x-operator-token") ?? h.get("x-athlete-houze-operator-token"),
  };
}

export async function acceptComplimentaryProofSprintCaseAction(packageAthleteId: string) {
  try {
    const store = getOwnershipStore();
    const operator = await requireAuthenticatedOperator(store, await operatorTokens());
    const current = await getProofSprintCaseForAthlete(packageAthleteId);
    if (!current) {
      return { success: false as const, error: "Proof Sprint case not found." };
    }
    const next = acceptComplimentaryCase(current.state, { acceptedAt: new Date() });
    if (next === current.state) {
      return { success: false as const, error: "Case is not ready to accept." };
    }
    await saveProofSprintCaseState({
      packageId: current.packageId,
      state: next,
      paymentStatus: "comped",
      packageStatus: "active",
    });
    revalidateProofSprint();
    return { success: true as const, dueAt: next.dueAt, acceptedBy: operator.id };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not accept this case."),
    };
  }
}

export async function approveProofSprintDeliverableAction(input: {
  athleteId: string;
  deliverable: DeliverableKey;
}) {
  try {
    const store = getOwnershipStore();
    const operator = await requireAuthenticatedOperator(store, await operatorTokens());
    const current = await getProofSprintCaseForAthlete(input.athleteId);
    if (!current) {
      return { success: false as const, error: "Proof Sprint case not found." };
    }
    const next = approveDeliverable(current.state, input.deliverable, {
      approvedBy: operator.id,
    });
    await saveProofSprintCaseState({ packageId: current.packageId, state: next });
    revalidateProofSprint();
    return { success: true as const };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not approve this deliverable."),
    };
  }
}

export async function markProofSprintDeliveredAction(athleteId: string) {
  try {
    const store = getOwnershipStore();
    await requireAuthenticatedOperator(store, await operatorTokens());
    const current = await getProofSprintCaseForAthlete(athleteId);
    if (!current) {
      return { success: false as const, error: "Proof Sprint case not found." };
    }
    const next = markDelivered(current.state);
    if (!next.deliveredAt) {
      return { success: false as const, error: "Approve every deliverable before delivery." };
    }
    await saveProofSprintCaseState({
      packageId: current.packageId,
      state: next,
      packageStatus: "completed",
    });
    revalidateProofSprint();
    return { success: true as const };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not mark delivery complete."),
    };
  }
}

export async function recordProofSprintReviewScheduledAction(input: {
  athleteId: string;
  notes: string;
}) {
  try {
    const store = getOwnershipStore();
    await requireAuthenticatedOperator(store, await operatorTokens());
    const current = await getProofSprintCaseForAthlete(input.athleteId);
    if (!current) {
      return { success: false as const, error: "Proof Sprint case not found." };
    }
    const next = recordReviewScheduled(current.state, { notes: input.notes });
    if (next.reviewScheduling.status !== "scheduled") {
      return { success: false as const, error: "Add a scheduling note before recording status." };
    }
    await saveProofSprintCaseState({ packageId: current.packageId, state: next });
    revalidateProofSprint();
    return { success: true as const };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not record review scheduling."),
    };
  }
}

export async function requestProofSprintReviewAction(athleteId: string) {
  try {
    const store = getOwnershipStore();
    await requireAthleteWriteAccess(store, athleteId, "recruiting_board");
    const current = await getProofSprintCaseForAthlete(athleteId);
    if (!current) {
      return { success: false as const, error: "Proof Sprint case not found." };
    }
    const next = requestReviewScheduling(current.state);
    await saveProofSprintCaseState({ packageId: current.packageId, state: next });
    revalidateProofSprint();
    return { success: true as const };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not request the review."),
    };
  }
}

export async function setProofSprintTaskCompletionAction(input: {
  athleteId: string;
  taskId: string;
  completed: boolean;
}) {
  try {
    const store = getOwnershipStore();
    await requireAthleteWriteAccess(store, input.athleteId, "recruiting_board");
    const current = await getProofSprintCaseForAthlete(input.athleteId);
    if (!current) {
      return { success: false as const, error: "Proof Sprint case not found." };
    }
    const next = setTaskCompletion(current.state, input.taskId, input.completed);
    await saveProofSprintCaseState({ packageId: current.packageId, state: next });
    revalidateProofSprint();
    return { success: true as const };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not update the checklist."),
    };
  }
}
