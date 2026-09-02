import "server-only";

import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { AuthenticationRequiredError } from "./identity";
import { readRecruitingBoardClaimHeader } from "./claim-header";
import {
  ClaimValidationError,
  requireOwnedSessionAccess,
} from "./anonymous-claims";
import {
  OwnershipAuthorizationError,
  assertNotDemoAthleteOwnership,
} from "./internal-user";
import { hashClaimToken } from "./ownership-memory-store";
import { getOwnershipStore } from "./ownership-store";
import { isOwnedAthleteUuid } from "./owned-athlete-id";

export type AuthorizedBoardSession = {
  userId: string;
  athleteId: string;
  via: "ownership" | "claim";
};

function isOwnershipDenial(error: unknown): boolean {
  return (
    error instanceof OwnershipAuthorizationError ||
    (error instanceof Error && error.name === "OwnershipAuthorizationError")
  );
}

function isAuthRequired(error: unknown): boolean {
  return (
    error instanceof AuthenticationRequiredError ||
    (error instanceof Error && error.name === "AuthenticationRequiredError")
  );
}

async function authorizeClaimForSession(
  sessionId: string,
  claimToken: string,
): Promise<AuthorizedBoardSession> {
  const store = getOwnershipStore();
  const claim = await store.findClaimByTokenHash(hashClaimToken(claimToken));
  if (!claim) {
    throw new ClaimValidationError("not_found");
  }
  if (claim.recruitingSessionId !== sessionId) {
    throw new ClaimValidationError("session_mismatch");
  }
  if (claim.expiresAt.getTime() <= Date.now()) {
    throw new ClaimValidationError("expired");
  }
  if (claim.status === "invalidated" || claim.status === "expired") {
    throw new ClaimValidationError("expired");
  }
  if (claim.status !== "open" && claim.status !== "claimed") {
    throw new ClaimValidationError("replay");
  }

  const linked = await store.findRecruitingSessionAthleteId(sessionId);
  const athleteId =
    (claim.athleteId && isOwnedAthleteUuid(claim.athleteId)
      ? claim.athleteId
      : null) ??
    (linked && isOwnedAthleteUuid(linked) ? linked : null) ??
    claim.anonymousAthleteKey;

  if (!athleteId || athleteId === DEMO_ATHLETE_ID) {
    throw new OwnershipAuthorizationError();
  }
  try {
    assertNotDemoAthleteOwnership(athleteId);
  } catch {
    throw new OwnershipAuthorizationError();
  }

  return {
    userId: claim.userId ?? "",
    athleteId,
    via: "claim",
  };
}

/**
 * Shared Recruiting Board authorization.
 * Authenticated ownership wins. A valid claim header may authorize the
 * session that issued it. Unauthorized callers still get existence-hiding 404.
 */
export async function authorizeRecruitingBoardSession(
  sessionId: string,
  mode: "read" | "write",
  request?: Request,
): Promise<AuthorizedBoardSession> {
  const store = getOwnershipStore();
  const claimToken = request ? readRecruitingBoardClaimHeader(request) : null;

  try {
    const owned = await requireOwnedSessionAccess(store, sessionId, mode);
    return { ...owned, via: "ownership" };
  } catch (error) {
    if (isAuthRequired(error)) {
      if (claimToken) {
        try {
          return await authorizeClaimForSession(sessionId, claimToken);
        } catch (claimError) {
          if (claimError instanceof ClaimValidationError) {
            throw new OwnershipAuthorizationError();
          }
          throw claimError;
        }
      }
      throw error;
    }
    if (!isOwnershipDenial(error)) {
      throw error;
    }
  }

  if (claimToken) {
    try {
      return await authorizeClaimForSession(sessionId, claimToken);
    } catch (claimError) {
      if (claimError instanceof ClaimValidationError) {
        throw new OwnershipAuthorizationError();
      }
      throw claimError;
    }
  }

  throw new OwnershipAuthorizationError();
}
