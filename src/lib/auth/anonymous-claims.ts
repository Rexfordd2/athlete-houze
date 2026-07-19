import "server-only";

import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { defaultScopeForRelationship } from "./permission-scopes";
import {
  generateClaimToken,
  hashClaimToken,
  redactOwnershipAuditMetadata,
} from "./ownership-memory-store";
import type { InternalUserRecord, OwnershipStore } from "./ownership-types";
import {
  OwnershipAuthorizationError,
  assertNotDemoAthleteOwnership,
  requireCurrentInternalUser,
} from "./internal-user";
import {
  canReadAthleteResource,
  canWriteAthleteResource,
} from "./athlete-authorization";
import { isOwnedAthleteUuid } from "./owned-athlete-id";
import {
  InvalidRecruitingSessionIdError,
  isRecruitingSessionIdFormat,
} from "@/lib/recruiting-board/session-id";

export const CLAIM_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export class ClaimValidationError extends Error {
  readonly status = 400 as const;
  readonly code:
    | "malformed"
    | "expired"
    | "replay"
    | "second_user"
    | "session_mismatch"
    | "not_found"
    | "demo_blocked";

  constructor(
    code: ClaimValidationError["code"],
    message = "Invalid claim",
  ) {
    super(message);
    this.name = "ClaimValidationError";
    this.code = code;
  }
}

export async function createAnonymousAthleteClaim(
  store: OwnershipStore,
  input: {
    recruitingSessionId: string;
    anonymousAthleteKey: string;
    ttlMs?: number;
  },
): Promise<{ claimToken: string; claimId: string; expiresAt: Date }> {
  if (
    input.anonymousAthleteKey === DEMO_ATHLETE_ID ||
    input.anonymousAthleteKey.startsWith("00000000-0000-4000-8000-")
  ) {
    throw new ClaimValidationError(
      "demo_blocked",
      "Demo athlete cannot be claimed for private ownership",
    );
  }

  const claimToken = generateClaimToken();
  const expiresAt = new Date(Date.now() + (input.ttlMs ?? CLAIM_TTL_MS));
  const claim = await store.insertClaim({
    claimTokenHash: hashClaimToken(claimToken),
    recruitingSessionId: input.recruitingSessionId,
    anonymousAthleteKey: input.anonymousAthleteKey,
    expiresAt,
    metadata: { source: "recruiting_board_build" },
  });

  return { claimToken, claimId: claim.id, expiresAt };
}

function parseGradYear(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return Math.trunc(raw);
  if (typeof raw === "string" && /^\d{4}$/.test(raw)) return Number(raw);
  return new Date().getFullYear() + 1;
}

async function bestEffortAudit(
  store: OwnershipStore,
  input: Parameters<OwnershipStore["insertAudit"]>[0],
): Promise<void> {
  try {
    await store.insertAudit(input);
  } catch {
    // Audits must not fail ownership after claim mutation or on soft paths.
  }
}

async function resolveAlreadyOwnedClaim(
  store: OwnershipStore,
  userId: string,
  sessionId: string,
  claim: {
    userId: string | null;
    athleteId: string | null;
    status: string;
  },
): Promise<{
  athleteId: string;
  userId: string;
  sessionId: string;
  relationshipId: string;
} | null> {
  if (claim.status !== "claimed") return null;
  if (!claim.userId || claim.userId !== userId || !claim.athleteId) return null;
  const rel = await store.findActiveRelationship(userId, claim.athleteId);
  if (!rel || rel.relationshipType !== "athlete_self") return null;
  const linked = await store.findRecruitingSessionAthleteId(sessionId);
  // Intake keys (web-athlete-*) may remain on the session row after claim if a
  // later saveSession overwrote the owned UUID — treat those as unlinked, not
  // as a conflicting owner.
  if (
    linked &&
    isOwnedAthleteUuid(linked) &&
    linked !== claim.athleteId
  ) {
    return null;
  }
  if (linked !== claim.athleteId) {
    await store.updateRecruitingSessionAthleteId(sessionId, claim.athleteId);
  }
  return {
    athleteId: claim.athleteId,
    userId,
    sessionId,
    relationshipId: rel.id,
  };
}

/**
 * Authenticated single-use claim of an anonymous recruiting session.
 * Atomic when the store provides transactions. On Neon HTTP (Workers), the
 * store locks and consumes the open claim with all required ownership writes
 * in one SQL statement. Same-user completion is idempotent for safe retries.
 */
