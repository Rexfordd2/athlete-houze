/**
 * Guarded family onboarding orchestration (in-memory / preview).
 *
 * Flow:
 * Guardian signs in → family shell → data categories → relationship attestation
 * → legal acceptance → minor invitation → athlete accepts → eligibility check.
 *
 * Production writes remain unavailable. Invitation email stays disabled while
 * GUARDIAN_INVITES_ENABLED is false.
 */

import { randomUUID } from "node:crypto";
import { createConsentEvent, deriveConsentGrantFromLedger } from "./consent-ledger";
import { evaluatePrivateProfileEligibility } from "./eligibility";
import { isGuardianAccountsEnabled, isGuardianInvitesEnabled } from "./feature-flags";
import {
  createDisabledInvitationDelivery,
  type InvitationDeliveryPort,
} from "./invitation-delivery";
import {
  evaluateInvitationConsumption,
  hashInvitationToken,
  issueGuardianInvitation,
} from "./invitation";
import { defaultGuardianAssuranceAfterAttestation } from "./notices";
import { readGuardianLegalDocumentGate } from "./legal-document-gate";
import type { GuardianAccountRepository } from "./repository";
import type {
  AccountParty,
  AthleteMembership,
  FamilyAccount,
  GuardianRelationship,
  OpaqueId,
} from "./types";

export const DATA_CATEGORIES_FOR_GUARDIAN_REVIEW = [
  {
    id: "basic_profile",
    label: "Basic athlete profile fields",
    purpose: "Organize private recruiting readiness for the family account.",
  },
  {
    id: "session_board",
    label: "Recruiting board session selections",
    purpose: "Preserve board targets only after private storage is approved.",
  },
  {
    id: "consent_ledger",
    label: "Consent and approval history",
    purpose: "Audit private-storage decisions; not used for model training.",
  },
] as const;

export type CreateFamilyShellResult =
  | {
      ok: true;
      family: FamilyAccount;
      guardian: AccountParty;
      relationshipAttested: boolean;
      assuranceLabels: string[];
    }
  | { ok: false; reason: string; recovery: string };

export async function createFamilyShell(input: {
  repo: GuardianAccountRepository;
  authSubjectId: OpaqueId;
  emailControlVerified: boolean;
  displayLabel?: string;
  env?: Record<string, string | undefined>;
}): Promise<CreateFamilyShellResult> {
  if (!isGuardianAccountsEnabled(input.env)) {
    return {
      ok: false,
      reason: "Guardian accounts are disabled.",
      recovery: "Use the session-only public Recruiting Board without creating a family account.",
    };
  }
  if (input.repo.kind !== "memory") {
    return {
      ok: false,
      reason: "Production persistence is unavailable.",
      recovery: "Family account creation stays closed until migrations are authorized.",
    };
  }

  const guardian: AccountParty = {
    id: randomUUID(),
    kind: "guardian",
    authSubjectId: input.authSubjectId,
    emailControlVerified: input.emailControlVerified,
    displayLabel: input.displayLabel?.trim() || "Guardian",
    createdAt: new Date().toISOString(),
  };
  await input.repo.createAccountParty(guardian);

  const family: FamilyAccount = {
    id: randomUUID(),
    createdByPartyId: guardian.id,
    status: "active",
    createdAt: new Date().toISOString(),
  };
  await input.repo.createFamilyAccount(family);

  const assurance = defaultGuardianAssuranceAfterAttestation({
    emailControlVerified: input.emailControlVerified,
    relationshipAttested: false,
    approvalRecorded: false,
  });

  return {
    ok: true,
    family,
    guardian,
    relationshipAttested: false,
    assuranceLabels: assurance.map((s) => s),
  };
}

export async function attestGuardianRelationship(input: {
  repo: GuardianAccountRepository;
  familyAccountId: OpaqueId;
  guardianPartyId: OpaqueId;
  env?: Record<string, string | undefined>;
}): Promise<
  | { ok: true; membership: AthleteMembership; relationship: GuardianRelationship }
  | { ok: false; reason: string; recovery: string }
> {
  if (!isGuardianAccountsEnabled(input.env)) {
    return {
      ok: false,
      reason: "Guardian accounts are disabled.",
      recovery: "Session-only tools remain available.",
    };
  }

  const athleteParty: AccountParty = {
    id: randomUUID(),
    kind: "minor_athlete",
    authSubjectId: null,
    emailControlVerified: false,
    displayLabel: "Minor athlete (pending invite)",
    createdAt: new Date().toISOString(),
  };
  await input.repo.createAccountParty(athleteParty);

  const membership: AthleteMembership = {
    id: randomUUID(),
    familyAccountId: input.familyAccountId,
    athletePartyId: athleteParty.id,
    ageBand: "ages_13_17",
    controlModel: "guardian_controlled",
    accessStatus: "pending_invite",
    createdAt: new Date().toISOString(),
  };
  await input.repo.createAthleteMembership(membership);

  const assurance = defaultGuardianAssuranceAfterAttestation({
    emailControlVerified: true,
    relationshipAttested: true,
    approvalRecorded: false,
  });

  const relationship: GuardianRelationship = {
    id: randomUUID(),
    familyAccountId: input.familyAccountId,
    guardianPartyId: input.guardianPartyId,
    athleteMembershipId: membership.id,
    status: "active",
    relationshipAttestedAt: new Date().toISOString(),
    assuranceStatuses: assurance,
    createdAt: new Date().toISOString(),
    revokedAt: null,
  };
  await input.repo.createGuardianRelationship(relationship);

  return { ok: true, membership, relationship };
}

