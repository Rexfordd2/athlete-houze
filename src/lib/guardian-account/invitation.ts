/**
 * Guardian invitation tokens — random, single-use, expiring, hashed at rest.
 *
 * Email verification establishes control of an email address only. Never claim
 * legal-guardian identity verification without an approved assurance provider.
 */

import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { isGuardianInvitesEnabled } from "./feature-flags";
import {
  ASSURANCE_LABELS,
  INVITATION_EMAIL_SUBJECT,
  defaultGuardianAssuranceAfterAttestation,
  invitationSubjectContainsAthleteData,
} from "./notices";
import type {
  GuardianInvitation,
  OpaqueId,
} from "./types";

export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export {
  ASSURANCE_LABELS,
  INVITATION_EMAIL_SUBJECT,
  defaultGuardianAssuranceAfterAttestation,
  invitationSubjectContainsAthleteData,
};

export function generateInvitationToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashInvitationToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function invitationTokensEqual(aHash: string, bHash: string): boolean {
  const a = Buffer.from(aHash, "utf8");
  const b = Buffer.from(bHash, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export type IssueInvitationInput = {
  familyAccountId: OpaqueId;
  issuedByPartyId: OpaqueId;
  athleteMembershipId: OpaqueId;
  deliveryIdempotencyKey: string;
  now?: Date;
  ttlMs?: number;
};

export type IssuedInvitation = {
  invitation: GuardianInvitation;
  /** Raw token returned once — never log or persist. */
  rawToken: string;
};

export function issueGuardianInvitation(
  input: IssueInvitationInput,
): IssuedInvitation {
  const now = input.now ?? new Date();
  const rawToken = generateInvitationToken();
  const invitation: GuardianInvitation = {
    id: randomUUID(),
    familyAccountId: input.familyAccountId,
    issuedByPartyId: input.issuedByPartyId,
    athleteMembershipId: input.athleteMembershipId,
    tokenHash: hashInvitationToken(rawToken),
    status: "open",
    expiresAt: new Date(now.getTime() + (input.ttlMs ?? INVITATION_TTL_MS)).toISOString(),
    acceptedAt: null,
    deliveryIdempotencyKey: input.deliveryIdempotencyKey,
    createdAt: now.toISOString(),
  };
  return { invitation, rawToken };
}

export type ConsumeInvitationResult =
  | { ok: true; invitation: GuardianInvitation }
  | {
      ok: false;
      reason: "not_found" | "expired" | "already_used" | "revoked" | "flag_disabled";
    };

export function evaluateInvitationConsumption(input: {
  invitation: GuardianInvitation | null;
  rawToken: string;
  now?: Date;
  env?: Record<string, string | undefined>;
}): ConsumeInvitationResult {
  if (!isGuardianInvitesEnabled(input.env ?? process.env)) {
    return { ok: false, reason: "flag_disabled" };
  }
  const invitation = input.invitation;
  if (!invitation) return { ok: false, reason: "not_found" };

  const presentedHash = hashInvitationToken(input.rawToken);
  if (!invitationTokensEqual(invitation.tokenHash, presentedHash)) {
    return { ok: false, reason: "not_found" };
  }

  if (invitation.status === "revoked") return { ok: false, reason: "revoked" };
  if (
    invitation.status === "accepted" ||
    invitation.status === "consumed"
  ) {
    return { ok: false, reason: "already_used" };
  }

  const now = input.now ?? new Date();
  if (
    invitation.status === "expired" ||
    Date.parse(invitation.expiresAt) <= now.getTime()
  ) {
    return { ok: false, reason: "expired" };
  }

  return {
    ok: true,
    invitation: {
      ...invitation,
      status: "consumed",
      acceptedAt: now.toISOString(),
    },
  };
}

/** Subject lines must never include athlete name, age, school, or position. */
export function buildInvitationEmailSubject(): string {
  return INVITATION_EMAIL_SUBJECT;
}

export function describeAssuranceStatuses(
  statuses: readonly import("./types").AssuranceStatus[],
): string[] {
  return statuses.map((s) => ASSURANCE_LABELS[s]);
}
