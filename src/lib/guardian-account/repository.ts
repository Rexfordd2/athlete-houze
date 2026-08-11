/**
 * Repository interface for the guardian-account domain.
 *
 * Production implementations are intentionally absent. Use the in-memory
 * adapter for unit/integration tests only.
 */

import type {
  AccountParty,
  AthleteMembership,
  ConsentEvent,
  FamilyAccount,
  GuardianInvitation,
  GuardianRelationship,
  OpaqueId,
  OwnershipTransition,
  PrivacyRequest,
  SecurityAuditEvent,
} from "./types";

export interface GuardianAccountRepository {
  /** Adapter kind — production must never claim memory is durable. */
  readonly kind: "memory" | "production";

  createAccountParty(party: AccountParty): Promise<AccountParty>;
  findAccountParty(id: OpaqueId): Promise<AccountParty | null>;

  createFamilyAccount(account: FamilyAccount): Promise<FamilyAccount>;
  findFamilyAccount(id: OpaqueId): Promise<FamilyAccount | null>;

  createGuardianRelationship(
    relationship: GuardianRelationship,
  ): Promise<GuardianRelationship>;
  findGuardianRelationship(id: OpaqueId): Promise<GuardianRelationship | null>;
  listActiveGuardianRelationshipsForMembership(
    membershipId: OpaqueId,
  ): Promise<GuardianRelationship[]>;

  createAthleteMembership(
    membership: AthleteMembership,
  ): Promise<AthleteMembership>;
  findAthleteMembership(id: OpaqueId): Promise<AthleteMembership | null>;

  appendConsentEvent(event: ConsentEvent): Promise<ConsentEvent>;
  listConsentEventsForMembership(
    membershipId: OpaqueId,
  ): Promise<ConsentEvent[]>;

  createInvitation(invitation: GuardianInvitation): Promise<GuardianInvitation>;
  findInvitationByTokenHash(
    tokenHash: string,
  ): Promise<GuardianInvitation | null>;
  findInvitationByIdempotencyKey(
    key: string,
  ): Promise<GuardianInvitation | null>;
  updateInvitation(
    invitation: GuardianInvitation,
  ): Promise<GuardianInvitation>;

  createPrivacyRequest(request: PrivacyRequest): Promise<PrivacyRequest>;
  updatePrivacyRequest(request: PrivacyRequest): Promise<PrivacyRequest>;
  listPrivacyRequestsForMembership(
    membershipId: OpaqueId,
  ): Promise<PrivacyRequest[]>;

  createOwnershipTransition(
    transition: OwnershipTransition,
  ): Promise<OwnershipTransition>;
  updateOwnershipTransition(
    transition: OwnershipTransition,
  ): Promise<OwnershipTransition>;

  appendSecurityAudit(event: SecurityAuditEvent): Promise<SecurityAuditEvent>;
}

export class ProductionPersistenceUnavailableError extends Error {
  constructor(
    message = "Guardian-account production persistence is unavailable. Migrations are not authorized in this phase.",
  ) {
    super(message);
    this.name = "ProductionPersistenceUnavailableError";
  }
}

/** Placeholder production repository — always fails closed. */
export function createUnavailableProductionRepository(): GuardianAccountRepository {
  const fail = async () => {
    throw new ProductionPersistenceUnavailableError();
  };
  return {
    kind: "production",
    createAccountParty: fail,
    findAccountParty: fail,
    createFamilyAccount: fail,
    findFamilyAccount: fail,
    createGuardianRelationship: fail,
    findGuardianRelationship: fail,
    listActiveGuardianRelationshipsForMembership: fail,
    createAthleteMembership: fail,
    findAthleteMembership: fail,
    appendConsentEvent: fail,
    listConsentEventsForMembership: fail,
    createInvitation: fail,
    findInvitationByTokenHash: fail,
    findInvitationByIdempotencyKey: fail,
    updateInvitation: fail,
    createPrivacyRequest: fail,
    updatePrivacyRequest: fail,
    listPrivacyRequestsForMembership: fail,
    createOwnershipTransition: fail,
    updateOwnershipTransition: fail,
    appendSecurityAudit: fail,
  };
}
