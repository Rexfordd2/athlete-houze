"use server";

import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getOwnershipStore } from "@/lib/auth";
import {
  requireAthleteOwnerOrGuardian,
  requireAthleteWriteAccess,
  requireAuthenticatedOperator,
} from "@/lib/auth/athlete-authorization";
import { operatorClientError } from "@/lib/launch-fulfillment/operator-client-error";
import {
  checkProofSprintEligibility,
  loadCaseEvidence,
} from "@/lib/launch-fulfillment/case-records";
import { UNDER_13_REFUSAL } from "@/lib/launch-fulfillment/eligibility";
import { evidenceRefusal, savedRecordRefusal } from "@/lib/launch-fulfillment/evidence";
import { isPilotAgeBand } from "@/lib/founding-athlete/age-band";
import {
  acceptCommercialCase,
  acceptComplimentaryCase,
  acknowledgeDelivery,
  appendLedgerEntry,
  appointmentRefusal,
  approveDeliverable,
  casePaymentSummary,
  confirmEligibility,
  deliverableBlocker,
  deliveryBlocker,
  isCommercialCase,
  markDelivered,
  recordAgeCheck,
  recordReviewCompleted,
  recordReviewScheduled,
  requestReviewScheduling,
  reserveAppointment,
  setTaskCompletion,
  DELIVERABLE_KEYS,
  type AccessPath,
  type DeliverableKey,
  type ProofSprintCaseState,
} from "@/lib/launch-fulfillment/lifecycle";
import {
  buildPaymentEntry,
  buildVoidEntry,
  normalizeReference,
  parseDollarsToCents,
  paymentRefusal,
  refundRefusal,
  voidRefusal,
} from "@/lib/launch-fulfillment/payments";
import {
  getProofSprintCaseForAthlete,
  listProofSprintCases,
  openProofSprintCase,
  ProofSprintCaseConflictError,
  ProofSprintReceiptReferenceError,
  saveProofSprintCaseState,
  searchAthletesForOperator,
  type OperatorAthleteMatch,
  type StoredProofSprintCase,
} from "@/lib/launch-fulfillment/store";

type ActionResult = { success: true } | { success: false; error: string };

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

async function requireOperator() {
  return requireAuthenticatedOperator(getOwnershipStore(), await operatorTokens());
}

function failure(err: unknown, fallback: string): { success: false; error: string } {
  if (err instanceof ProofSprintCaseConflictError || err instanceof ProofSprintReceiptReferenceError) {
    return { success: false, error: err.message };
  }
  return { success: false, error: operatorClientError(err, fallback) };
}

/** Normalized references on payment and refund entries this write adds. */
function addedReferences(before: ProofSprintCaseState, after: ProofSprintCaseState): string[] {
  const existing = new Set(before.payments.map((entry) => entry.id));
  return after.payments
    .filter((entry) => !existing.has(entry.id) && entry.kind !== "void" && entry.reference)
    .map((entry) => normalizeReference(entry.reference as string));
}

/** Loads one case and writes the next state with a stale-write check. */
async function updateCase(
  athleteId: string,
  next: (current: StoredProofSprintCase) => ProofSprintCaseState | string,
  expectedUpdatedAt?: string,
): Promise<ActionResult> {
  const current = await getProofSprintCaseForAthlete(athleteId);
  if (!current || current.state.athleteId !== athleteId) {
    return { success: false, error: "Proof Sprint case not found." };
  }
  const result = next(current);
  if (typeof result === "string") return { success: false, error: result };
  if (result === current.state) {
    return { success: false, error: "Nothing changed. Check the case status and try again." };
  }
  await saveProofSprintCaseState({
    packageId: current.packageId,
    state: result,
    expectedUpdatedAt: expectedUpdatedAt ?? current.updatedAt,
    claimReferences: addedReferences(current.state, result),
  });
  revalidateProofSprint();
  return { success: true };
}

async function usedReferences(): Promise<Set<string>> {
  const cases = await listProofSprintCases();
  const used = new Set<string>();
  for (const entry of cases) {
    for (const item of casePaymentSummary(entry.state).activeEntries) {
      if (item.reference) used.add(normalizeReference(item.reference));
    }
  }
  return used;
}

export async function searchProofSprintAthletesAction(query: string): Promise<
  | { success: true; athletes: Array<OperatorAthleteMatch & { hasCase: boolean }> }
  | { success: false; error: string }
> {
  try {
    await requireOperator();
    const trimmed = query.trim();
    if (trimmed.length < 2 || trimmed.length > 60) {
      return { success: false, error: "Type at least two letters of the athlete's name." };
    }
    const [athletes, cases] = await Promise.all([
      searchAthletesForOperator(trimmed),
      listProofSprintCases(),
    ]);
    const withCase = new Set(cases.map((c) => c.state.athleteId));
    return {
      success: true,
      athletes: athletes.map((a) => ({ ...a, hasCase: withCase.has(a.athleteId) })),
    };
  } catch (err) {
    return failure(err, "Could not search athletes.");
  }
}