export async function claimAnonymousAthleteBoard(
  store: OwnershipStore,
  input: {
    claimToken: string;
    recruitingSessionId: string;
    displayName?: string | null;
    gradYear?: number | string | null;
    /** Server-resolved Clerk identity; never accepted from an action payload. */
    verifiedUser?: InternalUserRecord;
  },
): Promise<{
  athleteId: string;
  userId: string;
  sessionId: string;
  relationshipId: string;
  alreadyOwned?: boolean;
}> {
  const rawToken = input.claimToken?.trim();
  const sessionId = input.recruitingSessionId?.trim();
  if (!rawToken || rawToken.length < 16 || !sessionId) {
    throw new ClaimValidationError("malformed");
  }

  const user = input.verifiedUser ?? (await requireCurrentInternalUser(store));
  const tokenHash = hashClaimToken(rawToken);

  const run = store.runInTransaction
    ? store.runInTransaction.bind(store)
    : async <T>(fn: (s: OwnershipStore) => Promise<T>) => fn(store);

  return run(async (tx) => {
    const claim = await tx.findClaimByTokenHash(tokenHash);
    if (!claim) {
      await bestEffortAudit(tx, {
        action: "claim_replay_rejected",
        actorUserId: user.id,
        entityType: "anonymous_claim",
        entityId: "unknown",
        summary: "Claim token not found",
        metadata: redactOwnershipAuditMetadata({ reason: "not_found" }),
      });
      throw new ClaimValidationError("not_found");
    }

    if (claim.recruitingSessionId !== sessionId) {
      await bestEffortAudit(tx, {
        action: "claim_replay_rejected",
        actorUserId: user.id,
        entityType: "anonymous_claim",
        entityId: claim.id,
        summary: "Session id mismatch",
        metadata: redactOwnershipAuditMetadata({ reason: "session_mismatch" }),
      });
      throw new ClaimValidationError("session_mismatch");
    }

    if (claim.status === "claimed") {
      const owned = await resolveAlreadyOwnedClaim(tx, user.id, sessionId, claim);
      if (owned) {
        return { ...owned, alreadyOwned: true };
      }
      const secondUser = Boolean(claim.userId && claim.userId !== user.id);
      await bestEffortAudit(tx, {
        action: "claim_replay_rejected",
        actorUserId: user.id,
        athleteId: claim.athleteId,
        entityType: "anonymous_claim",
        entityId: claim.id,
        summary: "Claim already used",
        metadata: redactOwnershipAuditMetadata({
          reason: secondUser ? "second_user" : "replay",
        }),
      });
      throw new ClaimValidationError(secondUser ? "second_user" : "replay");
    }

    if (claim.status !== "open") {
      throw new ClaimValidationError("replay");
    }

    if (claim.expiresAt.getTime() <= Date.now()) {
      await tx.markClaimInvalidated(claim.id);
      await bestEffortAudit(tx, {
        action: "claim_replay_rejected",
        actorUserId: user.id,
        entityType: "anonymous_claim",
        entityId: claim.id,
        summary: "Claim expired",
        metadata: redactOwnershipAuditMetadata({ reason: "expired" }),
      });
      throw new ClaimValidationError("expired");
    }

    assertNotDemoAthleteOwnership(claim.anonymousAthleteKey);
    if (claim.anonymousAthleteKey === DEMO_ATHLETE_ID) {
      throw new ClaimValidationError("demo_blocked");
    }

    const displayName =
      input.displayName?.trim() ||
      user.fullName?.trim() ||
      "Athlete";
    const gradYear = parseGradYear(input.gradYear);
    const permissionScope = defaultScopeForRelationship("athlete_self");

    if (tx.consumeOpenClaimWithOwnership) {
      const consumed = await tx.consumeOpenClaimWithOwnership({
        claimId: claim.id,
        userId: user.id,
        recruitingSessionId: sessionId,
        displayName: displayName.slice(0, 120),
        gradYear,
        permissionScope,
        claimedAt: new Date(),
      });
      if (consumed) {
        return {
          athleteId: consumed.athlete.id,
          userId: user.id,
          sessionId,
          relationshipId: consumed.relationship.id,
        };
      }

      // Another request may have won while this request waited on the row lock.
      const again = await tx.findClaimByTokenHash(tokenHash);
      if (again) {
        const owned = await resolveAlreadyOwnedClaim(
          tx,
          user.id,
          sessionId,
          again,
        );
        if (owned) {
          return { ...owned, alreadyOwned: true };
        }
      }
      throw new ClaimValidationError("replay");
    }

    const athlete = await tx.insertAthlete({
      userId: user.id,
      displayName: displayName.slice(0, 120),
      gradYear,
    });

    const relationship = await tx.insertRelationship({
      athleteId: athlete.id,
      userId: user.id,
      relationshipType: "athlete_self",
      permissionScope,
      status: "active",
      createdByUserId: user.id,
      acceptedAt: new Date(),
    });

    await tx.updateRecruitingSessionAthleteId(sessionId, athlete.id);

    const claimed = await tx.markClaimClaimed({
      claimId: claim.id,
      userId: user.id,
      athleteId: athlete.id,
      claimedAt: new Date(),
    });
    if (!claimed) {
      // Concurrent winner may have finished; return owned result for same user.
      const again = await tx.findClaimByTokenHash(tokenHash);
      if (again) {
        const owned = await resolveAlreadyOwnedClaim(
          tx,
          user.id,
          sessionId,
          again,
        );
        if (owned) {
          return { ...owned, alreadyOwned: true };
        }
      }
      throw new ClaimValidationError("replay");
    }

    // Transactional stores keep audits in the ownership transaction. The Neon
    // HTTP fast path above writes these audits in its single atomic statement.
    await tx.insertAudit({
      action: "athlete_ownership_created",
      actorUserId: user.id,
      athleteId: athlete.id,
      entityType: "athlete_user_relationship",
      entityId: relationship.id,
      summary: "athlete_self ownership created via claim",
      metadata: redactOwnershipAuditMetadata({
        relationshipType: "athlete_self",
      }),
    });
    await tx.insertAudit({
      action: "anonymous_claim_completed",
      actorUserId: user.id,
      athleteId: athlete.id,
      entityType: "anonymous_claim",
      entityId: claim.id,
      summary: "Anonymous recruiting session claimed",
      metadata: redactOwnershipAuditMetadata({
        sessionBound: true,
      }),
    });
    await tx.insertAudit({
      action: "relationship_granted",
      actorUserId: user.id,
      athleteId: athlete.id,
      entityType: "athlete_user_relationship",
      entityId: relationship.id,
      summary: "athlete_self granted",
      metadata: redactOwnershipAuditMetadata({
        relationshipType: "athlete_self",
      }),
    });

    return {
      athleteId: athlete.id,
      userId: user.id,
      sessionId,
      relationshipId: relationship.id,
    };
  });
}

