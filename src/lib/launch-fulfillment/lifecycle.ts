import { COMPLIMENTARY_TEAM_ACCESS, PROOF_SPRINT } from "@/lib/launch/offer";
import {
  buildDeliverableEvidence,
  type DeliverableEvidence,
  type EvidenceDraft,
} from "./evidence";
import {
  normalizeLedger,
  summarizeLedger,
  type CasePaymentStatus,
  type LedgerSummary,
  type OfflineLedgerEntry,
} from "./payments";

export const LAUNCH_LIFECYCLES = [
  "intake_incomplete",
  "awaiting_acceptance",
  "awaiting_payment",
  "in_review",
  "ready",
  "delivered",
  "refunded",
] as const;

export type LaunchLifecycle = (typeof LAUNCH_LIFECYCLES)[number];

/** Family-facing service status. Derived from the clock lifecycle and approvals. */
export const SERVICE_STATUSES = [
  "intake",
  "review",
  "preparation",
  "ready",
  "delivered",
] as const;

export type ServiceStatus = (typeof SERVICE_STATUSES)[number];

export const SERVICE_STATUS_LABEL: Record<ServiceStatus, string> = {
  intake: "Intake",
  review: "Review",
  preparation: "Preparation",
  ready: "Ready",
  delivered: "Delivered",
};

export const DELIVERABLE_KEYS = [
  "athleteGraph",
  "fitmap",
  "plan",
  "checklist",
  "parentSummary",
  "review",
] as const;

export type DeliverableKey = (typeof DELIVERABLE_KEYS)[number];

export const REVIEW_SCHEDULING_STATUSES = [
  "not_requested",
  "requested",
  "scheduled",
  "completed",
] as const;

export type ReviewSchedulingStatus = (typeof REVIEW_SCHEDULING_STATUSES)[number];

export type AccessPath = "complimentary_team" | "commercial_reservation";

export interface DeliverableApproval {
  approvedAt: string | null;
  approvedBy: string | null;
  evidence: DeliverableEvidence | null;
}

export interface DeliveryAcknowledgement {
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
}

export interface ReviewSchedulingState {
  status: ReviewSchedulingStatus;
  requestedAt: string | null;
  /** When the operator recorded the scheduled status. */
  scheduledAt: string | null;
  /** The agreed review time, when the operator entered one. */
  reviewAt: string | null;
  notes: string | null;
  completedAt: string | null;
  completedBy: string | null;
  completionNotes: string | null;
}

export type EligibilityBasis = "adult_athlete" | "guardian_for_youth";

/** Server-verified intake and consent facts. Timestamps come from saved records. */
/** Age band the operator checked in person. Under 13 is never stored on a case. */
export type CheckedAgeBand = "ages_13_17" | "ages_18_plus";

export interface EligibilityEvidence {
  basis: EligibilityBasis;
  intakeCompletedAt: string;
  consentCompletedAt: string;
  intakeSummary: string;
  consentSummary: string;
  /** Absent on cases confirmed before the in-person age check was recorded. */
  ageBand?: CheckedAgeBand;
}

export interface EligibilityRecord extends EligibilityEvidence {
  confirmedAt: string;
  confirmedBy: string;
  inPersonCheck: true;
  ageCheckedAt?: string;
  ageCheckedBy?: string;
}

export interface ServiceAppointment {
  scheduledFor: string;
  locationLabel: string;
  notes: string | null;
  recordedAt: string;
  recordedBy: string;
}

export interface ProofSprintCaseState {
  athleteId: string;
  recruitingSessionId: string | null;
  accessPath: AccessPath;
  paymentRequired: boolean;
  /** Offer price captured when a commercial case is opened. 0 when complimentary. */
  priceCents: number;
  openedAt: string | null;
  openedBy: string | null;
  accessNote: string | null;
  eligibility: EligibilityRecord | null;
  appointment: ServiceAppointment | null;
  appointmentHistory: ServiceAppointment[];
  payments: OfflineLedgerEntry[];
  intakeCompletedAt: string | null;
  consentCompletedAt: string | null;
  operatorAcceptedAt: string | null;
  operatorAcceptedBy: string | null;
  clockStartedAt: string | null;
  dueAt: string | null;
  deliveredAt: string | null;
  deliveredBy: string | null;
  approvals: Record<DeliverableKey, DeliverableApproval>;
  reviewScheduling: ReviewSchedulingState;
  taskCompletion: Record<string, boolean>;
  deliveryAcknowledgement: DeliveryAcknowledgement;
}

