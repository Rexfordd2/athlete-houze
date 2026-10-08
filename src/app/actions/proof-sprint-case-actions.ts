"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getOwnershipStore } from "@/lib/auth";
import { PROOF_SPRINT } from "@/lib/launch";
import { requireCommercialProofSprintEligibility } from "@/lib/launch-fulfillment/commercial-eligibility";
import {
  requireAthleteWriteAccess,
  requireAuthenticatedOperator,
} from "@/lib/auth/athlete-authorization";
import { redactProductionError } from "@/lib/dev/mvp-guards";
import {
  acceptComplimentaryCase,
  acceptCommercialCase,
  approveDeliverable,
  markDelivered,
  recordReviewScheduled,
  requestReviewScheduling,
  setTaskCompletion,
  type DeliverableKey,
} from "@/lib/launch-fulfillment/lifecycle";
import {
  createPendingCommercialProofSprintCase,
  getProofSprintCaseForAthlete,
  recordProofSprintOfflinePayment,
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
    if (!current || current.paymentStatus !== "comped" || current.state.accessPath !== "complimentary_team") {
      return { success: false as const, error: "No approved complimentary team case exists." };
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

/** Protected: only a signed-in operator can enroll a paid case. */
export async function createCommercialProofSprintCaseAction(athleteId: string) {
  try {
    const operator = await requireAuthenticatedOperator(getOwnershipStore(), await operatorTokens());
    await requireCommercialProofSprintEligibility(athleteId);
    const current = await createPendingCommercialProofSprintCase({ athleteId });
    if (!current) return { success: false as const, error: "Unable to create paid case." };
    revalidateProofSprint();
    return { success: true as const, packageId: current.packageId, operatorId: operator.id };
  } catch (err) {
    return { success: false as const, error: redactProductionError(err, "Could not create paid case.") };
  }
}

/**
 * The operator must independently verify settlement and retain the
 * external receipt; typing a reference alone is NOT proof of payment.
 */
export async function recordCommercialProofSprintPaymentAction(input: {
  athleteId: string;
  method: "cash" | "card_present" | "bank_transfer";
  reference: string;
  confirmedSettled: boolean;
}) {
  try {
    const operator = await requireAuthenticatedOperator(getOwnershipStore(), await operatorTokens());
    if (input.confirmedSettled !== true) {
      return { success: false as const, error: "Confirm the full $150 settled in-person payment first." };
    }
    await requireCommercialProofSprintEligibility(input.athleteId);
    const current = await recordProofSprintOfflinePayment({
      athleteId: input.athleteId,
      amountCents: PROOF_SPRINT.priceCents,
      method: input.method,
      reference: input.reference,
      recordedBy: operator.id,
    });
    revalidateProofSprint();
    return { success: true as const, paymentStatus: current.paymentStatus };
  } catch (err) {
    return { success: false as const, error: redactProductionError(err, "Could not record in-person payment.") };
  }
}

/**
 * The paid 72-hour fulfillment clock starts only after settled offline
 * payment, current consent, complete operator-reviewed intake, and an
 * explicit acceptance. This does NOT activate Vanta or NIL Roster.
 */
export async function acceptCommercialProofSprintCaseAction(input: {
  athleteId: string;
  intakeReviewed: boolean;
}) {
  try {
    const operator = await requireAuthenticatedOperator(getOwnershipStore(), await operatorTokens());
    if (input.intakeReviewed !== true) {
      return { success: false as const, error: "Review required intake before accepting." };
    }
    await requireCommercialProofSprintEligibility(input.athleteId);
    const current = await getProofSprintCaseForAthlete(input.athleteId);
    if (
      !current ||
      current.state.accessPath !== "commercial_reservation" ||
      current.paymentStatus !== "paid_offline"
    ) {
      return { success: false as const, error: "A settled in-person payment is required." };
    }
    if (current.state.operatorAcceptedAt || current.state.deliveredAt) {
      return { success: false as const, error: "This paid case was already accepted." };
    }
    const now = new Date();
    const next = acceptCommercialCase({
      ...current.state,
      intakeCompletedAt: current.state.intakeCompletedAt ?? now.toISOString(),
      consentCompletedAt: now.toISOString(),
    }, { acceptedAt: now });
    if (next === current.state || !next.dueAt) {
      return { success: false as const, error: "Paid case could not be accepted." };
    }
    await saveProofSprintCaseState({
      packageId: current.packageId,
      state: next,
      packageStatus: "active",
    });
    revalidateProofSprint();
    return { success: true as const, dueAt: next.dueAt, acceptedBy: operator.id };
  } catch (err) {
    return { success: false as const, error: redactProductionError(err, "Could not accept paid case.") };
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