/**
 * Resolve athlete id for a recruiting session — only after claim/ownership.
 * Unclaimed web-athlete-* sessions do not grant private access.
 */
export async function resolveOwnedAthleteIdForSession(
  store: OwnershipStore,
  sessionId: string,
  userId: string,
): Promise<string | null> {
  const resolved = await resolveOwnedAthleteAccessForSession(
    store,
    sessionId,
    userId,
  );
  return resolved?.athleteId ?? null;
}

/**
 * Same as resolveOwnedAthleteIdForSession but returns the relationship so
 * callers can reuse it for permission checks without a second Neon roundtrip.
 */
export async function resolveOwnedAthleteAccessForSession(
  store: OwnershipStore,
  sessionId: string,
  userId: string,
): Promise<{
  athleteId: string;
  relationship: NonNullable<
    Awaited<ReturnType<OwnershipStore["findActiveRelationship"]>>
  >;
} | null> {
  const linked = await store.findRecruitingSessionAthleteId(sessionId);
  if (!linked) return null;

  let athleteId = linked;
  if (!isOwnedAthleteUuid(linked)) {
    // Claim creates an owned UUID on the session; engine/session saves may
    // later rewrite athlete_id back to the intake web-athlete-* key. Resolve
    // via the claimed athlete and restore the session linkage so later saves
    // can preserve the owned UUID.
    const claim = await store.findClaimedBySessionId(sessionId);
    if (!claim?.athleteId || !isOwnedAthleteUuid(claim.athleteId)) {
      return null;
    }
    athleteId = claim.athleteId;
    await store.updateRecruitingSessionAthleteId(sessionId, athleteId);
  }

  try {
    assertNotDemoAthleteOwnership(athleteId);
  } catch {
    return null;
  }

  const rel = await store.findActiveRelationship(userId, athleteId);
  if (!rel) return null;
  return { athleteId, relationship: rel };
}

export async function requireOwnedSessionAccess(
  store: OwnershipStore,
  sessionId: string,
  mode: "read" | "write" = "read",
): Promise<{ userId: string; athleteId: string }> {
  if (!isRecruitingSessionIdFormat(sessionId)) {
    throw new InvalidRecruitingSessionIdError();
  }

  const user = await requireCurrentInternalUser(store);
  const resolved = await resolveOwnedAthleteAccessForSession(
    store,
    sessionId.trim(),
    user.id,
  );
  if (!resolved) {
    await store.insertAudit({
      action: "unauthorized_access_attempt",
      actorUserId: user.id,
      entityType: "recruiting_session",
      entityId: sessionId.slice(0, 36),
      summary: "Session access denied",
      metadata: redactOwnershipAuditMetadata({ category: "session_denied" }),
    });
    throw new OwnershipAuthorizationError();
  }

  const { athleteId, relationship: rel } = resolved;
  const resource = "recruiting_board";
  const ok =
    mode === "read"
      ? canReadAthleteResource(rel, resource)
      : canWriteAthleteResource(rel, resource);
  if (!ok) throw new OwnershipAuthorizationError();

  return { userId: user.id, athleteId };
}