export function emptyApprovals(): Record<DeliverableKey, DeliverableApproval> {
  return {
    athleteGraph: { approvedAt: null, approvedBy: null, evidence: null },
    fitmap: { approvedAt: null, approvedBy: null, evidence: null },
    plan: { approvedAt: null, approvedBy: null, evidence: null },
    checklist: { approvedAt: null, approvedBy: null, evidence: null },
    parentSummary: { approvedAt: null, approvedBy: null, evidence: null },
    review: { approvedAt: null, approvedBy: null, evidence: null },
  };
}

export function emptyReviewScheduling(): ReviewSchedulingState {
  return {
    status: "not_requested",
    requestedAt: null,
    scheduledAt: null,
    reviewAt: null,
    notes: null,
    completedAt: null,
    completedBy: null,
    completionNotes: null,
  };
}

export function createInitialCaseState(input: {
  athleteId: string;
  recruitingSessionId?: string | null;
  intakeCompletedAt?: string | null;
  consentCompletedAt?: string | null;
  accessPath?: AccessPath;
  priceCents?: number;
  openedAt?: string | null;
  openedBy?: string | null;
  accessNote?: string | null;
}): ProofSprintCaseState {
  const accessPath = input.accessPath ?? "complimentary_team";
  const commercial = accessPath === "commercial_reservation";
  return {
    athleteId: input.athleteId,
    recruitingSessionId: input.recruitingSessionId ?? null,
    accessPath,
    paymentRequired: commercial,
    priceCents: commercial ? (input.priceCents ?? PROOF_SPRINT.priceCents) : 0,
    openedAt: input.openedAt ?? null,
    openedBy: input.openedBy ?? null,
    accessNote: input.accessNote ?? null,
    eligibility: null,
    appointment: null,
    appointmentHistory: [],
    payments: [],
    intakeCompletedAt: input.intakeCompletedAt ?? null,
    consentCompletedAt: input.consentCompletedAt ?? null,
    operatorAcceptedAt: null,
    operatorAcceptedBy: null,
    clockStartedAt: null,
    dueAt: null,
    deliveredAt: null,
    deliveredBy: null,
    approvals: emptyApprovals(),
    reviewScheduling: emptyReviewScheduling(),
    taskCompletion: {},
    deliveryAcknowledgement: { acknowledgedAt: null, acknowledgedBy: null },
  };
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

function normalizeAppointment(value: unknown): ServiceAppointment | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<ServiceAppointment>;
  if (typeof raw.scheduledFor !== "string" || typeof raw.recordedAt !== "string") return null;
  return {
    scheduledFor: raw.scheduledFor,
    locationLabel: typeof raw.locationLabel === "string" ? raw.locationLabel : "",
    notes: stringOrNull(raw.notes),
    recordedAt: raw.recordedAt,
    recordedBy: typeof raw.recordedBy === "string" ? raw.recordedBy : "",
  };
}

