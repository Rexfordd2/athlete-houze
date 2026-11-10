import { COMPLIMENTARY_TEAM_ACCESS, PROOF_SPRINT } from "@/lib/launch/offer";
import {
  buildDeliverableEvidence,
  type DeliverableEvidence,
  type EvidenceDraft,
} from "./evidence";

export const LAUNCH_LIFECYCLES = [
  "intake_incomplete",
  "awaiting_acceptance",
  "in_review",
  "ready",
  "delivered",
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
    paymentRequired: false,
    intakeCompletedAt: input.intakeCompletedAt ?? null,
    consentCompletedAt: input.consentCompletedAt ?? null,
    operatorAcceptedAt: null,
    clockStartedAt: null,
    dueAt: null,
    deliveredAt: null,
    approvals: emptyApprovals(),
    reviewScheduling: emptyReviewScheduling(),
    taskCompletion: {},
    deliveryAcknowledgement: { acknowledgedAt: null, acknowledgedBy: null },
  };
}

export function normalizeCaseState(
  raw: Partial<ProofSprintCaseState> | null | undefined,
  athleteId: string,
): ProofSprintCaseState {
  const base = createInitialCaseState({ athleteId });
  const source = raw ?? {};
  const approvals = emptyApprovals();
  for (const key of DELIVERABLE_KEYS) {
    const stored = source.approvals?.[key];
    approvals[key] = {
      approvedAt: typeof stored?.approvedAt === "string" ? stored.approvedAt : null,
      approvedBy: typeof stored?.approvedBy === "string" ? stored.approvedBy : null,
      evidence: stored?.evidence ?? null,
    };
  }
  return {
    ...base,
    ...source,
    athleteId,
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

  if (state.accessPath === "complimentary_team" || state.paymentRequired === false) {
    if (!state.intakeCompletedAt || !state.consentCompletedAt || !state.operatorAcceptedAt) {
      return { clockStartedAt: null, dueAt: null };
    }
    const started = new Date(state.operatorAcceptedAt);
    const due = new Date(started.getTime() + hours * 60 * 60 * 1000);
    return { clockStartedAt: started.toISOString(), dueAt: due.toISOString() };
  }

  return { clockStartedAt: null, dueAt: null };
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

export function serviceNextAction(state: ProofSprintCaseState): {
  title: string;
  reason: string;
  href: string;
} {
  const status = deriveServiceStatus(state);
  switch (status) {
    case "intake":
      if (!isIntakeAndConsentComplete(state)) {
        return {
          title: "Finish intake and required consent",
          reason:
            "The sprint stays in intake until football details and the approved guardian or adult acknowledgements are saved.",
          href: "/opportunity-scan",
        };
      }
      return {
        title: "Intake is complete",
        reason: COMPLIMENTARY_TEAM_ACCESS.clockTrigger,
        href: "/dashboard",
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
        reason: "Human-reviewed deliverables are ready. Confirm the 20-minute review time.",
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
  if (!canOperatorAccept(state)) return state;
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

export function approveDeliverable(
  state: ProofSprintCaseState,
  key: DeliverableKey,
  input: { approvedAt?: Date; approvedBy: string; evidence: EvidenceDraft },
): ProofSprintCaseState {
  if (!state.operatorAcceptedAt || state.deliveredAt) return state;
  if (state.approvals[key].approvedAt) return state;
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
        reason: COMPLIMENTARY_TEAM_ACCESS.clockTrigger,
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
        reason: "The complimentary team case is marked delivered. Continue FitMap work and the remaining checklist.",
        href: "/dashboard/proof-sprint",
      };
  }
}

export const CLOCK_TRIGGER_COPY = COMPLIMENTARY_TEAM_ACCESS.clockTrigger;
