import { and, desc, eq, sql } from "drizzle-orm";
import { loadPreviewEnv } from "../../src/lib/deployment/load-preview-env";
import { __resetDbClientForTests, getDb } from "../../src/db/client";
import { anonymousAthleteClaims } from "../../src/db/schema/ownership";
import {
  recruitingBoardSessions,
  recruitingBoardTargets,
} from "../../src/db/schema/recruiting-board";

/** Known Pass 1 / Pass 2 prefixes from independently verified runs (redacted). */
export const PASS1_PREFIXES = {
  claim: "2ed10bb8",
  user: "86f773d3",
  athlete: "33f11a46",
  session: "0d4a0d95",
  job: "24b472a6",
} as const;

export const PASS2_PREFIXES = {
  claim: "06f2f8b2",
  user: "f961f81a",
  athlete: "af08567c",
  session: "6c4308f0",
  job: "024da811",
} as const;

export const PASS3_PREFIXES = {
  claim: "a0fb3838",
  user: "dd5aac85",
  athlete: "77ee4bf0",
  session: "43c8bf7a",
  job: "39642fcb",
} as const;

export type PriorPassRedacted = {
  claimPrefix: string;
  userPrefix: string;
  athletePrefix: string;
  sessionPrefix: string;
  jobPrefix: string;
  sessionStatus: string;
  best25: number;
  totalTargets: number;
  /** Private — never log. */
  sessionId: string;
};

export type ThreePassIsolationRedacted = {
  pass1Found: boolean;
  pass2Found: boolean;
  pass3Found: boolean;
  distinctUsers: boolean;
  distinctAthletes: boolean;
  distinctSessions: boolean;
  distinctJobs: boolean;
  distinctClaims: boolean;
  pass1Unchanged: boolean;
  pass2Unchanged: boolean;
  pass3Terminal: boolean;
  pass3Best25: number;
  pass3TotalTargets: number;
  pass1Best25: number;
  pass2Best25: number;
  targetsOnlyOwnAthlete: boolean;
};

function prefix(id: string | null | undefined): string {
  return (id || "").slice(0, 8);
}

async function loadPassByPrefixes(expected: {
  claim: string;
  user: string;
  athlete: string;
  session: string;
  job: string;
}): Promise<PriorPassRedacted | null> {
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
      status: recruitingBoardSessions.status,
      externalJobId: recruitingBoardSessions.externalJobId,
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
      prefix(row.claimId) === expected.claim &&
      prefix(row.userId) === expected.user &&
      prefix(row.athleteId) === expected.athlete &&
      prefix(row.sessionId) === expected.session &&
      prefix(row.externalJobId) === expected.job
    ) {
      const [best] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(recruitingBoardTargets)
        .where(
          and(
            eq(recruitingBoardTargets.sessionId, row.sessionId!),
            eq(recruitingBoardTargets.boardType, "best_25"),
          ),
        );
      const [total] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(recruitingBoardTargets)
        .where(eq(recruitingBoardTargets.sessionId, row.sessionId!));
      return {
        claimPrefix: prefix(row.claimId),
        userPrefix: prefix(row.userId),
        athletePrefix: prefix(row.athleteId),
        sessionPrefix: prefix(row.sessionId),
        jobPrefix: prefix(row.externalJobId),
        sessionStatus: String(row.status),
        best25: Number(best?.n ?? 0),
        totalTargets: Number(total?.n ?? 0),
        sessionId: String(row.sessionId),
      };
    }
  }
  return null;
}

export async function loadPass1Pass2Snapshots(): Promise<{
  pass1: PriorPassRedacted | null;
  pass2: PriorPassRedacted | null;
}> {
  return {
    pass1: await loadPassByPrefixes(PASS1_PREFIXES),
    pass2: await loadPassByPrefixes(PASS2_PREFIXES),
  };
}