function normalizeEligibility(value: unknown): EligibilityRecord | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<EligibilityRecord>;
  if (
    (raw.basis !== "adult_athlete" && raw.basis !== "guardian_for_youth") ||
    typeof raw.confirmedAt !== "string" ||
    typeof raw.intakeCompletedAt !== "string" ||
    typeof raw.consentCompletedAt !== "string"
  ) {
    return null;
  }
  const ageChecked =
    (raw.ageBand === "ages_13_17" || raw.ageBand === "ages_18_plus") &&
    typeof raw.ageCheckedAt === "string";
  return {
    basis: raw.basis,
    intakeCompletedAt: raw.intakeCompletedAt,
    consentCompletedAt: raw.consentCompletedAt,
    intakeSummary: typeof raw.intakeSummary === "string" ? raw.intakeSummary : "",
    consentSummary: typeof raw.consentSummary === "string" ? raw.consentSummary : "",
    confirmedAt: raw.confirmedAt,
    confirmedBy: typeof raw.confirmedBy === "string" ? raw.confirmedBy : "",
    inPersonCheck: true,
    ...(ageChecked
      ? {
          ageBand: raw.ageBand,
          ageCheckedAt: raw.ageCheckedAt,
          ageCheckedBy: typeof raw.ageCheckedBy === "string" ? raw.ageCheckedBy : "",
        }
      : {}),
  };
}

export function hasCheckedAge(state: Pick<ProofSprintCaseState, "eligibility">): boolean {
  return Boolean(state.eligibility?.ageBand && state.eligibility.ageCheckedAt);
}

export function normalizeCaseState(
  raw: Partial<ProofSprintCaseState> | null | undefined,
  athleteId: string,
): ProofSprintCaseState {
  const source = raw ?? {};
  const accessPath: AccessPath =
    source.accessPath === "commercial_reservation" ? "commercial_reservation" : "complimentary_team";
  const commercial = accessPath === "commercial_reservation";
  const base = createInitialCaseState({ athleteId, accessPath });
  const approvals = emptyApprovals();
  for (const key of DELIVERABLE_KEYS) {
    const stored = source.approvals?.[key];
    approvals[key] = {
      approvedAt: typeof stored?.approvedAt === "string" ? stored.approvedAt : null,
      approvedBy: typeof stored?.approvedBy === "string" ? stored.approvedBy : null,
      evidence: stored?.evidence ?? null,
    };
  }
  const price = Number(source.priceCents);
  return {
    ...base,
    ...source,
    athleteId,
    accessPath,
    paymentRequired: commercial,
    // A stored price is that case's contract. Reloading must not
    // replace it with the current public price.
    priceCents: commercial
      ? Number.isInteger(price) && price > 0
        ? price
        : PROOF_SPRINT.priceCents
      : 0,
    openedAt: stringOrNull(source.openedAt),
    openedBy: stringOrNull(source.openedBy),
    accessNote: stringOrNull(source.accessNote),
    eligibility: normalizeEligibility(source.eligibility),
    appointment: normalizeAppointment(source.appointment),
    appointmentHistory: Array.isArray(source.appointmentHistory)
      ? source.appointmentHistory
          .map(normalizeAppointment)
          .filter((entry): entry is ServiceAppointment => entry !== null)
      : [],
    payments: normalizeLedger(source.payments),
    operatorAcceptedBy: stringOrNull(source.operatorAcceptedBy),
    deliveredBy: stringOrNull(source.deliveredBy),
    approvals,
    reviewScheduling: { ...base.reviewScheduling, ...(source.reviewScheduling ?? {}) },
    taskCompletion: { ...base.taskCompletion, ...(source.taskCompletion ?? {}) },
    deliveryAcknowledgement: {
      acknowledgedAt:
        typeof source.deliveryAcknowledgement?.acknowledgedAt === "string"
          ? source.deliveryAcknowledgement.acknowledgedAt
          : null,
      acknowledgedBy:
        typeof source.deliveryAcknowledgement?.acknowledgedBy === "string"
          ? source.deliveryAcknowledgement.acknowledgedBy
          : null,
    },
  };
}

export function isIntakeAndConsentComplete(state: ProofSprintCaseState): boolean {
  return Boolean(state.intakeCompletedAt && state.consentCompletedAt);
}

export function isCommercialCase(state: Pick<ProofSprintCaseState, "accessPath">): boolean {
  return state.accessPath === "commercial_reservation";
}

export function casePaymentSummary(
  state: Pick<ProofSprintCaseState, "accessPath" | "payments" | "priceCents">,
): LedgerSummary {
  return summarizeLedger({
    ledger: state.payments ?? [],
    priceCents: state.priceCents ?? 0,
    complimentary: !isCommercialCase(state),
  });
}

