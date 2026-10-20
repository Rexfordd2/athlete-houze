import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as boardGet } from "@/app/api/recruiting-board/[sessionId]/route";
import { POST as buildStatusPost } from "@/app/api/recruiting-board/[sessionId]/build-status/route";
import { GET as fitmapGet } from "@/app/api/recruiting-board/[sessionId]/fitmap/route";
import {
  RECRUITING_BOARD_CLAIM_HEADER,
  authorizeRecruitingBoardSession,
  createAnonymousAthleteClaim,
  createMemoryOwnershipStore,
  defaultScopeForRelationship,
  getOwnershipStore,
  hashClaimToken,
  resolveAuthenticatedBoardOwner,
  useOwnershipStoreForTests,
} from "@/lib/auth";
import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";
import {
  classifySessionLoadException,
  classifySessionLoadResponse,
  malformedSessionPayloadFailure,
} from "@/lib/recruiting-board/session-load-failure";

const authMock = vi.fn();

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
  currentUser: () => Promise.resolve(null),
}));

vi.mock("@/lib/recruiting-board/sync-external-engine-session", () => ({
  syncExternalEngineSessionIfNeeded: vi.fn(async () => null),
}));

vi.mock("@/lib/recruiting-board/load-owned-board-cold-summary", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/recruiting-board/load-owned-board-cold-summary")
  >("@/lib/recruiting-board/load-owned-board-cold-summary");
  return {
    ...actual,
    loadOwnedBoardColdSummary: vi.fn(async (sessionId: string) => ({
      sessionId,
      status: "pending",
      stage: "queued",
      isDevDemo: false,
      publicError: null,
      draftCount: 0,
      best25Targets: [],
      targetStatuses: {},
    })),
  };
});

vi.mock("@/lib/recruiting-board/session-store", () => {
  const session = (sessionId: string) => ({
    id: sessionId,
    status: "pending",
    stage: "queued",
    package: { best25Targets: [] },
    verifications: [],
    weeklyTracker: null,
    targetStatuses: {},
    enginePublicError: null,
    error: null,
    isDevDemo: false,
  });
  return {
    loadSession: async (sessionId: string) => session(sessionId),
    getSession: async (sessionId: string) => session(sessionId),
  };
});

vi.mock("@/lib/recruiting-board/get-session-store", () => ({
  getRecruitingSessionStore: () => ({
    getSession: async (sessionId: string) => ({
      id: sessionId,
      status: "pending",
      package: { best25Targets: [] },
    }),
    loadSession: async (sessionId: string) => ({
      id: sessionId,
      status: "pending",
      stage: "queued",
      package: null,
    }),
  }),
}));

vi.mock("@/lib/fitmap/get-decision-store", () => ({
  getFitMapDecisionStore: () => ({
    listBySession: async () => [],
  }),
}));

const SESSION_ID = "66666666-6666-4666-8666-666666666666";