export async function openProofSprintCaseAction(input: {
  athleteId: string;
  accessPath: AccessPath;
  accessNote: string;
}): Promise<ActionResult> {
  try {
    const operator = await requireOperator();
    if (input.accessPath !== "commercial_reservation" && input.accessPath !== "complimentary_team") {
      return { success: false, error: "Choose reserved service or complimentary team case." };
    }
    const note = input.accessNote.trim();
    if (note.length < 5 || note.length > 200) {
      return {
        success: false,
        error:
          input.accessPath === "complimentary_team"
            ? "Name the approved first-team cohort this complimentary case belongs to."
            : "Add a short note on how this reservation was requested.",
      };
    }
    if (/(?:\d[ -]?){9,}/.test(note)) {
      return { success: false, error: "Do not store card, bank, or phone numbers in the case note." };
    }
    const athlete = await getOwnershipStore().findAthleteById(input.athleteId);
    if (!athlete) return { success: false, error: "Athlete not found." };
    const result = await openProofSprintCase({
      athleteId: input.athleteId,
      accessPath: input.accessPath,
      openedBy: operator.id,
      accessNote: note,
    });
    if (!result) return { success: false, error: "Could not open this case." };
    if (!result.created) {
      return {
        success: false,
        error:
          result.stored.state.accessPath === input.accessPath
            ? "This athlete already has a Proof Sprint case."
            : "This athlete already has a case on the other access path. A complimentary case is never converted to a paid one.",
      };
    }
    revalidateProofSprint();
    return { success: true };
  } catch (err) {
    return failure(err, "Could not open this case.");
  }
}

export async function confirmProofSprintEligibilityAction(input: {
  athleteId: string;
  inPersonCheck: boolean;
  ageBand?: unknown;
}): Promise<ActionResult> {
  try {
    const operator = await requireOperator();
    if (!isPilotAgeBand(input.ageBand)) {
      return { success: false, error: "Choose the age band you checked in person." };
    }
    if (input.ageBand === "under_13") {
      return { success: false, error: UNDER_13_REFUSAL };
    }
    if (!input.inPersonCheck) {
      return {
        success: false,
        error: "Confirm you checked age and, for a minor, the parent or guardian in person.",
      };
    }
    const eligibility = await checkProofSprintEligibility(input.athleteId, new Date(), input.ageBand);
    if (!eligibility.eligible) {
      return { success: false, error: eligibility.reasons.join(" ") };
    }
    return await updateCase(input.athleteId, (current) => {
      if (current.state.eligibility) {
        const next = recordAgeCheck(current.state, {
          evidence: eligibility.evidence,
          checkedBy: operator.id,
        });
        return next === current.state ? "Eligibility and age are already confirmed on this case." : next;
      }
      const next = confirmEligibility(current.state, {
        evidence: eligibility.evidence,
        confirmedBy: operator.id,
      });
      if (next === current.state) return "Eligibility is already confirmed on this case.";
      return { ...next, recruitingSessionId: next.recruitingSessionId ?? eligibility.sessionId };
    });
  } catch (err) {
    return failure(err, "Could not confirm eligibility.");
  }
}

export async function reserveProofSprintAppointmentAction(input: {
  athleteId: string;
  scheduledFor: string;
  locationLabel: string;
  notes?: string;
}): Promise<ActionResult> {
  try {
    const operator = await requireOperator();
    const refusal = appointmentRefusal(input);
    if (refusal) return { success: false, error: refusal };
    return await updateCase(input.athleteId, (current) =>
      reserveAppointment(current.state, { ...input, recordedBy: operator.id }),
    );
  } catch (err) {
    return failure(err, "Could not reserve the appointment.");
  }
}

export async function recordProofSprintOfflinePaymentAction(input: {
  athleteId: string;
  amount: string;
  collectedOn: string;
  method: string;
  reference: string;
  note?: string;
  expectedUpdatedAt: string;
}): Promise<ActionResult> {
  try {
    const operator = await requireOperator();
    const amountCents = parseDollarsToCents(input.amount);
    if (amountCents === null) {
      return { success: false, error: "Enter the amount collected, for example 149 or 75.00." };
    }
    const used = await usedReferences();
    return await updateCase(
      input.athleteId,
      (current) => {
        if (isCommercialCase(current.state) && !current.state.eligibility) {
          return "Confirm eligibility and required guardian consent before recording payment.";
        }
        const draft = {
          amountCents,
          collectedOn: input.collectedOn,
          method: input.method,
          reference: input.reference,
          note: input.note ?? null,
        };
        const refusal = paymentRefusal({
          draft,
          summary: casePaymentSummary(current.state),
          priceCents: current.state.priceCents,
          complimentary: !isCommercialCase(current.state),
          usedReferences: used,
        });
        if (refusal) return refusal;
        return appendLedgerEntry(
          current.state,
          buildPaymentEntry({ id: randomUUID(), kind: "payment", draft, recordedBy: operator.id }),
        );
      },
      input.expectedUpdatedAt,
    );
  } catch (err) {
    return failure(err, "Could not record the payment.");
  }
}