export function derivePaymentStatus(
  state: Pick<ProofSprintCaseState, "accessPath" | "payments" | "priceCents">,
): CasePaymentStatus {
  return casePaymentSummary(state).status;
}

function latestIso(values: readonly string[]): string | null {
  let latest: number | null = null;
  for (const value of values) {
    const time = new Date(value).getTime();
    if (!Number.isFinite(time)) return null;
    latest = latest === null ? time : Math.max(latest, time);
  }
  return latest === null ? null : new Date(latest).toISOString();
}

/**
 * The 72-hour clock starts when the last required condition became true.
 * Complimentary: intake, consent, operator acceptance.
 * Commercial: the same, plus a recorded offline payment that covers the price.
 */
export function computeClock(input: {
  state: Pick<
    ProofSprintCaseState,
    | "accessPath"
    | "payments"
    | "priceCents"
    | "intakeCompletedAt"
    | "consentCompletedAt"
    | "operatorAcceptedAt"
  >;
  deliveryHours?: number;
}): { clockStartedAt: string | null; dueAt: string | null } {
  const hours = input.deliveryHours ?? PROOF_SPRINT.deliveryHours;
  const { state } = input;
  if (!state.intakeCompletedAt || !state.consentCompletedAt || !state.operatorAcceptedAt) {
    return { clockStartedAt: null, dueAt: null };
  }
  const conditions = [state.intakeCompletedAt, state.consentCompletedAt, state.operatorAcceptedAt];
  if (isCommercialCase(state)) {
    const summary = casePaymentSummary(state);
    if (summary.status !== "paid_offline" || !summary.fullyPaidAt) {
      return { clockStartedAt: null, dueAt: null };
    }
    conditions.push(summary.fullyPaidAt);
  }
  const started = latestIso(conditions);
  if (!started) return { clockStartedAt: null, dueAt: null };
  const due = new Date(new Date(started).getTime() + hours * 60 * 60 * 1000);
  return { clockStartedAt: started, dueAt: due.toISOString() };
}

/** Starts the clock once. A started clock is never moved by later edits. */
export function refreshClock(state: ProofSprintCaseState): ProofSprintCaseState {
  if (state.clockStartedAt) return state;
  const clock = computeClock({ state });
  if (!clock.clockStartedAt) return state;
  return { ...state, clockStartedAt: clock.clockStartedAt, dueAt: clock.dueAt };
}

export function requiredDeliverablesApproved(state: ProofSprintCaseState): boolean {
  return DELIVERABLE_KEYS.every((key) => Boolean(state.approvals[key].approvedAt));
}

export function deriveLifecycle(state: ProofSprintCaseState): LaunchLifecycle {
  if (state.deliveredAt) return "delivered";
  if (isCommercialCase(state) && derivePaymentStatus(state) === "refunded") return "refunded";
  if (!isIntakeAndConsentComplete(state)) return "intake_incomplete";
  if (!state.operatorAcceptedAt) return "awaiting_acceptance";
  if (!state.clockStartedAt) {
    return isCommercialCase(state) ? "awaiting_payment" : "awaiting_acceptance";
  }
  if (requiredDeliverablesApproved(state)) return "ready";
  return "in_review";
}

export function deriveServiceStatus(state: ProofSprintCaseState): ServiceStatus {
  const lifecycle = deriveLifecycle(state);
  if (lifecycle === "delivered") return "delivered";
  if (lifecycle === "ready") return "ready";
  if (lifecycle === "in_review") {
    const started = DELIVERABLE_KEYS.some((key) => Boolean(state.approvals[key].approvedAt));
    return started ? "preparation" : "review";
  }
  return "intake";
}

const OFFLINE_PAYMENT_COPY =
  "Payment is collected in person. Athlete Houze records it after the founder confirms collection. Nothing is charged online.";

