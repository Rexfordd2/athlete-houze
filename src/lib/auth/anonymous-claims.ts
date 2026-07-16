import "server-only";

import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { defaultScopeForRelationship } from "./permission-scopes";
import {
  generateClaimToken,
  hashClaimToken,
  redactOwnershipAuditMetadata,
} from "./ownership-memory-store";
import type { OwnershipStore } from "./ownership-types";
import {
  OwnershipAuthorizationError,
  assertNotDemoAthleteOwnership,
  requireCurrentInternalUser,
} from "./internal-user";
import {
  canReadAthleteResource,
  canWriteAthleteResource,
} from "./athlete-authorization";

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

/**
 * Authenticated single-use claim of an anonymous recruiting session.
 * Atomic when the store provides transactions.
 */
export async function claimAnonymousAthleteBoard(
  store: OwnershipStore,
  input: {
    claimToken: string;
    recruitingSessionId: string;
    displayName?: string | null;
    gradYear?: number | string | null;
  },
): Promise<{
  athleteId: string;
  userId: string;
  sessionId: string;
  relationshipId: string;
}> {
  const rawToken = input.claimToken?.trim();
  const sessionId = input.recruitingSessionId?.trim();
  if (!rawToken || rawToken.length < 16 || !sessionId) {
    throw new ClaimValidationError("malformed");
  }

  const user = await requireCurrentInternalUser(store);
  const tokenHash = hashClaimToken(rawToken);

  const run = store.runInTransaction
    ? store.runInTransaction.bind(store)
    : async <T>(fn: (s: OwnershipStore) => Promise<T>) => fn(store);

  return run(async (tx) => {
    const claim = await tx.findClaimByTokenHash(tokenHash);
    if (!claim) {
      await tx.insertAudit({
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
      await tx.insertAudit({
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
      const secondUser = Boolean(claim.userId && claim.userId !== user.id);
      await tx.insertAudit({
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
      await tx.insertAudit({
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

    const athlete = await tx.insertAthlete({
      userId: user.id,
      displayName: displayName.slice(0, 120),
      gradYear,
    });

    const relationship = await tx.insertRelationship({
      athleteId: athlete.id,
      userId: user.id,
      relationshipType: "athlete_self",
      permissionScope: defaultScopeForRelationship("athlete_self"),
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
      throw new ClaimValidationError("replay");
    }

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
  const linked = await store.findRecruitingSessionAthleteId(sessionId);
  if (!linked) return null;

  // UUID owned athlete
  const uuidLike =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidLike.test(linked)) {
    return null;
  }

  try {
    assertNotDemoAthleteOwnership(linked);
  } catch {
    return null;
  }

  const rel = await store.findActiveRelationship(userId, linked);
  if (!rel) return null;
  return linked;
}

export async function requireOwnedSessionAccess(
  store: OwnershipStore,
  sessionId: string,
  mode: "read" | "write" = "read",
): Promise<{ userId: string; athleteId: string }> {
  const user = await requireCurrentInternalUser(store);
  const athleteId = await resolveOwnedAthleteIdForSession(
    store,
    sessionId,
    user.id,
  );
  if (!athleteId) {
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

  const rel = await store.findActiveRelationship(user.id, athleteId);
  if (!rel) throw new OwnershipAuthorizationError();

  const resource = "recruiting_board";
  const ok =
    mode === "read"
      ? canReadAthleteResource(rel, resource)
      : canWriteAthleteResource(rel, resource);
  if (!ok) throw new OwnershipAuthorizationError();

  return { userId: user.id, athleteId };
}
