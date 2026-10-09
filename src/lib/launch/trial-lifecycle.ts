import { PROOF_SPRINT_PREMIUM_TRIAL } from "@/lib/launch/offer";
import {
  buildCandidateProofSprintTrialGrant,
  readyForProofSprintTrial,
  type VerifiedTrialEvidence,
} from "@/lib/launch/trial";
import type { AccessGrant } from "@/lib/access/resolve";
import type { ProofSprintTrialStatus } from "@/db/schema/proof-sprint-trial";

export type TrialLifecycleTransition =
  | { to: "awaiting_partner_proof"; reason: "missing_partner_proof" }
  | { to: "active"; grant: AccessGrant }
  | { to: "activation_failed"; failureCode: string; failureDetail: string }
  | { to: "expired" }
  | { to: "revoked"; revokeReason: string }
  | { to: "unchanged" };

export type DurableTrialEvidence = VerifiedTrialEvidence & {
  packageId: string;
  athleteId: string;
  vantaAcknowledgmentId: string | null;
  nilRosterAcknowledgmentId: string | null;
  vantaExternalAccountId: string | null;
  nilRosterExternalAccountId: string | null;
  partnersReachable: boolean;
};

export function trialIdempotencyKey(packageId: string, athleteId: string): string {
  return `proof_sprint_trial:${packageId}:${athleteId}`;
}

export function computeTrialEndsAt(activatedAt: Date): Date {
  return new Date(
    activatedAt.getTime() +
      PROOF_SPRINT_PREMIUM_TRIAL.durationDays * 24 * 60 * 60 * 1000,
  );
}

/**
 * Exclusive end: effective while now < endsAt.
 * Boundary checks for T-1ms / T / T+1ms.
 */
export function trialIsEffectiveAt(input: {
  status: ProofSprintTrialStatus | string;
  activatedAt: string | Date | null;
  endsAt: string | Date | null;
  now?: Date;
}): boolean {
  if (input.status !== "active") return false;
  if (!input.activatedAt || !input.endsAt) return false;
  const now = input.now ?? new Date();
  const start =
    input.activatedAt instanceof Date
      ? input.activatedAt.getTime()
      : Date.parse(input.activatedAt);
  const end =
    input.endsAt instanceof Date
      ? input.endsAt.getTime()
      : Date.parse(input.endsAt);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return false;
  return now.getTime() >= start && now.getTime() < end;
}

export function evaluateTrialActivation(input: {
  currentStatus: ProofSprintTrialStatus | string;
  evidence: DurableTrialEvidence;
  activatedAt: Date;
  independentlyReviewedByOperator: boolean;
}): TrialLifecycleTransition {
  if (
    input.currentStatus === "active" ||
    input.currentStatus === "revoked" ||
    input.currentStatus === "expired"
  ) {
    return { to: "unchanged" };
  }

  const evidence: VerifiedTrialEvidence = {
    settledOfflinePayment: input.evidence.settledOfflinePayment,
    paymentStatus: input.evidence.paymentStatus,
    currentAthleteConsent: input.evidence.currentAthleteConsent,
    proofSprintCaseAccepted: input.evidence.proofSprintCaseAccepted,
    verifiedVantaAccountAccess: input.evidence.verifiedVantaAccountAccess,
    verifiedNilRosterAccountAccess: input.evidence.verifiedNilRosterAccountAccess,
    independentlyReviewedByOperator: input.independentlyReviewedByOperator,
  };

  if (!input.evidence.partnersReachable) {
    return {
      to: "activation_failed",
      failureCode: "PARTNER_UNAVAILABLE",
      failureDetail: "One or more companion applications were unavailable.",
    };
  }

  const missingPartners =
    !evidence.verifiedVantaAccountAccess ||
    !evidence.verifiedNilRosterAccountAccess ||
    !input.evidence.vantaAcknowledgmentId ||
    !input.evidence.nilRosterAcknowledgmentId;

  if (
    evidence.settledOfflinePayment &&
    evidence.paymentStatus === "paid_offline" &&
    evidence.currentAthleteConsent &&
    evidence.proofSprintCaseAccepted &&
    missingPartners
  ) {
    return { to: "awaiting_partner_proof", reason: "missing_partner_proof" };
  }

  if (!readyForProofSprintTrial(evidence)) {
    return {
      to: "activation_failed",
      failureCode: "EVIDENCE_INCOMPLETE",
      failureDetail: "Required payment, consent, acceptance, or partner proof is missing.",
    };
  }

  const grant = buildCandidateProofSprintTrialGrant({
    subjectAthleteId: input.evidence.athleteId,
    activatedAt: input.activatedAt.toISOString(),
    evidence,
  });
  if (!grant) {
    return {
      to: "activation_failed",
      failureCode: "GRANT_BUILD_FAILED",
      failureDetail: "Candidate grant could not be constructed from verified evidence.",
    };
  }
  return { to: "active", grant };
}

export function evaluateTrialExpiry(input: {
  status: ProofSprintTrialStatus | string;
  endsAt: string | Date | null;
  now?: Date;
}): TrialLifecycleTransition {
  if (input.status !== "active") return { to: "unchanged" };
  if (!input.endsAt) return { to: "unchanged" };
  const now = input.now ?? new Date();
  const end =
    input.endsAt instanceof Date
      ? input.endsAt.getTime()
      : Date.parse(input.endsAt);
  if (!Number.isFinite(end)) return { to: "unchanged" };
  if (now.getTime() >= end) return { to: "expired" };
  return { to: "unchanged" };
}

export function evaluateTrialRevocation(input: {
  status: ProofSprintTrialStatus | string;
  reason:
    | "operator_revoke"
    | "refund"
    | "consent_withdrawn"
    | "partner_ack_revoked"
    | "duplicate_request";
}): TrialLifecycleTransition {
  if (input.status === "revoked" || input.status === "expired") {
    return { to: "unchanged" };
  }
  if (
    input.status !== "active" &&
    input.status !== "awaiting_partner_proof" &&
    input.status !== "pending" &&
    input.status !== "activation_failed"
  ) {
    return { to: "unchanged" };
  }
  return { to: "revoked", revokeReason: input.reason };
}

export function sanitizeEvidenceSnapshot(
  evidence: DurableTrialEvidence,
): Record<string, unknown> {
  return {
    packageId: evidence.packageId,
    athleteId: evidence.athleteId,
    paymentStatus: evidence.paymentStatus,
    settledOfflinePayment: evidence.settledOfflinePayment,
    currentAthleteConsent: evidence.currentAthleteConsent,
    proofSprintCaseAccepted: evidence.proofSprintCaseAccepted,
    verifiedVantaAccountAccess: evidence.verifiedVantaAccountAccess,
    verifiedNilRosterAccountAccess: evidence.verifiedNilRosterAccountAccess,
    independentlyReviewedByOperator: evidence.independentlyReviewedByOperator,
    vantaAcknowledgmentId: evidence.vantaAcknowledgmentId,
    nilRosterAcknowledgmentId: evidence.nilRosterAcknowledgmentId,
    vantaExternalAccountId: evidence.vantaExternalAccountId,
    nilRosterExternalAccountId: evidence.nilRosterExternalAccountId,
    partnersReachable: evidence.partnersReachable,
  };
}