export function clockTriggerCopy(state: Pick<ProofSprintCaseState, "accessPath">): string {
  return isCommercialCase(state)
    ? "The 72-hour clock starts when intake and consent are complete, the in-person payment is recorded, and an operator accepts the case into available capacity — whichever happens last."
    : COMPLIMENTARY_TEAM_ACCESS.clockTrigger;
}

export function accessPathLabel(state: Pick<ProofSprintCaseState, "accessPath">): string {
  return isCommercialCase(state) ? "Reserved service · paid in person" : "Complimentary team case";
}

export function serviceNextAction(state: ProofSprintCaseState): {
  title: string;
  reason: string;
  href: string;
} {
  const lifecycle = deriveLifecycle(state);
  if (lifecycle === "refunded") {
    return {
      title: "This reservation was refunded",
      reason: "The refund is recorded. Your saved athlete records stay in your account.",
      href: "/dashboard",
    };
  }
  if (lifecycle === "awaiting_payment") {
    return {
      title: "Your service slot is held",
      reason: `${OFFLINE_PAYMENT_COPY} The delivery clock starts once payment is recorded.`,
      href: "/dashboard/proof-sprint",
    };
  }
  const status = deriveServiceStatus(state);
  switch (status) {
    case "intake":
      if (!isIntakeAndConsentComplete(state)) {
        return {
          title: "Finish intake and required consent",
          reason:
            "The sprint stays in intake until football details and the approved guardian or adult acknowledgements are saved and an operator confirms them.",
          href: "/opportunity-scan",
        };
      }
      return {
        title: "Intake is complete",
        reason: clockTriggerCopy(state),
        href: "/dashboard/proof-sprint",
      };
    case "review":
      return {
        title: "Your intake is in review",
        reason:
          "An operator is checking saved evidence. Drafts stay drafts, and nothing is sent to coaches.",
        href: "/dashboard/proof-sprint",
      };
    case "preparation":
      return {
        title: "Your package is being prepared",
        reason:
          "Checked pieces are being assembled into the six deliverables. Outreach stays a draft.",
        href: "/dashboard/proof-sprint",
      };
    case "ready":
      return {
        title: "Your package is ready",
        reason: "All six deliverables are checked, including the 20-minute review. The operator records delivery next.",
        href: "/dashboard/proof-sprint",
      };
    case "delivered":
      if (!state.deliveryAcknowledgement.acknowledgedAt) {
        return {
          title: "Confirm you received the package",
          reason:
            "Delivery is recorded. An athlete or guardian can acknowledge receipt. This does not send outreach.",
          href: "/dashboard/proof-sprint",
        };
      }
      return {
        title: "Use the delivered proof package",
        reason: "Receipt is acknowledged. Continue the checklist. No coach is contacted automatically.",
        href: "/dashboard/proof-sprint",
      };
  }
}

export interface DeliveryTurnaround {
  /** Operator acceptance into capacity, as recorded. */
  acceptedAt: string | null;
  clockStartedAt: string | null;
  deliveredAt: string | null;
  acknowledgedAt: string | null;
  /** Clock start to recorded delivery. Null until both are recorded. */
  clockToDeliveryMinutes: number | null;
  /** Recorded delivery to family acknowledgement. Null until both are recorded. */
  deliveryToAcknowledgementMinutes: number | null;
  /** Null until delivered. Compares recorded delivery with the stored due time. */
  deliveredOnTime: boolean | null;
}

function minutesBetween(start: string | null, end: string | null): number | null {
  if (!start || !end) return null;
  const startMs = new Date(start).getTime();
  const endMs = new Date(end).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return null;
  return Math.round((endMs - startMs) / 60_000);
}

/**
 * Actual elapsed turnaround from the recorded timestamps only. Nothing is
 * estimated: a missing or out-of-order timestamp yields null, never a guess.
 */
