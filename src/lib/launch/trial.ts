import { PROOF_SPRINT_PREMIUM_TRIAL } from "@/lib/launch/offer";
import type { AccessGrant } from "@/lib/access/resolve";

/**
 * Candidate entitlement only: NEVER treat a client flag or offline payment note
 * as an authorization to grant access. The activating server/operator workflow
 * must independently verify these facts from authoritative sources first.
 * In particular, this module cannot provision Vanta or NIL Roster accounts.
 */
export type VerifiedTrialEvidence = {
  settledOfflinePayment: boolean;
  paymentStatus: "paid_offline" | "not_collected" | "deposit_recorded" | "comped" | "refunded";
  currentAthleteConsent: boolean;
  proofSprintCaseAccepted: boolean;
  verifiedVantaAccountAccess: boolean;
  verifiedNilRosterAccountAccess: boolean;
  independentlyReviewedByOperator: boolean;
};

export function readyForProofSprintTrial(evidence: VerifiedTrialEvidence): boolean {
  return (
    evidence.settledOfflinePayment === true &&
    evidence.paymentStatus === "paid_offline" &&
    evidence.currentAthleteConsent === true &&
    evidence.proofSprintCaseAccepted === true &&
    evidence.verifiedVantaAccountAccess === true &&
    evidence.verifiedNilRosterAccountAccess === true &&
    evidence.independentlyReviewedByOperator === true
  );
}

/**
 * Builds an expiring Athlete Houze-side grant, not an external-account grant.
 * No DB mutations and no money movement. Dates are absolute 60 x 24h days.
 * The operator must verify the paid package, relationship and partner access
 * separately; no public or athlete-controlled endpoint may call this directly.
 * Grants attach to one athlete, not the payer\u0027s account and unrelated siblings.
 */
export function buildCandidateProofSprintTrialGrant(input: {
  subjectAthleteId: string;
  activatedAt: string;
  evidence: VerifiedTrialEvidence;
}): AccessGrant | null {
  const subjectAthleteId = input.subjectAthleteId.trim();
  const millis = Date.parse(input.activatedAt);
  if (!subjectAthleteId || !Number.isFinite(millis)) return null;
  if (!readyForProofSprintTrial(input.evidence)) return null;
  const expiry = millis + PROOF_SPRINT_PREMIUM_TRIAL.durationDays * 24 * 60 * 60 * 1000;
  if (!Number.isFinite(expiry)) return null;
  return {
    subjectType: "athlete",
    subjectId: subjectAthleteId,
    planCode: PROOF_SPRINT_PREMIUM_TRIAL.planCode,
    status: "active",
    source: "trial",
    startsAt: new Date(millis).toISOString(),
    endsAt: new Date(expiry).toISOString(),
  };
}