export async function recordGuardianStorageApproval(input: {
  repo: GuardianAccountRepository;
  familyAccountId: OpaqueId;
  guardianPartyId: OpaqueId;
  membershipId: OpaqueId;
  applicationReleaseSha?: string | null;
  env?: Record<string, string | undefined>;
}): Promise<
  | { ok: true }
  | { ok: false; reason: string; recovery: string }
> {
  const legal = readGuardianLegalDocumentGate(input.env);
  if (!legal.ready) {
    return {
      ok: false,
      reason: "Required legal documents are not configured or not operator-approved.",
      recovery: legal.explanation,
    };
  }

  // Affirmative acceptance is separate from marketing consent.
  const event = createConsentEvent({
    familyAccountId: input.familyAccountId,
    actorPartyId: input.guardianPartyId,
    subjectMembershipId: input.membershipId,
    scope: "private_profile_storage",
    eventType: "accepted",
    legalDocuments: [legal.terms, legal.privacy, legal.guardianApproval],
    applicationReleaseSha: input.applicationReleaseSha ?? null,
    reasonCode: "guardian_private_storage_accepted",
  });
  await input.repo.appendConsentEvent(event);
  return { ok: true };
}

export async function issueMinorInvitation(input: {
  repo: GuardianAccountRepository;
  familyAccountId: OpaqueId;
  guardianPartyId: OpaqueId;
  membershipId: OpaqueId;
  deliveryIdempotencyKey: string;
  recipientHandle: string;
  delivery?: InvitationDeliveryPort;
  env?: Record<string, string | undefined>;
}): Promise<
  | {
      ok: true;
      invitationId: OpaqueId;
      rawToken: string;
      deliveryStatus: string;
    }
  | { ok: false; reason: string; recovery: string }
> {
  if (!isGuardianInvitesEnabled(input.env)) {
    return {
      ok: false,
      reason: "Guardian invitations are disabled.",
      recovery:
        "Invitation email and acceptance stay off until GUARDIAN_INVITES_ENABLED is explicitly enabled.",
    };
  }

  const existing = await input.repo.findInvitationByIdempotencyKey(
    input.deliveryIdempotencyKey,
  );
  if (existing) {
    return {
      ok: false,
      reason: "Invitation already issued for this idempotency key.",
      recovery: "Reuse the existing invitation or wait for expiry.",
    };
  }

  const issued = issueGuardianInvitation({
    familyAccountId: input.familyAccountId,
    issuedByPartyId: input.guardianPartyId,
    athleteMembershipId: input.membershipId,
    deliveryIdempotencyKey: input.deliveryIdempotencyKey,
  });
  await input.repo.createInvitation(issued.invitation);

  const delivery =
    input.delivery ?? createDisabledInvitationDelivery({ env: input.env });
  const delivered = await delivery.send({
    recipientHandle: input.recipientHandle,
    idempotencyKey: input.deliveryIdempotencyKey,
    rawToken: issued.rawToken,
  });

  return {
    ok: true,
    invitationId: issued.invitation.id,
    rawToken: issued.rawToken,
    deliveryStatus: delivered.ok ? delivered.status : delivered.reason,
  };
}

export async function acceptMinorInvitation(input: {
  repo: GuardianAccountRepository;
  rawToken: string;
  athleteAuthSubjectId: OpaqueId;
  env?: Record<string, string | undefined>;
}): Promise<
  | {
      ok: true;
      membershipId: OpaqueId;
      eligibility: ReturnType<typeof evaluatePrivateProfileEligibility>;
    }
  | { ok: false; reason: string; recovery: string }
> {
  const tokenHash = hashInvitationToken(input.rawToken);
  const invitation = await input.repo.findInvitationByTokenHash(tokenHash);
  const consumed = evaluateInvitationConsumption({
    invitation,
    rawToken: input.rawToken,
    env: input.env,
  });
  if (!consumed.ok) {
    return {
      ok: false,
      reason: `Invitation ${consumed.reason}.`,
      recovery: "Ask the guardian to issue a new invitation after flags and legal gates allow it.",
    };
  }

  await input.repo.updateInvitation(consumed.invitation);

  const membership = await input.repo.findAthleteMembership(
    consumed.invitation.athleteMembershipId,
  );
  if (!membership) {
    return {
      ok: false,
      reason: "Athlete membership missing.",
      recovery: "Guardian must recreate the family membership shell.",
    };
  }

  const athleteParty = await input.repo.findAccountParty(membership.athletePartyId);
  if (athleteParty) {
    await input.repo.createAccountParty({
      ...athleteParty,
      authSubjectId: input.athleteAuthSubjectId,
      emailControlVerified: true,
      displayLabel: "Minor athlete",
    });
  }

  await input.repo.createAthleteMembership({
    ...membership,
    accessStatus: "active",
  });

  const relationships =
    await input.repo.listActiveGuardianRelationshipsForMembership(membership.id);
  const events = await input.repo.listConsentEventsForMembership(membership.id);
  const consent = deriveConsentGrantFromLedger({
    events,
    familyAccountId: membership.familyAccountId,
    subjectMembershipId: membership.id,
    scope: "private_profile_storage",
  });

  const eligibility = evaluatePrivateProfileEligibility({
    ageBand: "ages_13_17",
    activeController: "guardian",
    guardianRelationship: relationships[0] ?? null,
    privateStorageConsent: consent,
    deletionHold: false,
    revocationHold: consent.status === "revoked",
    accessPaused: false,
    assuranceStatus: relationships[0]?.assuranceStatuses,
    env: input.env,
  });

  return {
    ok: true,
    membershipId: membership.id,
    eligibility,
  };
}