export function deliveryTurnaround(state: ProofSprintCaseState): DeliveryTurnaround {
  const acknowledgedAt = state.deliveryAcknowledgement.acknowledgedAt;
  return {
    acceptedAt: state.operatorAcceptedAt,
    clockStartedAt: state.clockStartedAt,
    deliveredAt: state.deliveredAt,
    acknowledgedAt,
    clockToDeliveryMinutes: minutesBetween(state.clockStartedAt, state.deliveredAt),
    deliveryToAcknowledgementMinutes: minutesBetween(state.deliveredAt, acknowledgedAt),
    deliveredOnTime:
      state.deliveredAt && state.dueAt
        ? new Date(state.deliveredAt).getTime() <= new Date(state.dueAt).getTime()
        : null,
  };
}

export function isManuallyChecked(approval: DeliverableApproval): boolean {
  return Boolean(approval.approvedAt);
}

/** Records server-verified intake and consent. Never overwrites an earlier verified time. */
export function confirmEligibility(
  state: ProofSprintCaseState,
  input: { evidence: EligibilityEvidence; confirmedBy: string; confirmedAt?: Date },
): ProofSprintCaseState {
  if (state.deliveredAt || state.eligibility) return state;
  const confirmedBy = input.confirmedBy.trim();
  if (!confirmedBy) return state;
  const { evidence } = input;
  if (
    !Number.isFinite(new Date(evidence.intakeCompletedAt).getTime()) ||
    !Number.isFinite(new Date(evidence.consentCompletedAt).getTime())
  ) {
    return state;
  }
  const confirmedAt = (input.confirmedAt ?? new Date()).toISOString();
  const next: ProofSprintCaseState = {
    ...state,
    eligibility: {
      ...evidence,
      confirmedAt,
      confirmedBy,
      inPersonCheck: true,
      ...(evidence.ageBand ? { ageCheckedAt: confirmedAt, ageCheckedBy: confirmedBy } : {}),
    },
    intakeCompletedAt: state.intakeCompletedAt ?? evidence.intakeCompletedAt,
    consentCompletedAt: state.consentCompletedAt ?? evidence.consentCompletedAt,
  };
  return refreshClock(next);
}

/**
 * Adds the in-person age check to a case confirmed before it was recorded.
 * Saved intake and consent times are kept. A 13–17 check moves the basis to
 * the guardian route, which the caller has already re-verified.
 */
export function recordAgeCheck(
  state: ProofSprintCaseState,
  input: { evidence: EligibilityEvidence; checkedBy: string; checkedAt?: Date },
): ProofSprintCaseState {
  if (state.deliveredAt || !state.eligibility || hasCheckedAge(state)) return state;
  const checkedBy = input.checkedBy.trim();
  const ageBand = input.evidence.ageBand;
  if (!checkedBy || !ageBand) return state;
  return {
    ...state,
    eligibility: {
      ...state.eligibility,
      basis: input.evidence.basis,
      consentSummary: input.evidence.consentSummary,
      ageBand,
      ageCheckedAt: (input.checkedAt ?? new Date()).toISOString(),
      ageCheckedBy: checkedBy,
    },
  };
}

export function appointmentRefusal(
  input: { scheduledFor: string; locationLabel: string; notes?: string | null },
  now = new Date(),
): string | null {
  const when = new Date(input.scheduledFor);
  if (!input.scheduledFor || !Number.isFinite(when.getTime())) {
    return "Enter the appointment date and time.";
  }
  const earliest = now.getTime() - 30 * 24 * 60 * 60 * 1000;
  const latest = now.getTime() + 180 * 24 * 60 * 60 * 1000;
  if (when.getTime() < earliest || when.getTime() > latest) {
    return "Choose an appointment within the last 30 days or the next 180 days.";
  }
  const location = input.locationLabel.trim();
  if (location.length < 2 || location.length > 80) {
    return "Describe where the appointment happens in 2 to 80 characters.";
  }
  if (/(?:\d[ -]?){9,}/.test(`${location} ${input.notes ?? ""}`)) {
    return "Remove long numbers. Do not store card, bank, or phone numbers here.";
  }
  if ((input.notes ?? "").length > 280) return "Keep the appointment note under 280 characters.";
  return null;
}

