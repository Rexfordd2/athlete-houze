/**
 * Immutable consent ledger helpers.
 *
 * Consent history is append-only. Corrections create new events. Authorization
 * must derive current status from the ledger — never from a client boolean.
 */

import { randomUUID } from "node:crypto";
import type {
  ConsentEvent,
  ConsentEventType,
  ConsentGrant,
  ConsentScope,
  LegalDocumentReference,
  OpaqueId,
} from "./types";

export type AppendConsentEventInput = {
  familyAccountId: OpaqueId | null;
  actorPartyId: OpaqueId;
  subjectMembershipId: OpaqueId;
  scope: ConsentScope;
  eventType: ConsentEventType;
  legalDocuments: LegalDocumentReference[];
  applicationReleaseSha?: string | null;
  reasonCode?: string | null;
  previousEventId?: OpaqueId | null;
  eventTimestamp?: string;
  /** Optional deterministic id for tests. */
  id?: OpaqueId;
};

export function createConsentEvent(input: AppendConsentEventInput): ConsentEvent {
  return {
    id: input.id ?? randomUUID(),
    familyAccountId: input.familyAccountId,
    actorPartyId: input.actorPartyId,
    subjectMembershipId: input.subjectMembershipId,
    scope: input.scope,
    eventType: input.eventType,
    legalDocuments: input.legalDocuments.map((doc) => ({ ...doc })),
    documentContentHashes: input.legalDocuments.map((doc) => doc.contentHash),
    eventTimestamp: input.eventTimestamp ?? new Date().toISOString(),
    applicationReleaseSha: input.applicationReleaseSha ?? null,
    reasonCode: input.reasonCode ?? null,
    previousEventId: input.previousEventId ?? null,
  };
}

/** Freeze-style copy — callers must not mutate ledger events in place. */
export function freezeConsentEvent(event: ConsentEvent): ConsentEvent {
  return {
    ...event,
    legalDocuments: event.legalDocuments.map((d) => ({ ...d })),
    documentContentHashes: [...event.documentContentHashes],
  };
}

export function assertConsentEventImmutable(
  original: ConsentEvent,
  candidate: ConsentEvent,
): { ok: true } | { ok: false; reason: string } {
  if (original.id !== candidate.id) {
    return { ok: false, reason: "Consent event id cannot be reassigned." };
  }
  const keys: (keyof ConsentEvent)[] = [
    "familyAccountId",
    "actorPartyId",
    "subjectMembershipId",
    "scope",
    "eventType",
    "eventTimestamp",
    "applicationReleaseSha",
    "reasonCode",
    "previousEventId",
  ];
  for (const key of keys) {
    if (original[key] !== candidate[key]) {
      return { ok: false, reason: `Consent event field "${key}" is immutable.` };
    }
  }
  if (JSON.stringify(original.legalDocuments) !== JSON.stringify(candidate.legalDocuments)) {
    return { ok: false, reason: "Consent event legal documents are immutable." };
  }
  if (
    JSON.stringify(original.documentContentHashes) !==
    JSON.stringify(candidate.documentContentHashes)
  ) {
    return { ok: false, reason: "Consent event content hashes are immutable." };
  }
  return { ok: true };
}

/**
 * Derive grant status from the ledger for a membership + scope.
 * Newest event wins; unknown history → none.
 */
export function deriveConsentGrantFromLedger(input: {
  events: readonly ConsentEvent[];
  familyAccountId: OpaqueId | null;
  subjectMembershipId: OpaqueId;
  scope: ConsentScope;
}): ConsentGrant {
  const relevant = input.events
    .filter(
      (e) =>
        e.subjectMembershipId === input.subjectMembershipId &&
        e.scope === input.scope,
    )
    .slice()
    .sort((a, b) => a.eventTimestamp.localeCompare(b.eventTimestamp));

  const latest = relevant[relevant.length - 1] ?? null;
  const now = new Date().toISOString();

  if (!latest) {
    return {
      id: `grant-${input.subjectMembershipId}-${input.scope}`,
      familyAccountId: input.familyAccountId,
      subjectMembershipId: input.subjectMembershipId,
      scope: input.scope,
      status: "none",
      legalDocuments: [],
      acceptedEventId: null,
      revokedEventId: null,
      updatedAt: now,
    };
  }

  let status: ConsentGrant["status"] = "none";
  if (latest.eventType === "accepted") status = "active";
  else if (latest.eventType === "revoked") status = "revoked";
  else if (latest.eventType === "expired") status = "expired";
  else if (latest.eventType === "declined") status = "declined";
  else status = "none";

  const accepted = [...relevant].reverse().find((e) => e.eventType === "accepted");
  const revoked = [...relevant].reverse().find((e) => e.eventType === "revoked");

  return {
    id: `grant-${input.subjectMembershipId}-${input.scope}`,
    familyAccountId: input.familyAccountId,
    subjectMembershipId: input.subjectMembershipId,
    scope: input.scope,
    status,
    legalDocuments: latest.legalDocuments.map((d) => ({ ...d })),
    acceptedEventId: accepted?.id ?? null,
    revokedEventId: revoked?.id ?? null,
    updatedAt: latest.eventTimestamp,
  };
}

/** Client-supplied consent booleans are never authorization proof. */
export function rejectClientConsentProof(input: {
  clientConsentAccepted?: boolean;
  clientGuardianApproved?: boolean;
}): { ok: false; reason: string } | { ok: true } {
  if (
    typeof input.clientConsentAccepted === "boolean" ||
    typeof input.clientGuardianApproved === "boolean"
  ) {
    return {
      ok: false,
      reason:
        "Client-supplied consent or ownership booleans are not authorization proof. Status is derived from the server consent ledger.",
    };
  }
  return { ok: true };
}
