/**
 * Client-safe product notices and pure helpers (no Node crypto).
 */

import type { AccountAgeBand, AssuranceStatus, OwnershipTransitionStatus } from "./types";

export const ASSURANCE_LABELS: Record<AssuranceStatus, string> = {
  email_control_verified: "Email control verified",
  guardian_relationship_attested: "Guardian relationship attested",
  guardian_approval_recorded: "Guardian approval recorded",
  identity_assurance_not_configured: "Identity assurance not configured",
};

export const INVITATION_EMAIL_SUBJECT =
  "Athlete Houze family account invitation";

export const DELETION_RETENTION_NOTICE =
  "Deletion is modeled as an auditable lifecycle. Immediate erasure is not promised when backups or legally required records need a documented retention period. Security evidence is not silently erased.";

export const EXPORT_UNAVAILABLE_NOTICE =
  "Data export is unavailable until secure identity verification and re-authentication requirements are defined. This control is shown as a preview state only.";

export const ADULT_TRANSITION_PREVIEW_NOTICE =
  "Adult ownership transition is a guarded preview. Transfer cannot complete until counsel configures age assurance and dispute handling. The system will not orphan a minor profile or silently remove guardian control.";

export function invitationSubjectContainsAthleteData(subject: string): boolean {
  const withoutBrand = subject.replace(/Athlete\s+Houze/gi, "");
  return /\b(WR|QB|RB|TE|OL|DL|LB|DB|athlete|school|grade|class of|20\d{2})\b/i.test(
    withoutBrand,
  );
}

export function attemptAutomaticAdultTransition(input: {
  claimedAgeYears?: number;
  birthDate?: string;
}): { ok: false; reason: string; status: OwnershipTransitionStatus } {
  void input;
  return {
    ok: false,
    reason:
      "Adult ownership cannot transfer automatically. Age assurance and dispute handling are not configured, and no birthdate is stored in this phase.",
    status: "blocked",
  };
}

export function wouldOrphanMinorProfile(input: {
  ageBand: AccountAgeBand;
  removeGuardianControl: boolean;
}): boolean {
  return (
    (input.ageBand === "under_13" || input.ageBand === "ages_13_17") &&
    input.removeGuardianControl
  );
}

export function defaultGuardianAssuranceAfterAttestation(input: {
  emailControlVerified: boolean;
  relationshipAttested: boolean;
  approvalRecorded: boolean;
}): AssuranceStatus[] {
  const out: AssuranceStatus[] = [];
  if (input.emailControlVerified) out.push("email_control_verified");
  if (input.relationshipAttested) out.push("guardian_relationship_attested");
  if (input.approvalRecorded) out.push("guardian_approval_recorded");
  out.push("identity_assurance_not_configured");
  return Array.from(new Set(out));
}
