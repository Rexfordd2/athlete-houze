/**
 * In-memory guardian-account repository for deterministic tests.
 *
 * This is NOT production persistence. Do not wire it into production request
 * paths as a silent fallback.
 */

import {
  assertConsentEventImmutable,
  freezeConsentEvent,
} from "./consent-ledger";
import type { GuardianAccountRepository } from "./repository";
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

export function createMemoryGuardianAccountRepository(): GuardianAccountRepository {
  const parties = new Map<OpaqueId, AccountParty>();
  const families = new Map<OpaqueId, FamilyAccount>();
  const relationships = new Map<OpaqueId, GuardianRelationship>();
  const memberships = new Map<OpaqueId, AthleteMembership>();
  const consentEvents: ConsentEvent[] = [];
  const invitations = new Map<OpaqueId, GuardianInvitation>();
  const invitationsByHash = new Map<string, OpaqueId>();
  const invitationsByIdempotency = new Map<string, OpaqueId>();
  const privacyRequests = new Map<OpaqueId, PrivacyRequest>();
  const transitions = new Map<OpaqueId, OwnershipTransition>();
  const audits: SecurityAuditEvent[] = [];

  const repo: GuardianAccountRepository = {
    kind: "memory",

    async createAccountParty(party) {
      parties.set(party.id, { ...party });
      return { ...party };
    },
    async findAccountParty(id) {
      const row = parties.get(id);
      return row ? { ...row } : null;
    },

    async createFamilyAccount(account) {
      families.set(account.id, { ...account });
      return { ...account };
    },
    async findFamilyAccount(id) {
      const row = families.get(id);
      return row ? { ...row } : null;
    },

    async createGuardianRelationship(relationship) {
      relationships.set(relationship.id, {
        ...relationship,
        assuranceStatuses: [...relationship.assuranceStatuses],
      });
      return {
        ...relationship,
        assuranceStatuses: [...relationship.assuranceStatuses],
      };
    },
    async findGuardianRelationship(id) {
      const row = relationships.get(id);
      return row
        ? { ...row, assuranceStatuses: [...row.assuranceStatuses] }
        : null;
    },
    async listActiveGuardianRelationshipsForMembership(membershipId) {
      return [...relationships.values()]
        .filter(
          (r) =>
            r.athleteMembershipId === membershipId && r.status === "active",
        )
        .map((r) => ({ ...r, assuranceStatuses: [...r.assuranceStatuses] }));
    },

    async createAthleteMembership(membership) {
      memberships.set(membership.id, { ...membership });
      return { ...membership };
    },
    async findAthleteMembership(id) {
      const row = memberships.get(id);
      return row ? { ...row } : null;
    },

    async appendConsentEvent(event) {
      const frozen = freezeConsentEvent(event);
      consentEvents.push(frozen as ConsentEvent);
      return { ...frozen, legalDocuments: frozen.legalDocuments.map((d) => ({ ...d })), documentContentHashes: [...frozen.documentContentHashes] };
    },
    async listConsentEventsForMembership(membershipId) {
      return consentEvents
        .filter((e) => e.subjectMembershipId === membershipId)
        .map((e) => ({
          ...e,
          legalDocuments: e.legalDocuments.map((d) => ({ ...d })),
          documentContentHashes: [...e.documentContentHashes],
        }));
    },

    async createInvitation(invitation) {
      if (invitationsByIdempotency.has(invitation.deliveryIdempotencyKey)) {
        const existingId = invitationsByIdempotency.get(
          invitation.deliveryIdempotencyKey,
        )!;
        const existing = invitations.get(existingId)!;
        return { ...existing };
      }
      invitations.set(invitation.id, { ...invitation });
      invitationsByHash.set(invitation.tokenHash, invitation.id);
      invitationsByIdempotency.set(
        invitation.deliveryIdempotencyKey,
        invitation.id,
      );
      return { ...invitation };
    },
    async findInvitationByTokenHash(tokenHash) {
      const id = invitationsByHash.get(tokenHash);
      if (!id) return null;
      const row = invitations.get(id);
      return row ? { ...row } : null;
    },
    async findInvitationByIdempotencyKey(key) {
      const id = invitationsByIdempotency.get(key);
      if (!id) return null;
      const row = invitations.get(id);
      return row ? { ...row } : null;
    },
    async updateInvitation(invitation) {
      invitations.set(invitation.id, { ...invitation });
      invitationsByHash.set(invitation.tokenHash, invitation.id);
      return { ...invitation };
    },

    async createPrivacyRequest(request) {
      privacyRequests.set(request.id, { ...request });
      return { ...request };
    },
    async updatePrivacyRequest(request) {
      privacyRequests.set(request.id, { ...request });
      return { ...request };
    },
    async listPrivacyRequestsForMembership(membershipId) {
      return [...privacyRequests.values()]
        .filter((r) => r.subjectMembershipId === membershipId)
        .map((r) => ({ ...r }));
    },

    async createOwnershipTransition(transition) {
      transitions.set(transition.id, { ...transition });
      return { ...transition };
    },
    async updateOwnershipTransition(transition) {
      transitions.set(transition.id, { ...transition });
      return { ...transition };
    },

    async appendSecurityAudit(event) {
      audits.push({ ...event, metadata: { ...event.metadata } });
      return { ...event, metadata: { ...event.metadata } };
    },
  };

  // Expose immutability guard for tests via weak map on the function object.
  (repo as GuardianAccountRepository & {
    __tryMutateConsentEvent?: (
      id: OpaqueId,
      patch: Partial<ConsentEvent>,
    ) => { ok: false; reason: string };
  }).__tryMutateConsentEvent = (id, patch) => {
    const existing = consentEvents.find((e) => e.id === id);
    if (!existing) return { ok: false, reason: "not_found" };
    const candidate = { ...existing, ...patch } as ConsentEvent;
    return assertConsentEventImmutable(existing, candidate) as {
      ok: false;
      reason: string;
    };
  };

  return repo;
}

export function isMemoryRepository(
  repo: GuardianAccountRepository,
): boolean {
  return repo.kind === "memory";
}
