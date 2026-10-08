import { COMPLIMENTARY_TEAM_ACCESS, PROOF_SPRINT } from "@/lib/launch/offer";

export const LAUNCH_LIFECYCLES = [
  "intake_incomplete",
  "awaiting_acceptance",
  "in_review",
  "ready",
  "delivered",
] as const;

export type LaunchLifecycle = (typeof LAUNCH_LIFECYCLES)[number];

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
}

export interface ReviewSchedulingState {
  status: ReviewSchedulingStatus;
  requestedAt: string | null;
  scheduledAt: string | null;
  notes: string | null;
}

export interface ProofSprintCaseState {
  athleteId: string;
  recruitingSessionId: string | null;
  accessPath: AccessPath;
  paymentRequired: boolean;
  intakeCompletedAt: string | null;
  consentCompletedAt: string | null;
  operatorAcceptedAt: string | null;
  clockStartedAt: string | null;
  dueAt: string | null;
  deliveredAt: string | null;
  approvals: Record<DeliverableKey, DeliverableApproval>;
  reviewScheduling: ReviewSchedulingState;
  taskCompletion: Record<string, boolean>;
}

export function emptyApprovals(): Record<DeliverableKey, DeliverableApproval> {
  return {
    athleteGraph: { approvedAt: null, approvedBy: null },
    fitmap: { approvedAt: null, approvedBy: null },
    plan: { approvedAt: null, approvedBy: null },
    checklist: { approvedAt: null, approvedBy: null },
    parentSummary: { approvedAt: null, approvedBy: null },
    review: { approvedAt: null, approvedBy: null },
  };
}

export function emptyReviewScheduling(): ReviewSchedulingState {
  return {
    status: "not_requested",
    requestedAt: null,
    scheduledAt: null,
    notes: null,
  };
}

export function createInitialCaseState(input: {
  athleteId: string;
  recruitingSessionId?: string | null;
  intakeCompletedAt?: string | null;
  consentCompletedAt?: string | null;
  accessPath?: AccessPath;
}): ProofSprintCaseState {
  return {
    athleteId: input.athleteId,
    recruitingSessionId: input.recruitingSessionId ?? null,
    accessPath: input.accessPath ?? "complimentary_team",
    paymentRequired: input.accessPath === "commercial_reservation",
    intakeCompletedAt: input.intakeCompletedAt ?? null,
    consentCompletedAt: input.consentCompletedAt ?? null,
    operatorAcceptedAt: null,
    clockStartedAt: null,
    dueAt: null,
    deliveredAt: null,
    approvals: emptyApprovals(),
    reviewScheduling: emptyReviewScheduling(),
    taskCompletion: {},
  };
}

export function isIntakeAndConsentComplete(state: ProofSprintCaseState): boolean {
  return Boolean(state.intakeCompletedAt && state.consentCompletedAt);
}

export function computeClock(input: {
  state: Pick<
    ProofSprintCaseState,
    | "accessPath"
    | "paymentRequired"
    | "intakeCompletedAt"
    | "consentCompletedAt"
    | "operatorAcceptedAt"
  >;
  now?: Date;
  deliveryHours?: number;
}): { clockStartedAt: string | null; dueAt: string | null } {
  const hours = input.deliveryHours ?? PROOF_SPRINT.deliveryHours;
  const { state } = input;

  // Both complimentary and paid cases begin their 72-hour clock only after
  // complete intake/consent and operator acceptance. Paid acceptance is a
  // separate guarded action that must verify the settled offline payment.
  if (!state.intakeCompletedAt || !state.consentCompletedAt || !state.operatorAcceptedAt) {
    return { clockStartedAt: null, dueAt: null };
  }
  const started = new Date(state.operatorAcceptedAt);
  if (!Number.isFinite(started.getTime())) return { clockStartedAt: null, dueAt: null };
  const due = new Date(started.getTime() + hours * 60 * 60 * 1000);
  return { clockStartedAt: started.toISOString(), dueAt: due.toISOString() };
}

export function requiredDeliverablesApproved(state: ProofSprintCaseState): boolean {
  return DELIVERABLE_KEYS.every((key) => Boolean(state.approvals[key].approvedAt));
}

export function deriveLifecycle(state: ProofSprintCaseState): LaunchLifecycle {
  if (state.deliveredAt) return "delivered";
  if (!isIntakeAndConsentComplete(state)) return "intake_incomplete";
  if (!state.operatorAcceptedAt) return "awaiting_acceptance";
  if (requiredDeliverablesApproved(state)) return "ready";
  return "in_review";
}

