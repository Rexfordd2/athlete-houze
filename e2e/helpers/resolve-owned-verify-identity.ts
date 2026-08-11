/**
 * Read-only resolver for a reusable owned User A identity.
 * Never logs email, Clerk subject, user/athlete/session IDs, or tokens.
 * Returns values only to the calling test process.
 */
import { createClerkClient } from "@clerk/backend";
import { and, desc, eq, sql } from "drizzle-orm";
import { loadPreviewEnv } from "../../src/lib/deployment/load-preview-env";
import { __resetDbClientForTests, getDb } from "../../src/db/client";
import { DEMO_ATHLETE_ID } from "../../src/lib/constants";
import {
  anonymousAthleteClaims,
  athleteUserRelationships,
  ownershipAuditEvents,
} from "../../src/db/schema/ownership";
import {
  recruitingBoardSessions,
  recruitingBoardTargets,
} from "../../src/db/schema/recruiting-board";
import { athletes, users } from "../../src/db/schema/core";

export type ResolvedOwnedIdentity = {
  email: string;
  sessionId: string;
};

export type RedactedResolveResult =
  | { ok: true; reason: "resolved" }
  | { ok: false; reason: string };

export type DurabilitySnapshot = {
  activeSelfCount: number;
  claimedSessionsForUser: number;
  athleteCountForUser: number;
  demoLinked: boolean;
  auditRows: number;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function loadClerkSecret(): string {
  // Prefer testing credentials already loaded by Playwright dotenv; fall back
  // to preview env without printing values.
  const fromEnv = process.env.CLERK_SECRET_KEY?.trim();
  if (fromEnv) return fromEnv;
  loadPreviewEnv({ override: false });
  const secret = process.env.CLERK_SECRET_KEY?.trim();
  if (!secret) {
    throw new Error("CLERK_SECRET_KEY unavailable for private identity map");
  }
  return secret;
}

/** Map Clerk subject → real sign-in email (never logs values). */
export async function emailForClerkSubject(
  clerkSubject: string,
): Promise<string | null> {
  const clerk = createClerkClient({ secretKey: loadClerkSecret() });
  const user = await clerk.users.getUser(clerkSubject);
  const emails = user.emailAddresses
    .map((e) => e.emailAddress?.trim().toLowerCase())
    .filter((e): e is string => Boolean(e));
  const clerkTest = emails.find((e) => e.includes("+clerk_test"));
  return clerkTest ?? emails[0] ?? null;
}

/**
 * Prefer the most recent completed synthetic claim that still has a clean
 * owned board graph. Read-only — no inserts/updates.
 */
export async function resolveReusableOwnedIdentity(): Promise<{
  redacted: RedactedResolveResult;
  identity: ResolvedOwnedIdentity | null;
}> {
  // Playwright loads `.env.clerk.testing.local` first. Preview env override must
  // not erase the testing Clerk secret used for email→ticket sign-in.
  const clerkTestingSecret = process.env.CLERK_SECRET_KEY?.trim();
  loadPreviewEnv({ override: true });
  if (clerkTestingSecret) {
    process.env.CLERK_SECRET_KEY = clerkTestingSecret;
  }
  process.env.CLOUDFLARE_WORKERS = "1";
  __resetDbClientForTests();
  const db = getDb();

  const candidates = await db
    .select({
      sessionId: anonymousAthleteClaims.recruitingSessionId,
      userId: anonymousAthleteClaims.userId,
      athleteId: anonymousAthleteClaims.athleteId,
      claimedAt: anonymousAthleteClaims.claimedAt,
      clerkSubject: users.clerkSubject,
      accountStatus: users.accountStatus,
      sessionAthleteId: recruitingBoardSessions.athleteId,
    })
    .from(anonymousAthleteClaims)
    .innerJoin(users, eq(users.id, anonymousAthleteClaims.userId))
    .innerJoin(
      recruitingBoardSessions,
      eq(recruitingBoardSessions.id, anonymousAthleteClaims.recruitingSessionId),
    )
    .where(eq(anonymousAthleteClaims.status, "claimed"))
    .orderBy(desc(anonymousAthleteClaims.claimedAt))
    .limit(40);

  for (const row of candidates) {
    if (!row.userId || !row.athleteId || !row.clerkSubject) continue;
    if (row.accountStatus !== "active") continue;
    if (!UUID_RE.test(row.sessionAthleteId)) continue;
    if (row.sessionAthleteId !== row.athleteId) continue;
    if (row.athleteId === DEMO_ATHLETE_ID) continue;

    const activeSelf = await db
      .select({ id: athleteUserRelationships.id })
      .from(athleteUserRelationships)
      .where(
        and(
          eq(athleteUserRelationships.userId, row.userId),
          eq(athleteUserRelationships.relationshipType, "athlete_self"),
          eq(athleteUserRelationships.status, "active"),
        ),
      );

    if (activeSelf.length !== 1) continue;
    if (
      !(await db
        .select({ id: athletes.id })
        .from(athletes)
        .where(eq(athletes.id, row.athleteId))
        .limit(1)
        .then((r) => r.length === 1))
    ) {
      continue;
    }

    const [best] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(recruitingBoardTargets)
      .where(
        and(
          eq(recruitingBoardTargets.sessionId, row.sessionId),
          eq(recruitingBoardTargets.boardType, "best_25"),
        ),
      );
    if (Number(best?.n ?? 0) < 1) continue;

    // Exactly one claimed session preferred for clean User A reuse; allow
    // multi-session owners only when this session still maps cleanly.
    try {
      const email = await emailForClerkSubject(row.clerkSubject);
      if (!email || !email.includes("+clerk_test")) continue;
      return {
        redacted: { ok: true, reason: "resolved" },
        identity: { email, sessionId: row.sessionId },
      };
    } catch {
      continue;
    }
  }

  return {
    redacted: { ok: false, reason: "no_reusable_owned_identity" },
    identity: null,
  };
}

export async function captureDurabilitySnapshot(
  sessionId: string,
): Promise<DurabilitySnapshot | null> {
  loadPreviewEnv({ override: true });
  process.env.CLOUDFLARE_WORKERS = "1";
  __resetDbClientForTests();
  const db = getDb();

  const [claim] = await db
    .select()
    .from(anonymousAthleteClaims)
    .where(
      and(
        eq(anonymousAthleteClaims.recruitingSessionId, sessionId),
        eq(anonymousAthleteClaims.status, "claimed"),
      ),
    )
    .limit(1);
  if (!claim?.userId || !claim.athleteId) return null;

  const activeSelf = await db
    .select({ id: athleteUserRelationships.id })
    .from(athleteUserRelationships)
    .where(
      and(
        eq(athleteUserRelationships.userId, claim.userId),
        eq(athleteUserRelationships.relationshipType, "athlete_self"),
        eq(athleteUserRelationships.status, "active"),
      ),
    );

  const claimedSessionsForUser = await db
    .select({ id: anonymousAthleteClaims.id })
    .from(anonymousAthleteClaims)
    .where(
      and(
        eq(anonymousAthleteClaims.userId, claim.userId),
        eq(anonymousAthleteClaims.status, "claimed"),
      ),
    );

  const athleteCountForUser = await db
    .select({ id: athletes.id })
    .from(athletes)
    .where(eq(athletes.userId, claim.userId));

  const [auditCount] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(ownershipAuditEvents)
    .where(eq(ownershipAuditEvents.actorUserId, claim.userId));

  return {
    activeSelfCount: activeSelf.length,
    claimedSessionsForUser: claimedSessionsForUser.length,
    athleteCountForUser: athleteCountForUser.length,
    demoLinked: claim.athleteId === DEMO_ATHLETE_ID,
    auditRows: Number(auditCount?.n ?? 0),
  };
}

/** Redacted board counts for duplicate-job / target guards. Never returns IDs. */
export type BoardCountsRedacted = {
  lifecycleStatus: string;
  hasExternalJob: boolean;
  best25: number;
  totalTargets: number;
};

export async function captureBoardCountsRedacted(
  sessionId: string,
): Promise<BoardCountsRedacted | null> {
  loadPreviewEnv({ override: true });
  process.env.CLOUDFLARE_WORKERS = "1";
  __resetDbClientForTests();
  const db = getDb();

  const [session] = await db
    .select({
      status: recruitingBoardSessions.status,
      externalJobId: recruitingBoardSessions.externalJobId,
    })
    .from(recruitingBoardSessions)
    .where(eq(recruitingBoardSessions.id, sessionId))
    .limit(1);
  if (!session) return null;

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

  return {
    lifecycleStatus: String(session.status),
    hasExternalJob: Boolean(session.externalJobId),
    best25: Number(best?.n ?? 0),
    totalTargets: Number(total?.n ?? 0),
  };
}