export async function recordProofSprintRefundAction(input: {
  athleteId: string;
  amount: string;
  refundedOn: string;
  method: string;
  reference: string;
  reason: string;
  expectedUpdatedAt: string;
}): Promise<ActionResult> {
  try {
    const operator = await requireOperator();
    const amountCents = parseDollarsToCents(input.amount);
    if (amountCents === null) {
      return { success: false, error: "Enter the refunded amount, for example 149 or 75.00." };
    }
    const used = await usedReferences();
    return await updateCase(
      input.athleteId,
      (current) => {
        const draft = {
          amountCents,
          collectedOn: input.refundedOn,
          method: input.method,
          reference: input.reference,
          note: input.reason,
        };
        const refusal = refundRefusal({
          draft,
          summary: casePaymentSummary(current.state),
          complimentary: !isCommercialCase(current.state),
          usedReferences: used,
        });
        if (refusal) return refusal;
        return appendLedgerEntry(
          current.state,
          buildPaymentEntry({ id: randomUUID(), kind: "refund", draft, recordedBy: operator.id }),
        );
      },
      input.expectedUpdatedAt,
    );
  } catch (err) {
    return failure(err, "Could not record the refund.");
  }
}

export async function voidProofSprintLedgerEntryAction(input: {
  athleteId: string;
  entryId: string;
  reason: string;
  expectedUpdatedAt: string;
}): Promise<ActionResult> {
  try {
    const operator = await requireOperator();
    return await updateCase(
      input.athleteId,
      (current) => {
        const refusal = voidRefusal({
          ledger: current.state.payments,
          summary: casePaymentSummary(current.state),
          entryId: input.entryId,
          reason: input.reason,
        });
        if (refusal) return refusal;
        return appendLedgerEntry(
          current.state,
          buildVoidEntry({
            id: randomUUID(),
            entryId: input.entryId,
            reason: input.reason,
            recordedBy: operator.id,
          }),
        );
      },
      input.expectedUpdatedAt,
    );
  } catch (err) {
    return failure(err, "Could not record the correction.");
  }
}

export async function acceptComplimentaryProofSprintCaseAction(packageAthleteId: string) {
  try {
    const operator = await requireOperator();
    const result = await updateCase(packageAthleteId, (current) => {
      if (isCommercialCase(current.state)) {
        return "This is a reserved paid case. Use Accept into capacity.";
      }
      const next = acceptComplimentaryCase(current.state, {
        acceptedAt: new Date(),
        acceptedBy: operator.id,
      });
      return next === current.state
        ? "Confirm eligibility and the in-person age check before accepting this case."
        : next;
    });
    return result.success ? { success: true as const, acceptedBy: operator.id } : result;
  } catch (err) {
    return failure(err, "Could not accept this case.");
  }
}

export async function acceptCommercialProofSprintCaseAction(athleteId: string): Promise<ActionResult> {
  try {
    const operator = await requireOperator();
    return await updateCase(athleteId, (current) => {
      if (!isCommercialCase(current.state)) return "This is a complimentary case.";
      const next = acceptCommercialCase(current.state, { acceptedBy: operator.id });
      return next === current.state
        ? "Confirm eligibility and the in-person age check before accepting this case into capacity."
        : next;
    });
  } catch (err) {
    return failure(err, "Could not accept this case.");
  }
}

export async function approveProofSprintDeliverableAction(input: {
  athleteId: string;
  deliverable: DeliverableKey;
  sourceLabel: string;
  observedAt: string;
  statement: string;
  boundariesAcknowledged: boolean;
}): Promise<ActionResult> {
  try {
    const operator = await requireOperator();
    if (!(DELIVERABLE_KEYS as readonly string[]).includes(input.deliverable)) {
      return { success: false, error: "Choose a deliverable." };
    }
    const current = await getProofSprintCaseForAthlete(input.athleteId);
    if (!current || current.state.athleteId !== input.athleteId) {
      return { success: false, error: "Proof Sprint case not found." };
    }
    const blocker = deliverableBlocker(current.state, input.deliverable);
    if (blocker) return { success: false, error: blocker };
    const draft = {
      sourceLabel: input.sourceLabel,
      observedAt: input.observedAt,
      statement: input.statement,
      boundariesAcknowledged: input.boundariesAcknowledged,
      recordedBy: operator.id,
    };
    const refusal = evidenceRefusal(input.deliverable, draft);
    if (refusal) return { success: false, error: refusal };
    const facts = await loadCaseEvidence({
      athleteId: input.athleteId,
      recruitingSessionId: current.state.recruitingSessionId,
    });
    const missingRecord = savedRecordRefusal(input.sourceLabel, facts);
    if (missingRecord) return { success: false, error: missingRecord };
    return await updateCase(input.athleteId, (latest) =>
      approveDeliverable(latest.state, input.deliverable, {
        approvedBy: operator.id,
        evidence: draft,
      }),
    current.updatedAt);
  } catch (err) {
    return failure(err, "Could not approve this deliverable.");
  }
}