export function reserveAppointment(
  state: ProofSprintCaseState,
  input: {
    scheduledFor: string;
    locationLabel: string;
    notes?: string | null;
    recordedBy: string;
    recordedAt?: Date;
  },
): ProofSprintCaseState {
  if (state.deliveredAt || deriveLifecycle(state) === "refunded") return state;
  if (appointmentRefusal(input, input.recordedAt)) return state;
  const appointment: ServiceAppointment = {
    scheduledFor: new Date(input.scheduledFor).toISOString(),
    locationLabel: input.locationLabel.trim(),
    notes: input.notes?.trim() ? input.notes.trim() : null,
    recordedAt: (input.recordedAt ?? new Date()).toISOString(),
    recordedBy: input.recordedBy,
  };
  return {
    ...state,
    appointment,
    appointmentHistory: state.appointment
      ? [...state.appointmentHistory, state.appointment]
      : state.appointmentHistory,
  };
}

/** Adds an already-validated ledger entry, then starts the clock if this was the last condition. */
export function appendLedgerEntry(
  state: ProofSprintCaseState,
  entry: OfflineLedgerEntry,
): ProofSprintCaseState {
  if (!isCommercialCase(state)) return state;
  if (state.payments.some((existing) => existing.id === entry.id)) return state;
  return refreshClock({ ...state, payments: [...state.payments, entry] });
}

export function canOperatorAccept(state: ProofSprintCaseState): boolean {
  return (
    isIntakeAndConsentComplete(state) &&
    hasCheckedAge(state) &&
    !state.operatorAcceptedAt &&
    !state.deliveredAt &&
    deriveLifecycle(state) !== "refunded"
  );
}

export function acceptComplimentaryCase(
  state: ProofSprintCaseState,
  input: { acceptedAt?: Date; acceptedBy?: string },
): ProofSprintCaseState {
  if (isCommercialCase(state) || !canOperatorAccept(state)) return state;
  return refreshClock({
    ...state,
    operatorAcceptedAt: (input.acceptedAt ?? new Date()).toISOString(),
    operatorAcceptedBy: input.acceptedBy ?? null,
  });
}

/** Accepts a paid case into capacity. The clock waits for a recorded full payment. */
export function acceptCommercialCase(
  state: ProofSprintCaseState,
  input: { acceptedAt?: Date; acceptedBy: string },
): ProofSprintCaseState {
  if (!isCommercialCase(state) || !canOperatorAccept(state)) return state;
  return refreshClock({
    ...state,
    operatorAcceptedAt: (input.acceptedAt ?? new Date()).toISOString(),
    operatorAcceptedBy: input.acceptedBy,
  });
}

export function deliverableBlocker(
  state: ProofSprintCaseState,
  key: DeliverableKey,
): string | null {
  if (state.deliveredAt) return "This case is already delivered.";
  if (deriveLifecycle(state) === "refunded") return "A refunded case is closed to new work.";
  if (!state.clockStartedAt) {
    return isCommercialCase(state)
      ? "Deliverables open after intake, consent, recorded payment, and acceptance."
      : "Deliverables open after intake, consent, and acceptance.";
  }
  if (state.approvals[key].approvedAt) return "This deliverable is already approved.";
  if (key === "review" && state.reviewScheduling.status !== "completed") {
    return "Record that the 20-minute review was held before approving it.";
  }
  return null;
}

export function approveDeliverable(
  state: ProofSprintCaseState,
  key: DeliverableKey,
  input: { approvedAt?: Date; approvedBy: string; evidence: EvidenceDraft },
): ProofSprintCaseState {
  if (deliverableBlocker(state, key)) return state;
  const approvedAt = input.approvedAt ?? new Date();
  const evidence = buildDeliverableEvidence(
    key,
    { ...input.evidence, recordedBy: input.approvedBy },
    approvedAt,
  );
  if (!evidence) return state;
  return {
    ...state,
    approvals: {
      ...state.approvals,
      [key]: {
        approvedAt: approvedAt.toISOString(),
        approvedBy: input.approvedBy,
        evidence,
      },
    },
  };
}