export async function captureSessionJobRedacted(sessionId: string): Promise<{
  sessionStatus: string;
  jobPrefix: string;
  hasExternalJob: boolean;
  best25: number;
  totalTargets: number;
  userPrefix: string;
  athletePrefix: string;
  claimPrefix: string;
} | null> {
  loadPreviewEnv({ override: true });
  process.env.CLOUDFLARE_WORKERS = "1";
  __resetDbClientForTests();
  const db = getDb();

  const [session] = await db
    .select({
      status: recruitingBoardSessions.status,
      externalJobId: recruitingBoardSessions.externalJobId,
      athleteId: recruitingBoardSessions.athleteId,
    })
    .from(recruitingBoardSessions)
    .where(eq(recruitingBoardSessions.id, sessionId))
    .limit(1);
  if (!session) return null;

  const [claim] = await db
    .select({
      id: anonymousAthleteClaims.id,
      userId: anonymousAthleteClaims.userId,
      athleteId: anonymousAthleteClaims.athleteId,
    })
    .from(anonymousAthleteClaims)
    .where(eq(anonymousAthleteClaims.recruitingSessionId, sessionId))
    .limit(1);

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
    sessionStatus: String(session.status),
    jobPrefix: prefix(session.externalJobId),
    hasExternalJob: Boolean(session.externalJobId?.trim()),
    best25: Number(best?.n ?? 0),
    totalTargets: Number(total?.n ?? 0),
    userPrefix: prefix(claim?.userId),
    athletePrefix: prefix(claim?.athleteId ?? session.athleteId),
    claimPrefix: prefix(claim?.id),
  };
}

export async function compareThreePassesRedacted(
  pass3SessionId: string,
  before: { pass1: PriorPassRedacted; pass2: PriorPassRedacted },
): Promise<ThreePassIsolationRedacted> {
  const after = await loadPass1Pass2Snapshots();
  const pass3 = await captureSessionJobRedacted(pass3SessionId);

  const pass1 = after.pass1;
  const pass2 = after.pass2;

  // Targets are session-scoped; isolation means each pass keeps its own counts
  // and Pass 3 rows are not mirrored onto Pass 1 / Pass 2 sessions.
  const targetsOnlyOwnAthlete =
    Boolean(pass1) &&
    Boolean(pass2) &&
    Boolean(pass3) &&
    pass1!.totalTargets === before.pass1.totalTargets &&
    pass2!.totalTargets === before.pass2.totalTargets &&
    pass3!.totalTargets > 0;

  const prefixes = [
    pass1?.userPrefix,
    pass2?.userPrefix,
    pass3?.userPrefix,
  ].filter(Boolean) as string[];
  const athletePrefixes = [
    pass1?.athletePrefix,
    pass2?.athletePrefix,
    pass3?.athletePrefix,
  ].filter(Boolean) as string[];
  const sessionPrefixes = [
    pass1?.sessionPrefix,
    pass2?.sessionPrefix,
    prefix(pass3SessionId),
  ].filter(Boolean) as string[];
  const jobPrefixes = [
    pass1?.jobPrefix,
    pass2?.jobPrefix,
    pass3?.jobPrefix,
  ].filter(Boolean) as string[];
  const claimPrefixes = [
    pass1?.claimPrefix,
    pass2?.claimPrefix,
    pass3?.claimPrefix,
  ].filter(Boolean) as string[];

  const unique = (xs: string[]) => new Set(xs).size === xs.length;

  return {
    pass1Found: Boolean(pass1),
    pass2Found: Boolean(pass2),
    pass3Found: Boolean(pass3),
    distinctUsers: prefixes.length === 3 && unique(prefixes),
    distinctAthletes: athletePrefixes.length === 3 && unique(athletePrefixes),
    distinctSessions: sessionPrefixes.length === 3 && unique(sessionPrefixes),
    distinctJobs: jobPrefixes.length === 3 && unique(jobPrefixes),
    distinctClaims: claimPrefixes.length === 3 && unique(claimPrefixes),
    pass1Unchanged:
      Boolean(pass1) &&
      pass1!.sessionStatus === before.pass1.sessionStatus &&
      pass1!.best25 === before.pass1.best25 &&
      pass1!.totalTargets === before.pass1.totalTargets &&
      pass1!.jobPrefix === before.pass1.jobPrefix,
    pass2Unchanged:
      Boolean(pass2) &&
      pass2!.sessionStatus === before.pass2.sessionStatus &&
      pass2!.best25 === before.pass2.best25 &&
      pass2!.totalTargets === before.pass2.totalTargets &&
      pass2!.jobPrefix === before.pass2.jobPrefix,
    pass3Terminal:
      pass3?.sessionStatus === "completed" ||
      pass3?.sessionStatus === "completed_empty",
    pass3Best25: pass3?.best25 ?? 0,
    pass3TotalTargets: pass3?.totalTargets ?? 0,
    pass1Best25: pass1?.best25 ?? 0,
    pass2Best25: pass2?.best25 ?? 0,
    targetsOnlyOwnAthlete,
  };
}
