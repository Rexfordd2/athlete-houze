import "server-only";

import { getOwnershipStore } from "@/lib/auth";
import { requireApiOwnedSession } from "@/lib/auth/api-guards";
import {
  requireAthleteWriteAccess,
  requireSupportRole,
} from "@/lib/auth/athlete-authorization";

/**
 * Athlete-authored Message Studio mutations. Parents may review; they cannot
 * write outreach drafts. Existence-hiding 404 if the caller lacks the scope.
 */
export async function requireStudioAuthor(
  sessionId: string,
  request: Request,
) {
  const access = await requireApiOwnedSession(sessionId, "write", request);
  await requireAthleteWriteAccess(
    getOwnershipStore(),
    access.athleteId,
    "outreach_draft",
  );
  return access;
}

/** Linked guardian reviewing a youth-path draft. Read the board, never copy. */
export async function requireStudioParentReviewer(
  sessionId: string,
  request: Request,
) {
  const access = await requireApiOwnedSession(sessionId, "read", request);
  await requireSupportRole(
    getOwnershipStore(),
    access.athleteId,
    ["guardian"],
    "recruiting_board",
  );
  return access;
}
