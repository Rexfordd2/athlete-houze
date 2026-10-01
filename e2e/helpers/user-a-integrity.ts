/**
 * Redacted integrity snapshots for User A Pass 1–3 (User B denial harness).
 * Never logs emails, full IDs, tokens, or school names.
 */
import { createHash, randomUUID } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { loadPreviewEnv } from "../../src/lib/deployment/load-preview-env";
import { __resetDbClientForTests, getDb } from "../../src/db/client";
import {
  anonymousAthleteClaims,
  athleteUserRelationships,
} from "../../src/db/schema/ownership";
import {
  recruitingBoardDrafts,
  recruitingBoardSessions,
  recruitingBoardTargets,
} from "../../src/db/schema/recruiting-board";
import {
  PASS1_PREFIXES,
  PASS2_PREFIXES,
  PASS3_PREFIXES,
} from "./three-pass-isolation";

function prefix(id: string | null | undefined): string {
  return (id || "").slice(0, 8);
}

export type UserAIntegritySnapshot = {
  claimPrefix: string;
  userPrefix: string;
  athletePrefix: string;
  sessionPrefix: string;
  jobPrefix: string;
  sessionStatus: string;
  best25: number;
  totalTargets: number;
  draftCount: number;
  orderHash: string;
  claimedAtIso: string;
  sessionUpdatedAtIso: string;
  /** Private — never log. */
  sessionId: string;
  athleteId: string;
  userId: string;
};

async function loadPassIntegrity(expected: {
  claim: string;
  user: string;
  athlete: string;
  session: string;
  job: string;
}): Promise<UserAIntegritySnapshot | null> {
  loadPreviewEnv({ override: true });
  process.env.CLOUDFLARE_WORKERS = "1";
  __resetDbClientForTests();
  const db = getDb();

  const rows = await db
    .select({
      claimId: anonymousAthleteClaims.id,
      userId: anonymousAthleteClaims.userId,
      athleteId: anonymousAthleteClaims.athleteId,
      sessionId: anonymousAthleteClaims.recruitingSessionId,
      claimedAt: anonymousAthleteClaims.claimedAt,
      status: recruitingBoardSessions.status,
      externalJobId: recruitingBoardSessions.externalJobId,
      updatedAt: recruitingBoardSessions.updatedAt,
    })
    .from(anonymousAthleteClaims)
    .innerJoin(
      recruitingBoardSessions,
      eq(
        recruitingBoardSessions.id,
        anonymousAthleteClaims.recruitingSessionId,
      ),
    )
    .where(eq(anonymousAthleteClaims.status, "claimed"))
    .orderBy(desc(anonymousAthleteClaims.claimedAt))
    .limit(80);

  for (const row of rows) {
    if (
      prefix(row.claimId) !== expected.claim ||
      prefix(row.userId) !== expected.user ||
      prefix(row.athleteId) !== expected.athlete ||
      prefix(row.sessionId) !== expected.session ||
      prefix(row.externalJobId) !== expected.job
    ) {
      continue;
    }

    const sessionId = String(row.sessionId);
    const [best] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(recruitingBoardTargets)
      .where(
        and(
          eq(recruitingBoardTargets.sessionId, sessionId),
          eq(recruitingBoardTargets.boardType, "best_25"),
        ),
      );
    const [total] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(recruitingBoardTargets)
      .where(eq(recruitingBoardTargets.sessionId, sessionId));
    const [drafts] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(recruitingBoardDrafts)
      .where(eq(recruitingBoardDrafts.sessionId, sessionId));

    const targets = await db
      .select({
        rank: recruitingBoardTargets.rank,
        boardType: recruitingBoardTargets.boardType,
        id: recruitingBoardTargets.id,
      })
      .from(recruitingBoardTargets)
      .where(eq(recruitingBoardTargets.sessionId, sessionId))
      .orderBy(recruitingBoardTargets.rank);

    const orderMaterial = targets
      .map((t) => `${t.boardType}:${t.rank}:${String(t.id).slice(0, 8)}`)
      .join("|");
    const orderHash = createHash("sha256")
      .update(orderMaterial)
      .digest("hex")
      .slice(0, 16);

    return {
      claimPrefix: prefix(row.claimId),
      userPrefix: prefix(row.userId),
      athletePrefix: prefix(row.athleteId),
      sessionPrefix: prefix(row.sessionId),
      jobPrefix: prefix(row.externalJobId),
      sessionStatus: String(row.status),
      best25: Number(best?.n ?? 0),
      totalTargets: Number(total?.n ?? 0),
      draftCount: Number(drafts?.n ?? 0),
      orderHash,
      claimedAtIso: row.claimedAt
        ? new Date(row.claimedAt).toISOString()
        : "",
      sessionUpdatedAtIso: row.updatedAt
        ? new Date(row.updatedAt).toISOString()
        : "",
      sessionId,
      athleteId: String(row.athleteId),
      userId: String(row.userId),
    };
  }
  return null;
}

