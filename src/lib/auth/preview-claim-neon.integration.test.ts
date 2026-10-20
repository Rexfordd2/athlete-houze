/**
 * Preview DB integration: claim on Neon HTTP (Workers driver path).
 * Skips unless PREVIEW_DATABASE_ASSERTION=confirmed_non_production and
 * DATABASE_URL points at a Neon host; the HTTP driver cannot reach plain Postgres.
 */
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { loadPreviewEnv } from "@/lib/deployment/load-preview-env";
import { __resetDbClientForTests, dbSupportsTransactions, getDb } from "@/db/client";
import { athletes, recruitingBoardSessions } from "@/db/schema";
import { createDrizzleOwnershipStore } from "./ownership-store";
import {
  claimAnonymousAthleteBoard,
  createAnonymousAthleteClaim,
} from "./anonymous-claims";
import { getOrCreateAuthenticatedUser } from "./internal-user";

const authMock = vi.hoisted(() => vi.fn());

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
  currentUser: vi.fn(),
}));

const previewReady =
  process.env.PREVIEW_DATABASE_ASSERTION === "confirmed_non_production" &&
  isNeonHost(process.env.DATABASE_URL);

function isNeonHost(url: string | undefined): boolean {
  try {
    return new URL(url?.trim() ?? "").hostname.endsWith(".neon.tech");
  } catch {
    return false;
  }
}

describe.skipIf(!previewReady)("preview Neon HTTP claim integration", () => {
  beforeAll(() => {
    loadPreviewEnv({ override: true });
    process.env.CLOUDFLARE_WORKERS = "1";
    __resetDbClientForTests();
  });

  afterEach(() => {
    authMock.mockReset();
    __resetDbClientForTests();
  });

  it("atomically consumes a concurrent claim without Drizzle transactions", async () => {
    expect(dbSupportsTransactions()).toBe(false);

    const marker = `preview-qa-claim-${randomUUID().slice(0, 8)}`;
    const sessionId = randomUUID();
    const anonymousKey = `web-athlete-${marker}`;
    const clerkSubject = `preview-qa-user-a-${marker}`;

    const store = createDrizzleOwnershipStore();
    const db = getDb();

    await db.insert(recruitingBoardSessions).values({
      id: sessionId,
      athleteId: anonymousKey,
      intakeSnapshotJson: {
        athleteNameOptional: "Preview QA Athlete",
        gradYear: "2027",
        marker,
      },
      status: "completed",
      sourceType: "external_engine",
    });

    const { claimToken } = await createAnonymousAthleteClaim(store, {
      recruitingSessionId: sessionId,
      anonymousAthleteKey: anonymousKey,
    });

    authMock.mockResolvedValue({ userId: clerkSubject });
    const user = await getOrCreateAuthenticatedUser(store);

    const [first, second] = await Promise.all([
      claimAnonymousAthleteBoard(store, {
        claimToken,
        recruitingSessionId: sessionId,
        displayName: "Preview QA Athlete",
        gradYear: 2027,
      }),
      claimAnonymousAthleteBoard(store, {
        claimToken,
        recruitingSessionId: sessionId,
        displayName: "Preview QA Athlete",
        gradYear: 2027,
      }),
    ]);
    const claimed = first.alreadyOwned ? second : first;

    const rel = await store.findActiveRelationship(user.id, claimed.athleteId);
    const linked = await store.findRecruitingSessionAthleteId(sessionId);
    const createdAthletes = await db
      .select({ id: athletes.id })
      .from(athletes)
      .where(eq(athletes.userId, user.id));

    expect(rel?.relationshipType).toBe("athlete_self");
    expect(linked).toBe(claimed.athleteId);
    expect(first.athleteId).toBe(second.athleteId);
    expect([first.alreadyOwned, second.alreadyOwned]).toContain(true);
    expect(createdAthletes).toHaveLength(1);

    const replay = await claimAnonymousAthleteBoard(store, {
      claimToken,
      recruitingSessionId: sessionId,
      gradYear: 2027,
    });
    expect(replay.alreadyOwned).toBe(true);
    expect(replay.athleteId).toBe(claimed.athleteId);

    const rels = await store.listActiveRelationshipsForUser(user.id);
    expect(
      rels.filter((r) => r.relationshipType === "athlete_self" && r.athleteId === claimed.athleteId),
    ).toHaveLength(1);
  });
});
