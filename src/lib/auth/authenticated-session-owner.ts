import "server-only";

import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { recruitingBoardSessions } from "@/db/schema/recruiting-board";
import { withSchemaReadiness } from "@/lib/db/schema-readiness";
import { getRecruitingSessionStore } from "@/lib/recruiting-board/get-session-store";
import { getOwnershipStore } from "./ownership-store";
import { getOrCreateAuthenticatedUser } from "./internal-user";
import { AuthenticationRequiredError } from "@/lib/auth/identity";
import { AccountDisabledError } from "@/lib/auth/internal-user";

export async function findAuthenticatedOwnerUserId(
  sessionId: string,
): Promise<string | null> {
  try {
    const fromColumn = await withSchemaReadiness(async () => {
      const db = getDb();
      const [row] = await db
        .select({
          authenticatedOwnerUserId: recruitingBoardSessions.authenticatedOwnerUserId,
        })
        .from(recruitingBoardSessions)
        .where(eq(recruitingBoardSessions.id, sessionId))
        .limit(1);
      return row?.authenticatedOwnerUserId ?? null;
    }, "authenticatedBoardOwner.lookup");
    if (fromColumn) return fromColumn;
  } catch {
    // JSON session store and pre-migration databases fall through.
  }
  const session = await getRecruitingSessionStore().loadSession(sessionId);
  return session?.authenticatedOwnerUserId ?? null;
}

export async function findLatestSessionIdForAuthenticatedOwner(
  userId: string,
): Promise<string | null> {
  try {
    const fromColumn = await withSchemaReadiness(async () => {
      const db = getDb();
      const [row] = await db
        .select({ id: recruitingBoardSessions.id })
        .from(recruitingBoardSessions)
        .where(eq(recruitingBoardSessions.authenticatedOwnerUserId, userId))
        .orderBy(desc(recruitingBoardSessions.updatedAt))
        .limit(1);
      return row?.id ?? null;
    }, "authenticatedBoardOwner.latest");
    if (fromColumn) return fromColumn;
  } catch {
    // JSON session store and pre-migration databases fall through.
  }
  const recent = await getRecruitingSessionStore().listRecentSessions({
    authenticatedOwnerUserId: userId,
    limit: 1,
  });
  return recent[0]?.id ?? null;
}

/**
 * Latest recruiting session for a specific athlete, regardless of who created
 * it. A parent who did not originally build the board still reaches the
 * athlete's existing session; first-paint authorization decides whether they
 * may read it.
 */
export async function findLatestSessionIdForAthlete(
  athleteId: string,
): Promise<string | null> {
  try {
    const fromColumn = await withSchemaReadiness(async () => {
      const db = getDb();
      const [row] = await db
        .select({ id: recruitingBoardSessions.id })
        .from(recruitingBoardSessions)
        .where(eq(recruitingBoardSessions.athleteId, athleteId))
        .orderBy(desc(recruitingBoardSessions.updatedAt))
        .limit(1);
      return row?.id ?? null;
    }, "authenticatedBoardOwner.latestForAthlete");
    if (fromColumn) return fromColumn;
  } catch {
    // JSON session store and pre-migration databases fall through.
  }
  const recent = await getRecruitingSessionStore().listRecentSessions({
    athleteId,
    limit: 1,
  });
  return recent[0]?.id ?? null;
}

export async function resolveSignedInUserId(): Promise<string | null> {
  try {
    const user = await getOrCreateAuthenticatedUser(getOwnershipStore());
    return user.id;
  } catch (error) {
    if (
      error instanceof AuthenticationRequiredError ||
      error instanceof AccountDisabledError
    ) {
      return null;
    }
    throw error;
  }
}