export async function markProofSprintDeliveredAction(athleteId: string): Promise<ActionResult> {
  try {
    const operator = await requireOperator();
    return await updateCase(athleteId, (current) => {
      const blocker = deliveryBlocker(current.state);
      if (blocker) return blocker;
      return markDelivered(current.state, new Date(), operator.id);
    });
  } catch (err) {
    return failure(err, "Could not mark delivery complete.");
  }
}

export async function recordProofSprintReviewScheduledAction(input: {
  athleteId: string;
  notes: string;
  reviewAt?: string;
}): Promise<ActionResult> {
  try {
    await requireOperator();
    return await updateCase(input.athleteId, (current) => {
      const next = recordReviewScheduled(current.state, {
        notes: input.notes,
        reviewAt: input.reviewAt || null,
      });
      return next.reviewScheduling.status === "scheduled" && next !== current.state
        ? next
        : "Add a scheduling note before recording status.";
    });
  } catch (err) {
    return failure(err, "Could not record review scheduling.");
  }
}

export async function recordProofSprintReviewCompletedAction(input: {
  athleteId: string;
  notes: string;
}): Promise<ActionResult> {
  try {
    const operator = await requireOperator();
    return await updateCase(input.athleteId, (current) => {
      const next = recordReviewCompleted(current.state, {
        completedBy: operator.id,
        notes: input.notes,
      });
      return next === current.state
        ? "Schedule the review first, then describe what was covered (at least 10 characters)."
        : next;
    });
  } catch (err) {
    return failure(err, "Could not record the completed review.");
  }
}

export async function acknowledgeProofSprintDeliveryAction(athleteId: string): Promise<ActionResult> {
  try {
    const store = getOwnershipStore();
    const access = await requireAthleteOwnerOrGuardian(store, athleteId, "athlete_and_guardian");
    const current = await getProofSprintCaseForAthlete(athleteId);
    if (!current || current.state.athleteId !== athleteId) {
      return { success: false, error: "Proof Sprint case not found." };
    }
    const next = acknowledgeDelivery(current.state, { acknowledgedBy: access.user.id });
    if (!next.deliveryAcknowledgement.acknowledgedAt) {
      return {
        success: false,
        error: "Delivery can be acknowledged only after the package is delivered.",
      };
    }
    await saveProofSprintCaseState({
      packageId: current.packageId,
      state: next,
      expectedUpdatedAt: current.updatedAt,
    });
    revalidateProofSprint();
    return { success: true };
  } catch (err) {
    return failure(err, "Could not record delivery acknowledgement.");
  }
}

export async function requestProofSprintReviewAction(athleteId: string): Promise<ActionResult> {
  try {
    const store = getOwnershipStore();
    await requireAthleteWriteAccess(store, athleteId, "recruiting_board");
    const current = await getProofSprintCaseForAthlete(athleteId);
    if (!current) {
      return { success: false, error: "Proof Sprint case not found." };
    }
    const next = requestReviewScheduling(current.state);
    if (next === current.state) return { success: true };
    await saveProofSprintCaseState({
      packageId: current.packageId,
      state: next,
      expectedUpdatedAt: current.updatedAt,
    });
    revalidateProofSprint();
    return { success: true };
  } catch (err) {
    return failure(err, "Could not request the review.");
  }
}

export async function setProofSprintTaskCompletionAction(input: {
  athleteId: string;
  taskId: string;
  completed: boolean;
}): Promise<ActionResult> {
  try {
    const store = getOwnershipStore();
    await requireAthleteWriteAccess(store, input.athleteId, "recruiting_board");
    const current = await getProofSprintCaseForAthlete(input.athleteId);
    if (!current) {
      return { success: false, error: "Proof Sprint case not found." };
    }
    const next = setTaskCompletion(current.state, input.taskId, input.completed);
    await saveProofSprintCaseState({ packageId: current.packageId, state: next });
    revalidateProofSprint();
    return { success: true };
  } catch (err) {
    return failure(err, "Could not update the checklist.");
  }
}