export async function loadAllThreeUserAPasses(): Promise<{
  pass1: UserAIntegritySnapshot | null;
  pass2: UserAIntegritySnapshot | null;
  pass3: UserAIntegritySnapshot | null;
}> {
  return {
    pass1: await loadPassIntegrity(PASS1_PREFIXES),
    pass2: await loadPassIntegrity(PASS2_PREFIXES),
    pass3: await loadPassIntegrity(PASS3_PREFIXES),
  };
}

export function snapshotsEqual(
  before: UserAIntegritySnapshot,
  after: UserAIntegritySnapshot,
): boolean {
  return (
    before.userPrefix === after.userPrefix &&
    before.athletePrefix === after.athletePrefix &&
    before.sessionPrefix === after.sessionPrefix &&
    before.jobPrefix === after.jobPrefix &&
    before.sessionStatus === after.sessionStatus &&
    before.best25 === after.best25 &&
    before.totalTargets === after.totalTargets &&
    before.draftCount === after.draftCount &&
    before.orderHash === after.orderHash &&
    before.claimedAtIso === after.claimedAtIso &&
    before.sessionUpdatedAtIso === after.sessionUpdatedAtIso
  );
}

/** Whether any active relationship links userId → any of the User A athlete ids. */
export async function userHasRelationshipToAthletes(
  userId: string,
  athleteIds: string[],
): Promise<boolean> {
  if (!userId || athleteIds.length === 0) return false;
  loadPreviewEnv({ override: true });
  process.env.CLOUDFLARE_WORKERS = "1";
  __resetDbClientForTests();
  const db = getDb();
  for (const athleteId of athleteIds) {
    const [row] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(athleteUserRelationships)
      .where(
        and(
          eq(athleteUserRelationships.userId, userId),
          eq(athleteUserRelationships.athleteId, athleteId),
          eq(athleteUserRelationships.status, "active"),
        ),
      )
      .limit(1);
    if (Number(row?.n ?? 0) > 0) return true;
  }
  return false;
}

export async function countActiveSelfForUser(userId: string): Promise<number> {
  loadPreviewEnv({ override: true });
  process.env.CLOUDFLARE_WORKERS = "1";
  __resetDbClientForTests();
  const db = getDb();
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(athleteUserRelationships)
    .where(
      and(
        eq(athleteUserRelationships.userId, userId),
        eq(athleteUserRelationships.relationshipType, "athlete_self"),
        eq(athleteUserRelationships.status, "active"),
      ),
    );
  return Number(row?.n ?? 0);
}

export async function resolveInternalUserIdByClerkEmail(
  email: string,
): Promise<string | null> {
  // Map via Clerk subject → users table without logging values.
  const { createClerkClient } = await import("@clerk/backend");
  const { users } = await import("../../src/db/schema/core");

  loadPreviewEnv({ override: true });
  process.env.CLOUDFLARE_WORKERS = "1";
  __resetDbClientForTests();

  const secret =
    process.env.CLERK_SECRET_KEY?.trim() ||
    (() => {
      loadPreviewEnv({ override: false });
      return process.env.CLERK_SECRET_KEY?.trim();
    })();
  if (!secret) throw new Error("CLERK_SECRET_KEY unavailable");

  const clerk = createClerkClient({ secretKey: secret });
  const found = await clerk.users.getUserList({
    emailAddress: [email],
    limit: 1,
  });
  const clerkUser = found.data[0];
  if (!clerkUser) return null;

  const db = getDb();
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.clerkSubject, clerkUser.id))
    .limit(1);
  return row?.id ?? null;
}

export function randomValidSessionId(): string {
  return randomUUID();
}

export function malformedSessionSelector(): string {
  return "not-a-uuid";
}