export function acknowledgeDelivery(
  state: ProofSprintCaseState,
  input: { acknowledgedAt?: Date; acknowledgedBy: string },
): ProofSprintCaseState {
  if (!state.deliveredAt || state.deliveryAcknowledgement.acknowledgedAt) return state;
  const acknowledgedBy = input.acknowledgedBy.trim();
  if (!acknowledgedBy) return state;
  return {
    ...state,
    deliveryAcknowledgement: {
      acknowledgedAt: (input.acknowledgedAt ?? new Date()).toISOString(),
      acknowledgedBy,
    },
  };
}

export function deliveryBlocker(state: ProofSprintCaseState): string | null {
  if (state.deliveredAt) return "This case is already delivered.";
  const lifecycle = deriveLifecycle(state);
  if (lifecycle === "refunded") return "A refunded case cannot be delivered.";
  if (!hasCheckedAge(state)) return "Record the in-person age check before delivery.";
  if (isCommercialCase(state) && derivePaymentStatus(state) !== "paid_offline") {
    return "Record the full in-person payment before delivery.";
  }
  if (state.reviewScheduling.status !== "completed") {
    return "Record the 20-minute review before delivery.";
  }
  if (lifecycle !== "ready") return "Approve all six deliverables before delivery.";
  return null;
}

export function markDelivered(
  state: ProofSprintCaseState,
  deliveredAt = new Date(),
  deliveredBy: string | null = null,
): ProofSprintCaseState {
  if (deliveryBlocker(state)) return state;
  return { ...state, deliveredAt: deliveredAt.toISOString(), deliveredBy };
}

export function requestReviewScheduling(
  state: ProofSprintCaseState,
  requestedAt = new Date(),
): ProofSprintCaseState {
  if (state.reviewScheduling.status !== "not_requested") return state;
  return {
    ...state,
    reviewScheduling: {
      ...state.reviewScheduling,
      status: "requested",
      requestedAt: requestedAt.toISOString(),
    },
  };
}

export function recordReviewScheduled(
  state: ProofSprintCaseState,
  input: { scheduledAt?: Date; reviewAt?: string | null; notes: string },
): ProofSprintCaseState {
  if (state.reviewScheduling.status === "completed" || state.deliveredAt) return state;
  const note = input.notes.trim();
  if (!note) return state;
  const reviewAt = input.reviewAt ? new Date(input.reviewAt) : null;
  if (reviewAt && !Number.isFinite(reviewAt.getTime())) return state;
  return {
    ...state,
    reviewScheduling: {
      ...state.reviewScheduling,
      status: "scheduled",
      scheduledAt: (input.scheduledAt ?? new Date()).toISOString(),
      reviewAt: reviewAt ? reviewAt.toISOString() : state.reviewScheduling.reviewAt,
      notes: note,
    },
  };
}

/** The operator records that the 20-minute review actually happened. */
export function recordReviewCompleted(
  state: ProofSprintCaseState,
  input: { heldAt?: Date; completedBy: string; notes: string },
): ProofSprintCaseState {
  if (state.reviewScheduling.status !== "scheduled" || state.deliveredAt) return state;
  if (!state.clockStartedAt) return state;
  const notes = input.notes.trim();
  if (notes.length < 10 || !input.completedBy.trim()) return state;
  return {
    ...state,
    reviewScheduling: {
      ...state.reviewScheduling,
      status: "completed",
      completedAt: (input.heldAt ?? new Date()).toISOString(),
      completedBy: input.completedBy.trim(),
      completionNotes: notes,
    },
  };
}

export function setTaskCompletion(
  state: ProofSprintCaseState,
  taskId: string,
  completed: boolean,
): ProofSprintCaseState {
  const id = taskId.trim();
  if (!id) return state;
  return {
    ...state,
    taskCompletion: { ...state.taskCompletion, [id]: completed },
  };
}

export const CLOCK_TRIGGER_COPY = COMPLIMENTARY_TEAM_ACCESS.clockTrigger;