export function isManuallyChecked(approval: DeliverableApproval): boolean {
  return Boolean(approval.approvedAt);
}

export function canOperatorAccept(state: ProofSprintCaseState): boolean {
  return (
    isIntakeAndConsentComplete(state) &&
    !state.operatorAcceptedAt &&
    !state.deliveredAt
  );
}

export function acceptComplimentaryCase(
  state: ProofSprintCaseState,
  input: { acceptedAt?: Date },
): ProofSprintCaseState {
  if (!canOperatorAccept(state) || state.accessPath !== "complimentary_team") return state;
  const acceptedAt = (input.acceptedAt ?? new Date()).toISOString();
  const next: ProofSprintCaseState = {
    ...state,
    accessPath: "complimentary_team",
    paymentRequired: false,
    operatorAcceptedAt: acceptedAt,
  };
  const clock = computeClock({ state: next, now: input.acceptedAt });
  return { ...next, clockStartedAt: clock.clockStartedAt, dueAt: clock.dueAt };
}

/**
 * Paid acceptance is only called after the operator action checks that a
 * $150 in-person payment is recorded, age/guardian consent is current, and
 * intake has been reviewed. Never call this from a public save route.
 */
export function acceptCommercialCase(
  state: ProofSprintCaseState,
  input: { acceptedAt?: Date },
): ProofSprintCaseState {
  if (
    state.accessPath !== "commercial_reservation" ||
    state.paymentRequired !== true ||
    !canOperatorAccept(state)
  ) {
    return state;
  }
  const operatorAcceptedAt = (input.acceptedAt ?? new Date()).toISOString();
  const next: ProofSprintCaseState = { ...state, operatorAcceptedAt };
  return { ...next, ...computeClock({ state: next }) };
}

export function approveDeliverable(
  state: ProofSprintCaseState,
  key: DeliverableKey,
  input: { approvedAt?: Date; approvedBy: string },
): ProofSprintCaseState {
  if (!state.operatorAcceptedAt || state.deliveredAt) return state;
  return {
    ...state,
    approvals: {
      ...state.approvals,
      [key]: {
        approvedAt: (input.approvedAt ?? new Date()).toISOString(),
        approvedBy: input.approvedBy,
      },
    },
  };
}

export function markDelivered(
  state: ProofSprintCaseState,
  deliveredAt = new Date(),
): ProofSprintCaseState {
  if (deriveLifecycle(state) !== "ready") return state;
  return { ...state, deliveredAt: deliveredAt.toISOString() };
}

export function requestReviewScheduling(
  state: ProofSprintCaseState,
  requestedAt = new Date(),
): ProofSprintCaseState {
  if (state.reviewScheduling.status === "completed") return state;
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
  input: { scheduledAt?: Date; notes: string },
): ProofSprintCaseState {
  const note = input.notes.trim();
  if (!note) return state;
  return {
    ...state,
    reviewScheduling: {
      status: "scheduled",
      requestedAt: state.reviewScheduling.requestedAt,
      scheduledAt: (input.scheduledAt ?? new Date()).toISOString(),
      notes: note,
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

export function familyNextAction(lifecycle: LaunchLifecycle): {
  title: string;
  reason: string;
  href: string;
} {
  switch (lifecycle) {
    case "intake_incomplete":
      return {
        title: "Finish the Opportunity Scan and required consent",
        reason: "Saving and guided review need complete football intake plus the approved guardian or adult acknowledgements.",
        href: "/opportunity-scan",
      };
    case "awaiting_acceptance":
      return {
        title: "Waiting for operator acceptance",
        reason: "The 72-hour delivery clock begins after complete intake, current consent and operator acceptance. Paid cases also require verified in-person payment.",
        href: "/dashboard",
      };
    case "in_review":
      return {
        title: "Work the 14-day proof checklist",
        reason: "An operator is reviewing your package. Complete the proof tasks you can while the guided beta check continues.",
        href: "/dashboard/proof-sprint",
      };
    case "ready":
      return {
        title: "Review the completed proof package",
        reason: "Human-reviewed deliverables are ready. Confirm the 20-minute review time.",
        href: "/dashboard/proof-sprint",
      };
    case "delivered":
      return {
        title: "Use the delivered proof package",
        reason: "The Proof Sprint case is marked delivered. Continue FitMap work and the remaining checklist.",
        href: "/dashboard/proof-sprint",
      };
  }
}

export const CLOCK_TRIGGER_COPY = COMPLIMENTARY_TEAM_ACCESS.clockTrigger;