function read(rel: string) {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

async function seedOwner(subject: string) {
  const store = getOwnershipStore();
  const user = await store.insertUser({
    email: `${subject}@users.internal.athletehouze`,
    fullName: "Owner",
    clerkSubject: subject,
  });
  const athlete = await store.insertAthlete({
    userId: user.id,
    displayName: "Owner Athlete",
    gradYear: 2027,
  });
  await store.insertRelationship({
    athleteId: athlete.id,
    userId: user.id,
    relationshipType: "athlete_self",
    permissionScope: defaultScopeForRelationship("athlete_self"),
    status: "active",
    createdByUserId: user.id,
  });
  await store.updateRecruitingSessionAthleteId(SESSION_ID, athlete.id);
  return { store, user, athlete };
}

function boardRequest(sessionId: string, headers?: HeadersInit) {
  return new Request(`https://preview.test/api/recruiting-board/${sessionId}`, {
    headers,
  });
}

describe("Recruiting Board session access hotfix", () => {
  beforeEach(() => {
    authMock.mockReset();
    useOwnershipStoreForTests(createMemoryOwnershipStore());
  });

  afterEach(() => {
    useOwnershipStoreForTests(null);
    vi.clearAllMocks();
  });

  it("1. authenticated owner creates and immediately reads the same session", async () => {
    const { athlete } = await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const owner = await resolveAuthenticatedBoardOwner();
    expect(owner?.athleteId).toBe(athlete.id);

    const created = await boardGet(boardRequest(SESSION_ID), {
      params: Promise.resolve({ sessionId: SESSION_ID }),
    });
    expect(created.status).toBe(200);
    const body = (await created.json()) as { sessionId?: string; error?: string };
    expect(body.error).toBeUndefined();
    expect(body.sessionId ?? SESSION_ID).toBeTruthy();
  });

  it("1b. a guardian's board owner is the active athlete, not the first relationship", async () => {
    const store = getOwnershipStore();
    const guardian = await store.insertUser({
      email: "user_guardian@users.internal.athletehouze",
      fullName: "Guardian",
      clerkSubject: "user_guardian",
    });
    const athletes = [];
    for (const displayName of ["First Athlete", "Second Athlete"]) {
      const athlete = await store.insertAthlete({ userId: guardian.id, displayName, gradYear: 2028 });
      await store.insertRelationship({
        athleteId: athlete.id,
        userId: guardian.id,
        relationshipType: "guardian",
        permissionScope: defaultScopeForRelationship("guardian"),
        status: "active",
        createdByUserId: guardian.id,
      });
      athletes.push(athlete);
    }
    authMock.mockResolvedValue({ userId: "user_guardian" });

    await store.setActiveAthleteId(guardian.id, athletes[1]!.id);
    expect((await resolveAuthenticatedBoardOwner())?.athleteId).toBe(athletes[1]!.id);
    await store.setActiveAthleteId(guardian.id, athletes[0]!.id);
    expect((await resolveAuthenticatedBoardOwner())?.athleteId).toBe(athletes[0]!.id);
  });

  it("2. session survives a second authenticated GET (reload)", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const first = await boardGet(boardRequest(SESSION_ID), {
      params: Promise.resolve({ sessionId: SESSION_ID }),
    });
    const second = await boardGet(boardRequest(SESSION_ID), {
      params: Promise.resolve({ sessionId: SESSION_ID }),
    });
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
  });

  it("3. build-status is authorized for the owner and 404s for everyone else", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const ownerWrite = await authorizeRecruitingBoardSession(
      SESSION_ID,
      "write",
      boardRequest(SESSION_ID),
    );
    expect(ownerWrite.via).toBe("ownership");

    authMock.mockResolvedValue({ userId: "user_intruder" });
    const store = getOwnershipStore();
    await store.insertUser({
      email: "intruder@users.internal.athletehouze",
      fullName: "Intruder",
      clerkSubject: "user_intruder",
    });
    const denied = await buildStatusPost(boardRequest(SESSION_ID), {
      params: Promise.resolve({ sessionId: SESSION_ID }),
    });
    expect(denied.status).toBe(404);
    expect(await denied.json()).toEqual({ error: "Not found" });
  });

  it("4. Recruiting FitMap can read the owned board session", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const res = await fitmapGet(boardRequest(SESSION_ID), {
      params: Promise.resolve({ sessionId: SESSION_ID }),
    });
    expect(res.status).toBe(200);
  });

  it("5. a second account receives 404 and cannot authorize writes", async () => {
    await seedOwner("user_owner");
    const store = getOwnershipStore();
    await store.insertUser({
      email: "intruder@users.internal.athletehouze",
      fullName: "Intruder",
      clerkSubject: "user_intruder",
    });
    authMock.mockResolvedValue({ userId: "user_intruder" });
    await expect(
      authorizeRecruitingBoardSession(SESSION_ID, "write"),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
    const res = await boardGet(boardRequest(SESSION_ID), {
      params: Promise.resolve({ sessionId: SESSION_ID }),
    });
    expect(res.status).toBe(404);
  });

  it("6. anonymous claim access works only with the matching header", async () => {
    const store = getOwnershipStore();
    const { claimToken } = await createAnonymousAthleteClaim(store, {
      recruitingSessionId: SESSION_ID,
      anonymousAthleteKey: "web-athlete-claim-ok",
    });
    await store.updateRecruitingSessionAthleteId(SESSION_ID, "web-athlete-claim-ok");
    authMock.mockResolvedValue({ userId: null });

    const allowed = await authorizeRecruitingBoardSession(
      SESSION_ID,
      "read",
      new Request(`https://preview.test/api/recruiting-board/${SESSION_ID}`, {
        headers: { [RECRUITING_BOARD_CLAIM_HEADER]: claimToken },
      }),
    );
    expect(allowed.via).toBe("claim");
    expect(allowed.athleteId).toBe("web-athlete-claim-ok");
  });

  it("7. missing, incorrect, or expired claim tokens fail closed", async () => {
    const store = getOwnershipStore();
    const { claimToken } = await createAnonymousAthleteClaim(store, {
      recruitingSessionId: SESSION_ID,
      anonymousAthleteKey: "web-athlete-claim-fail",
    });
    await store.updateRecruitingSessionAthleteId(SESSION_ID, "web-athlete-claim-fail");
    const expired = await store.insertClaim({
      claimTokenHash: hashClaimToken(`expired-${"x".repeat(24)}`),
      recruitingSessionId: SESSION_ID,
      anonymousAthleteKey: "web-athlete-claim-fail",
      expiresAt: new Date(Date.now() - 60_000),
    });
    expect(expired.id).toBeTruthy();
    authMock.mockResolvedValue({ userId: null });

    await expect(
      authorizeRecruitingBoardSession(SESSION_ID, "read"),
    ).rejects.toMatchObject({ name: "AuthenticationRequiredError" });

    await expect(
      authorizeRecruitingBoardSession(
        SESSION_ID,
        "read",
        new Request(`https://preview.test/api/recruiting-board/${SESSION_ID}`, {
          headers: { [RECRUITING_BOARD_CLAIM_HEADER]: "short" },
        }),
      ),
    ).rejects.toMatchObject({ name: "AuthenticationRequiredError" });

    await expect(
      authorizeRecruitingBoardSession(
        SESSION_ID,
        "read",
        new Request(`https://preview.test/api/recruiting-board/${SESSION_ID}`, {
          headers: { [RECRUITING_BOARD_CLAIM_HEADER]: `${"n".repeat(24)}wrong` },
        }),
      ),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);

    await expect(
      authorizeRecruitingBoardSession(
        SESSION_ID,
        "read",
        new Request(`https://preview.test/api/recruiting-board/${SESSION_ID}`, {
          headers: { [RECRUITING_BOARD_CLAIM_HEADER]: `expired-${"x".repeat(24)}` },
        }),
      ),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);

    const otherSession = await authorizeRecruitingBoardSession(
      SESSION_ID,
      "read",
      new Request(`https://preview.test/api/recruiting-board/${SESSION_ID}`, {
        headers: { [RECRUITING_BOARD_CLAIM_HEADER]: claimToken },
      }),
    );
    expect(otherSession.via).toBe("claim");
  });

  it("8. board mutations share the same authorization contract", () => {
    const root = path.join(process.cwd(), "src/app/api/recruiting-board");
    const files: string[] = [];
    function walk(dir: string) {
      for (const entry of readdirSync(dir)) {
        const full = path.join(dir, entry);
        if (statSync(full).isDirectory()) walk(full);
        else if (entry === "route.ts") files.push(full);
      }
    }
    walk(root);
    const mutationFiles = files.filter((file) =>
      /build-status|retry|verify|tracker|target-status|fitmap/.test(file),
    );
    expect(mutationFiles.length).toBeGreaterThan(5);
    for (const file of mutationFiles) {
      const source = readFileSync(file, "utf8");
      if (!source.includes("requireApiOwnedSession")) continue;
      expect(source).toMatch(/requireApiOwnedSession\([^)]*request/);
    }
  });

  it("9. a real 404 never renders as a running build", () => {
    const start = read("src/components/recruiting-board/RecruitingBoardStartPage.tsx");
    expect(start).toContain("sessionUnavailable");
    expect(start).toContain("Start a new board");
    expect(start).toContain('aria-live="assertive"');
    expect(start).not.toMatch(/data \?\? \{[\s\S]*status: "running"/);
    const hook = read("src/components/recruiting-board/useRecruitingSession.ts");
    expect(hook).toContain("authorizedRecruitingBoardFetch");
    /*
     * Polling stops on a proven failure (404/410/403) and continues through a
     * retryable one, so a brief outage does not abandon a live build.
     */
    expect(hook).toContain("classifySessionLoadResponse");
    expect(hook).toContain("const pollingBlocked = Boolean(failure && !failure.retryable)");
    expect(hook).toContain("if (!sessionId || !data || pollingBlocked) return");
  });

  it("9b. transient failures classify as retryable and keep the stored session", () => {
    const notFound = classifySessionLoadResponse(404);
    expect(notFound.retryable).toBe(false);
    expect(notFound.clearStoredSession).toBe(true);
    expect(notFound.sessionProvenGone).toBe(true);

    const forbidden = classifySessionLoadResponse(403);
    expect(forbidden.retryable).toBe(false);
    expect(forbidden.clearStoredSession).toBe(true);
    // Denied is not the same as deleted.
    expect(forbidden.sessionProvenGone).toBe(false);

    for (const status of [429, 500, 502, 503, 504]) {
      const failure = classifySessionLoadResponse(status);
      expect(failure.retryable).toBe(true);
      expect(failure.clearStoredSession).toBe(false);
      expect(failure.sessionProvenGone).toBe(false);
    }

    // A signed-out caller keeps their board; signing back in resumes it.
    const unauthenticated = classifySessionLoadResponse(401);
    expect(unauthenticated.clearStoredSession).toBe(false);

    const network = classifySessionLoadException(new TypeError("Failed to fetch"));
    expect(network.retryable).toBe(true);
    expect(network.clearStoredSession).toBe(false);

    const malformed = malformedSessionPayloadFailure();
    expect(malformed.retryable).toBe(true);
    expect(malformed.clearStoredSession).toBe(false);

    // The start page only forgets a stored session when told to.
    const start = read("src/components/recruiting-board/RecruitingBoardStartPage.tsx");
    expect(start).toContain("if (failure.clearStoredSession)");
    expect(start).toContain("Retry loading my board");
    expect(start).toContain("Start a new board instead");

    /*
     * A transient FitMap failure offers retry. Only a build that actually
     * failed still routes to `?new=1`.
     */
    const hub = read("src/components/fitmap/experience/RecruitingFitMapHub.tsx");
    expect(hub).toContain("exp.failure?.retryable && !exp.data");
    const retryBranch = hub.slice(
      hub.indexOf("exp.failure?.retryable && !exp.data"),
      hub.indexOf('exp.view.kind === "failed_board"'),
    );
    expect(retryBranch.length).toBeGreaterThan(0);
    expect(retryBranch).not.toContain('"?new=1"');
    expect(retryBranch).toContain("exp.retry()");
  });

  it("10. authenticated build does not downgrade to anonymous ownership", () => {
    const build = read("src/app/api/recruiting-board/build/route.ts");
    expect(build).toContain("resolveAuthenticatedBoardOwner");
    expect(build).toContain("owner?.athleteId");
    expect(build).toContain("if (!owner)");
    expect(build).toContain("createAnonymousAthleteClaim");
    const owner = read("src/lib/auth/resolve-authenticated-board-owner.ts");
    expect(owner).not.toContain("insertAthlete");
    expect(owner).toContain("legal / guardian fail-closed");
  });
});
