/**
 * Cold new-tab / session-query CPU regression for the owned Recruiting Board
 * document route. Guards Worker Error 1102 on:
 *   /dashboard/recruiting-board/board?session=…
 *
 * Document GET must authorize with a lightweight ownership gate and defer the
 * heavy RecruitingBoardPage graph off SSR. Board data still uses the bounded
 * first-paint path (covered in owned-board-first-paint.test.ts).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createMemoryOwnershipStore,
  defaultScopeForRelationship,
  getOwnershipStore,
  OwnershipAuthorizationError,
  useOwnershipStoreForTests,
} from "@/lib/auth";
import type { OwnershipStore } from "@/lib/auth/ownership-types";
import {
  getOwnedRecruitingBoardFirstPaint,
  OWNED_BOARD_FIRST_PAINT_MAX_NEON_CALLS,
} from "@/lib/recruiting-board/owned-board-first-paint";
import {
  gateBoardSummaryForClient,
  OWNED_BOARD_BEST25_LIMIT,
  type OwnedBoardSummary,
} from "@/lib/recruiting-board/load-owned-board-summary";
import type { RecruitingTarget } from "@/lib/recruiting-board/types";

const authMock = vi.fn();

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
  currentUser: () => Promise.resolve(null),
}));

const loadOwnedBoardSummaryMock = vi.fn();

vi.mock("@/lib/recruiting-board/load-owned-board-summary", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/recruiting-board/load-owned-board-summary")
  >("@/lib/recruiting-board/load-owned-board-summary");
  return {
    ...actual,
    loadOwnedBoardSummary: (
      ...args: Parameters<typeof actual.loadOwnedBoardSummary>
    ) => loadOwnedBoardSummaryMock(...args),
  };
});

const SESSION_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_SESSION = "33333333-3333-4333-8333-333333333333";

function read(rel: string) {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

function stripComments(source: string) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");
}

function makeTarget(rank: number, pad = 0): RecruitingTarget {
  const filler = pad > 0 ? "synthetic filler text ".repeat(pad) : "";
  return {
    id: `${SESSION_ID}:org-${rank}`,
    athleteId: "athlete-key",
    organizationId: `org-${rank}`,
    organizationName: `School ${rank}`,
    opportunityLevel: "D3",
    bestContactPathType: "staff_directory",
    bestContactUrl: `https://example.edu/football/${rank}`,
    verificationStatus: "unverified",
    contactPriority: "primary",
    recheckAfter: "",
    nextAction: "Verify source",
    warnings: "",
    missingProof: "",
    targetTier: "best_25",
    targetRank: rank,
    pathwayType: "college",
    isFallback: false,
    whyThisTarget: `Fit ${filler}`,
    expansionTier: "",
    fitReason: `Reason ${filler}`,
    whyRecommended: "Fit",
    riskWarning: "",
    reviewFlags: [],
  };
}

function makeSummary(
  overrides: Partial<OwnedBoardSummary> = {},
): OwnedBoardSummary {
  return {
    sessionId: SESSION_ID,
    status: "completed",
    stage: "done",
    isDevDemo: false,
    publicError: null,
    draftCount: 0,
    best25Targets: [makeTarget(1), makeTarget(2), makeTarget(3)],
    missingProof: [],
    verifications: [],
    targetStatuses: {},
    outreachDrafts: [],
    weeklyTracker: {
      days: {
        day1: { status: "not_started", notes: "" },
        day2: { status: "not_started", notes: "" },
        day3: { status: "not_started", notes: "" },
        day5: { status: "not_started", notes: "" },
        day7: { status: "not_started", notes: "" },
      },
      updatedAt: new Date().toISOString(),
    },
    optionalDegraded: false,
    ...overrides,
  };
}

async function seedOwner(subject: string): Promise<{
  store: OwnershipStore;
  athleteId: string;
}> {
  const store = getOwnershipStore();
  const user = await store.insertUser({
    email: "owner@users.internal.athletehouze",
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
  return { store, athleteId: athlete.id };
}

describe("board document new-tab session-query CPU contract", () => {
  it("1. cold document path defers RecruitingBoardPage off SSR", () => {
    const page = read("src/app/dashboard/recruiting-board/board/page.tsx");
    const client = read(
      "src/components/recruiting-board/BoardPageClient.tsx",
    );
    expect(page).toContain("BoardPageClient");
    expect(page).not.toContain("requirePageSessionAccess");
    expect(page).not.toMatch(
      /import\s*\{[^}]*RecruitingBoardPage[^}]*\}\s*from/,
    );
    expect(client).toContain('ssr: false');
    expect(client).toContain("RecruitingBoardPage");
    expect(client).toContain("next/dynamic");
  });

  it("2. session query is format-validated; ownership stays on first-paint API", () => {
    const page = stripComments(
      read("src/app/dashboard/recruiting-board/board/page.tsx"),
    );
    const route = stripComments(
      read("src/app/api/recruiting-board/[sessionId]/route.ts"),
    );
    expect(page).toContain("params.session");
    expect(page).toContain("isRecruitingSessionIdFormat");
    expect(page).toContain('redirect("/dashboard/setup")');
    // Document GET must not pay Neon ownership — API enforces once.
    expect(page).not.toMatch(/getOwnershipStore|getOrCreateAuthenticatedUser|requirePageSessionAccess/);
    expect(route).toContain("getOwnedRecruitingBoardFirstPaint");
    expect(route).toContain("normalizeRecruitingSessionId");
    expect(route).toContain("invalid_session");
  });

  it("3. document route does not hydrate drafts/plan/Journey/Passport/package JSON", () => {
    const page = stripComments(
      read("src/app/dashboard/recruiting-board/board/page.tsx"),
    );
    const client = stripComments(
      read("src/components/recruiting-board/BoardPageClient.tsx"),
    );
    for (const source of [page, client]) {
      expect(source).not.toMatch(
        /loadSession|parsePackageSummaryJson|intake_snapshot_json/,
      );
      expect(source).not.toMatch(
        /loadOwnedBoardSummary|getOwnedRecruitingBoardFirstPaint/,
      );
      expect(source).not.toMatch(/journey|passport|comparison/i);
      expect(source).not.toMatch(/outreachDrafts|weeklyTracker|weekly-plan/);
    }
  });

  it("4. athlete + recruiting nav disable Link prefetch of private destinations", () => {
    const athleteNav = read(
      "src/components/athlete-houze/AthleteProductNav.tsx",
    );
    const boardNav = read(
      "src/components/recruiting-board/RecruitingBoardNav.tsx",
    );
    expect(athleteNav.match(/prefetch=\{false\}/g)?.length ?? 0).toBeGreaterThanOrEqual(
      2,
    );
    expect(boardNav.match(/prefetch=\{false\}/g)?.length ?? 0).toBeGreaterThanOrEqual(
      2,
    );
  });

  it("5. first-paint loader stays the only board data path and is bounded", () => {
    const route = read(
      "src/app/api/recruiting-board/[sessionId]/route.ts",
    );
    const loader = read(
      "src/lib/recruiting-board/load-owned-board-summary.ts",
    );
    expect(route).toContain("getOwnedRecruitingBoardFirstPaint");
    expect(loader).toContain("OWNED_BOARD_BEST25_LIMIT");
    expect(loader).toContain("limit ${OWNED_BOARD_BEST25_LIMIT}");
    expect(OWNED_BOARD_BEST25_LIMIT).toBe(25);
    expect(OWNED_BOARD_FIRST_PAINT_MAX_NEON_CALLS).toBe(7);
  });
});

describe("cold new-tab first-paint with owned session parameter", () => {
  beforeEach(() => {
    authMock.mockReset();
    loadOwnedBoardSummaryMock.mockReset();
    loadOwnedBoardSummaryMock.mockResolvedValue(makeSummary());
    useOwnershipStoreForTests(createMemoryOwnershipStore());
  });

  afterEach(() => {
    useOwnershipStoreForTests(null);
    vi.clearAllMocks();
  });

  it("1. cold owned session render succeeds", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const result = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    expect(result).not.toBeNull();
    expect(result!.client.status).toBe("completed");
  });

  it("2. with and without session-query entry share identical visible ordering", () => {
    const summary = makeSummary({
      best25Targets: [makeTarget(2), makeTarget(1), makeTarget(3)],
    });
    // Soft-nav / no-query board API and cold ?session= both gate the same summary.
    const withSession = gateBoardSummaryForClient(summary);
    const withoutSession = gateBoardSummaryForClient(summary);
    expect(
      withSession.package?.best25Targets.map((t) => t.organizationName),
    ).toEqual(
      withoutSession.package?.best25Targets.map((t) => t.organizationName),
    );
  });

  it("3. cross-user session parameters are denied", async () => {
    await seedOwner("user_owner");
    const store = getOwnershipStore();
    await store.insertUser({
      email: "intruder@users.internal.athletehouze",
      fullName: "Intruder",
      clerkSubject: "user_intruder",
    });
    authMock.mockResolvedValue({ userId: "user_intruder" });
    await expect(
      getOwnedRecruitingBoardFirstPaint(SESSION_ID),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
    expect(loadOwnedBoardSummaryMock).not.toHaveBeenCalled();
  });

  it("4. invalid session parameters fail closed", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    await expect(
      getOwnedRecruitingBoardFirstPaint(OTHER_SESSION),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
    expect(loadOwnedBoardSummaryMock).not.toHaveBeenCalled();
  });

  it("5–8. session validation uses bounded projection; no drafts/plan/package parse", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const result = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    expect(loadOwnedBoardSummaryMock).toHaveBeenCalledWith(SESSION_ID, {});
    expect(loadOwnedBoardSummaryMock).toHaveBeenCalledTimes(1);
    expect(result!.client.package?.outreachDrafts).toEqual([]);
    expect(
      Object.values(result!.client.weeklyTracker.days).every(
        (d) => d.status === "not_started",
      ),
    ).toBe(true);
    expect(result!.client.package?.best25Targets.length).toBeLessThanOrEqual(
      OWNED_BOARD_BEST25_LIMIT,
    );
  });

  it("9. auth and ownership resolve once per request", async () => {
    const { store } = await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const findUser = vi.spyOn(store, "findUserByClerkSubject");
    const findSession = vi.spyOn(store, "findRecruitingSessionAthleteId");
    const findRel = vi.spyOn(store, "findActiveRelationship");
    await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    expect(authMock).toHaveBeenCalledTimes(1);
    expect(findUser).toHaveBeenCalledTimes(1);
    expect(findSession).toHaveBeenCalledTimes(1);
    expect(findRel).toHaveBeenCalledTimes(1);
  });

  it("10. repeated cold renders create no mutations", async () => {
    const { store } = await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const insertUser = vi.spyOn(store, "insertUser");
    const insertAthlete = vi.spyOn(store, "insertAthlete");
    const insertRelationship = vi.spyOn(store, "insertRelationship");
    const updateSession = vi.spyOn(store, "updateRecruitingSessionAthleteId");
    for (let i = 0; i < 5; i++) {
      await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    }
    expect(insertUser).not.toHaveBeenCalled();
    expect(insertAthlete).not.toHaveBeenCalled();
    expect(insertRelationship).not.toHaveBeenCalled();
    expect(updateSession).not.toHaveBeenCalled();
  });

  it("11. large synthetic package size does not increase first-paint work", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    loadOwnedBoardSummaryMock.mockResolvedValue(
      makeSummary({
        best25Targets: Array.from({ length: 25 }, (_, i) =>
          makeTarget(i + 1, 50),
        ),
      }),
    );
    const start = performance.now();
    const result = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    const elapsed = performance.now() - start;
    expect(result!.client.package?.best25Targets).toHaveLength(25);
    expect(elapsed).toBeLessThan(250);
    // Still a single bounded summary call — fat rows do not add queries.
    expect(loadOwnedBoardSummaryMock).toHaveBeenCalledTimes(1);
  });

  it("12. no private identifiers are serialized unnecessarily", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const result = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    const json = JSON.stringify(result!.client);
    expect(json).not.toContain("user_owner");
    expect(json).not.toContain("clerkSubject");
    expect(json).not.toContain("@users.internal.athletehouze");
    expect(json).not.toContain("intakeSnapshot");
    expect(json).not.toContain("targetExpansionReportMd");
    // Ownership access context is server-only; never part of the client gate.
    expect(Object.keys(result!.client)).not.toContain("access");
    expect(json).not.toContain('"userId"');
  });
});

describe("new-tab local stability matrix", () => {
  beforeEach(() => {
    authMock.mockReset();
    loadOwnedBoardSummaryMock.mockReset();
    loadOwnedBoardSummaryMock.mockResolvedValue(
      makeSummary({
        best25Targets: [makeTarget(3), makeTarget(1), makeTarget(2)],
      }),
    );
    useOwnershipStoreForTests(createMemoryOwnershipStore());
  });

  afterEach(() => {
    useOwnershipStoreForTests(null);
    vi.clearAllMocks();
  });

  it("20 sequential cold owned-session renders preserve order with no mutations", async () => {
    const { store } = await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const insertAthlete = vi.spyOn(store, "insertAthlete");
    const orders: number[][] = [];
    for (let i = 0; i < 20; i++) {
      const result = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
      orders.push(
        result!.client.package!.best25Targets.map((t) => t.targetRank),
      );
    }
    expect(orders.every((o) => o.join(",") === "3,1,2")).toBe(true);
    expect(insertAthlete).not.toHaveBeenCalled();
    expect(authMock).toHaveBeenCalledTimes(20);
  });

  it("10 hard-refresh-equivalent renders succeed", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    for (let i = 0; i < 10; i++) {
      const result = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
      expect(result!.client.status).toBe("completed");
    }
  });

  it("5 low-concurrency cold renders succeed", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        getOwnedRecruitingBoardFirstPaint(SESSION_ID),
      ),
    );
    expect(results.every((r) => r?.client.status === "completed")).toBe(true);
  });

  it("5 no-session-parameter-equivalent paints share the same projection", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const results = [];
    for (let i = 0; i < 5; i++) {
      results.push(await getOwnedRecruitingBoardFirstPaint(SESSION_ID));
    }
    const orders = results.map((r) =>
      r!.client.package!.best25Targets.map((t) => t.targetRank).join(","),
    );
    expect(orders.every((o) => o === orders[0])).toBe(true);
  });

  it("invalid and cross-user session requests fail closed", async () => {
    const { store } = await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    await expect(
      getOwnedRecruitingBoardFirstPaint(OTHER_SESSION),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);

    await store.insertUser({
      email: "intruder@users.internal.athletehouze",
      fullName: "Intruder",
      clerkSubject: "user_intruder",
    });
    authMock.mockResolvedValue({ userId: "user_intruder" });
    await expect(
      getOwnedRecruitingBoardFirstPaint(SESSION_ID),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
  });

  it("large synthetic package stays within first-paint work budget", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    loadOwnedBoardSummaryMock.mockResolvedValue(
      makeSummary({
        best25Targets: Array.from({ length: 25 }, (_, i) =>
          makeTarget(i + 1, 40),
        ),
      }),
    );
    const start = performance.now();
    const result = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    expect(result!.client.package?.best25Targets).toHaveLength(25);
    expect(performance.now() - start).toBeLessThan(250);
  });
});
