/**
 * Hard-refresh (cold render) regression tests for the owned Recruiting Board
 * first-paint path. Guards the Worker CPU budget: single Clerk/user/ownership
 * resolution, bounded board projection, no full package hydration, no
 * drafts/plan/Journey/Passport work, honest degraded states, no mutations.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import {
  createMemoryOwnershipStore,
  defaultScopeForRelationship,
  useOwnershipStoreForTests,
  getOwnershipStore,
  OwnershipAuthorizationError,
} from "@/lib/auth";
import type { OwnershipStore } from "@/lib/auth/ownership-types";
import {
  getOwnedRecruitingBoardFirstPaint,
  OWNED_BOARD_FIRST_PAINT_MAX_NEON_CALLS,
} from "./owned-board-first-paint";
import {
  gateOwnedBoardColdClient,
  type OwnedBoardColdGateInput,
} from "./gate-owned-board-cold-client";
import type { OwnedBoardColdSummary } from "./load-owned-board-cold-summary";
import { decideRecruitingNextActionFromClientPackage } from "./decide-recruiting-next-action";
import type { RecruitingTarget } from "./types";

const authMock = vi.fn();

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
  currentUser: () => Promise.resolve(null),
}));

const loadOwnedBoardColdSummaryMock = vi.fn();

vi.mock("./load-owned-board-cold-summary", async () => {
  const actual = await vi.importActual<
    typeof import("./load-owned-board-cold-summary")
  >("./load-owned-board-cold-summary");
  return {
    ...actual,
    loadOwnedBoardColdSummary: (
      ...args: Parameters<typeof actual.loadOwnedBoardColdSummary>
    ) => loadOwnedBoardColdSummaryMock(...args),
  };
});

const SESSION_ID = "11111111-1111-4111-8111-111111111111";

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
  overrides: Partial<OwnedBoardColdSummary> = {},
): OwnedBoardColdSummary {
  return {
    sessionId: SESSION_ID,
    status: "completed",
    stage: "done",
    isDevDemo: false,
    publicError: null,
    draftCount: 2,
    best25Targets: [makeTarget(1), makeTarget(2), makeTarget(3)],
    missingProof: [],
    targetStatuses: {},
    ...overrides,
  };
}

type Seeded = {
  store: OwnershipStore;
  userId: string;
  athleteId: string;
};

async function seedOwner(subject: string): Promise<Seeded> {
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
  return { store, userId: user.id, athleteId: athlete.id };
}

describe("getOwnedRecruitingBoardFirstPaint (cold render behavior)", () => {
  beforeEach(() => {
    authMock.mockReset();
    loadOwnedBoardColdSummaryMock.mockReset();
    loadOwnedBoardColdSummaryMock.mockResolvedValue(makeSummary());
    useOwnershipStoreForTests(createMemoryOwnershipStore());
  });

  afterEach(() => {
    useOwnershipStoreForTests(null);
    vi.clearAllMocks();
  });

  it("cold authenticated board request succeeds for the owner", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });

    const result = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    expect(result).not.toBeNull();
    expect(result!.client.status).toBe("completed");
    expect(result!.client.package?.best25Targets).toHaveLength(3);
  });

  it("resolves Clerk identity exactly once per request", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });

    await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    expect(authMock).toHaveBeenCalledTimes(1);
  });

  it("resolves athlete authorization exactly once and stays in the Neon budget", async () => {
    const { store } = await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });

    const findUser = vi.spyOn(store, "findUserByClerkSubject");
    const findSession = vi.spyOn(store, "findRecruitingSessionAthleteId");
    const findRel = vi.spyOn(store, "findActiveRelationship");

    await getOwnedRecruitingBoardFirstPaint(SESSION_ID);

    expect(findUser).toHaveBeenCalledTimes(1);
    expect(findSession).toHaveBeenCalledTimes(1);
    expect(findRel).toHaveBeenCalledTimes(1);
    // Cold path budget: ≤3 Neon HTTP calls on Workers; memory path keeps
    // one ownership triplet + one cold summary load.
    expect(OWNED_BOARD_FIRST_PAINT_MAX_NEON_CALLS).toBe(3);
    expect(loadOwnedBoardColdSummaryMock).toHaveBeenCalledTimes(1);
  });

  it("denies cross-user access to another athlete's board", async () => {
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
    expect(loadOwnedBoardColdSummaryMock).not.toHaveBeenCalled();
  });

  it("denies a signed-in user without any relationship", async () => {
    const store = getOwnershipStore();
    const user = await store.insertUser({
      email: "norel@users.internal.athletehouze",
      fullName: "No Relationship",
      clerkSubject: "user_norel",
    });
    const athlete = await store.insertAthlete({
      userId: user.id,
      displayName: "Unlinked",
      gradYear: 2027,
    });
    await store.updateRecruitingSessionAthleteId(SESSION_ID, athlete.id);
    authMock.mockResolvedValue({ userId: "user_norel" });

    await expect(
      getOwnedRecruitingBoardFirstPaint(SESSION_ID),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
  });

  it("never serves the demo athlete as an owned board", async () => {
    const store = getOwnershipStore();
    await store.insertUser({
      email: "demo@users.internal.athletehouze",
      fullName: "Demo Seeker",
      clerkSubject: "user_demo",
    });
    await store.updateRecruitingSessionAthleteId(SESSION_ID, DEMO_ATHLETE_ID);
    authMock.mockResolvedValue({ userId: "user_demo" });

    await expect(
      getOwnedRecruitingBoardFirstPaint(SESSION_ID),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
  });

  it("requests only the board surface by default (no drafts/plan hydration)", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });

    const result = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    expect(loadOwnedBoardColdSummaryMock).toHaveBeenCalledWith(SESSION_ID);
    expect(result!.client.package?.outreachDrafts).toEqual([]);
    // Board first paint returns the default tracker, not persisted plan rows.
    expect(
      Object.values(result!.client.weeklyTracker.days).every(
        (day) => day.status === "not_started" && day.notes === "",
      ),
    ).toBe(true);
    expect(result!.client.draftCount).toBe(2);
  });

  it("preserves persisted Best-target order without re-sorting", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    // Persisted order is authoritative even if ranks look shuffled.
    loadOwnedBoardColdSummaryMock.mockResolvedValue(
      makeSummary({
        best25Targets: [makeTarget(3), makeTarget(1), makeTarget(2)],
      }),
    );

    const result = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    expect(
      result!.client.package?.best25Targets.map((t) => t.targetRank),
    ).toEqual([3, 1, 2]);
  });

  it("keeps the deterministic next action stable across repeated renders", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });

    const first = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    const second = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    const actionA = decideRecruitingNextActionFromClientPackage(
      SESSION_ID,
      first!.client,
    );
    const actionB = decideRecruitingNextActionFromClientPackage(
      SESSION_ID,
      second!.client,
    );
    expect(actionA.actionKey).toBe(actionB.actionKey);
    expect(actionA.destinationRoute).toBe(actionB.destinationRoute);
  });

  it("renders the zero-target completed board honestly", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    loadOwnedBoardColdSummaryMock.mockResolvedValue(
      makeSummary({ best25Targets: [], draftCount: 0 }),
    );

    const result = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    expect(result!.client.status).toBe("completed_empty");
    expect(result!.client.package?.best25Targets).toEqual([]);
    expect(result!.client.verificationProgress.total).toBe(0);
  });

  it("marks building sessions honestly instead of crashing", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    loadOwnedBoardColdSummaryMock.mockResolvedValue(
      makeSummary({ best25Targets: [], status: "running", draftCount: 0 }),
    );

    const result = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    expect(result!.client.state).toBe("building");
    expect(result!.client.status).toBe("running");
  });

  it("serializes no private fields to the client", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });

    const result = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    const json = JSON.stringify(result!.client);
    expect(json).not.toContain("user_owner");
    expect(json).not.toContain("clerkSubject");
    expect(json).not.toContain("@users.internal.athletehouze");
    expect(json).not.toContain("intakeSnapshot");
    expect(json).not.toContain("targetExpansionReportMd");
  });

  it("creates no ownership or board mutations across repeated refreshes", async () => {
    const { store } = await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });

    const insertUser = vi.spyOn(store, "insertUser");
    const insertAthlete = vi.spyOn(store, "insertAthlete");
    const insertRelationship = vi.spyOn(store, "insertRelationship");
    const updateSession = vi.spyOn(store, "updateRecruitingSessionAthleteId");
    const insertAudit = vi.spyOn(store, "insertAudit");

    for (let i = 0; i < 3; i++) {
      await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    }

    expect(insertUser).not.toHaveBeenCalled();
    expect(insertAthlete).not.toHaveBeenCalled();
    expect(insertRelationship).not.toHaveBeenCalled();
    expect(updateSession).not.toHaveBeenCalled();
    expect(insertAudit).not.toHaveBeenCalled();
  });

  it("gates a large synthetic package without proportional CPU blowup", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const fatSummary = makeSummary({
      best25Targets: Array.from({ length: 25 }, (_, i) =>
        makeTarget(i + 1, 40),
      ),
    });
    loadOwnedBoardColdSummaryMock.mockResolvedValue(fatSummary);

    const start = performance.now();
    const result = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    const elapsed = performance.now() - start;

    expect(result!.client.package?.best25Targets).toHaveLength(25);
    // Workers-compatible budget guard: gating 25 large targets must remain a
    // constant-work projection, far below any Error 1102-equivalent threshold.
    expect(elapsed).toBeLessThan(250);
  });
});

describe("hard-refresh source contract", () => {
  const route = readFileSync(
    path.join(
      process.cwd(),
      "src/app/api/recruiting-board/[sessionId]/route.ts",
    ),
    "utf8",
  );
  const service = readFileSync(
    path.join(
      process.cwd(),
      "src/lib/recruiting-board/owned-board-first-paint.ts",
    ),
    "utf8",
  );
  const cold = readFileSync(
    path.join(
      process.cwd(),
      "src/lib/recruiting-board/owned-board-first-paint-cold.ts",
    ),
    "utf8",
  );
  const coldLoader = readFileSync(
    path.join(
      process.cwd(),
      "src/lib/recruiting-board/load-owned-board-cold-summary.ts",
    ),
    "utf8",
  );

  it("board GET uses the cold-safe first-paint service by default", () => {
    expect(route).toContain("getOwnedBoardFirstPaintColdSafe");
    expect(route).not.toContain("sync-external-engine-session");
  });

  it("drafts and plan surfaces require owned session before summary hydration", () => {
    expect(route).toContain("loadOwnedBoardSummary");
    expect(route).toContain("gateBoardSummaryForClient");
    expect(route).toContain("requireApiOwnedSession");
    expect(route).toMatch(/surface === \"board\"|parseSurface/);
  });

  it("board GET never imports the external-engine sync graph", () => {
    expect(route).not.toMatch(/sync-external-engine-session/);
    expect(cold).not.toMatch(/sync-external-engine-session/);
    expect(cold).not.toMatch(/recruiting-engine/);
  });

  it("first-paint service has no demo fallback and parses no full package JSON", () => {
    expect(service).not.toContain("intake_snapshot_json");
    expect(service).not.toContain("parsePackageSummaryJson");
    expect(service).not.toMatch(/import .*(journey|passport)/i);
    expect(cold).not.toContain("parsePackageSummaryJson");
    expect(coldLoader).not.toContain("parsePackageSummaryJson");
  });

  it("cold Best 25 query is hard-capped at 25", () => {
    expect(coldLoader).toContain("OWNED_BOARD_COLD_BEST25_LIMIT");
    expect(coldLoader).toMatch(/limit \$\{OWNED_BOARD_COLD_BEST25_LIMIT\}/);
  });

  it("Workers cold path uses a combined auth+board Neon query", () => {
    expect(cold).toContain("loadColdBundleOnNeon");
    expect(cold).toContain("OWNED_BOARD_COLD_MAX_NEON_CALLS");
  });
});

describe("soft navigation and hard refresh parity", () => {
  it("gated projection is identical for the same summary regardless of entry path", () => {
    const summary: OwnedBoardColdGateInput = makeSummary({
      best25Targets: [makeTarget(2), makeTarget(1)],
    });
    const softNav = gateOwnedBoardColdClient(summary);
    const hardRefresh = gateOwnedBoardColdClient(summary);
    expect(hardRefresh.package?.best25Targets.map((t) => t.id)).toEqual(
      softNav.package?.best25Targets.map((t) => t.id),
    );
    expect(hardRefresh.verificationProgress).toEqual(
      softNav.verificationProgress,
    );
  });
});

describe("local hard-refresh stability matrix", () => {
  beforeEach(() => {
    authMock.mockReset();
    loadOwnedBoardColdSummaryMock.mockReset();
    loadOwnedBoardColdSummaryMock.mockResolvedValue(makeSummary());
    useOwnershipStoreForTests(createMemoryOwnershipStore());
  });

  afterEach(() => {
    useOwnershipStoreForTests(null);
    vi.clearAllMocks();
  });

  it("completes 10 sequential cold renders with zero hangs and unchanged order", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });

    const orders: number[][] = [];
    for (let i = 0; i < 10; i++) {
      const result = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
      expect(result).not.toBeNull();
      orders.push(
        result!.client.package!.best25Targets.map((t) => t.targetRank),
      );
    }
    expect(orders.every((o) => o.join(",") === orders[0]!.join(","))).toBe(
      true,
    );
    expect(authMock).toHaveBeenCalledTimes(10);
  });

  it("completes 10 repeated refresh-equivalent renders without mutations", async () => {
    const { store } = await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const insertAthlete = vi.spyOn(store, "insertAthlete");

    for (let i = 0; i < 10; i++) {
      const result = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
      expect(result!.client.status).toBe("completed");
    }
    expect(insertAthlete).not.toHaveBeenCalled();
  });

  it("completes 5 low-concurrency cold renders", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        getOwnedRecruitingBoardFirstPaint(SESSION_ID),
      ),
    );
    expect(results.every((r) => r?.client.status === "completed")).toBe(true);
  });

  it("handles large package, zero-target, optional failure, unauthorized, and cross-user", async () => {
    const { store } = await seedOwner("user_owner");

    authMock.mockResolvedValue({ userId: "user_owner" });
    loadOwnedBoardColdSummaryMock.mockResolvedValue(
      makeSummary({
        best25Targets: Array.from({ length: 25 }, (_, i) =>
          makeTarget(i + 1, 30),
        ),
      }),
    );
    const large = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    expect(large!.client.package?.best25Targets).toHaveLength(25);

    loadOwnedBoardColdSummaryMock.mockResolvedValue(
      makeSummary({ best25Targets: [], draftCount: 0 }),
    );
    const zero = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    expect(zero!.client.package?.best25Targets).toEqual([]);

    loadOwnedBoardColdSummaryMock.mockResolvedValue(
      makeSummary({ best25Targets: [], status: "pending", draftCount: 0 }),
    );
    const building = await getOwnedRecruitingBoardFirstPaint(SESSION_ID);
    expect(building!.client.state).toBe("building");

    await store.insertUser({
      email: "intruder@users.internal.athletehouze",
      fullName: "Intruder",
      clerkSubject: "user_intruder",
    });
    authMock.mockResolvedValue({ userId: "user_intruder" });
    await expect(
      getOwnedRecruitingBoardFirstPaint(SESSION_ID),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);

    authMock.mockResolvedValue({ userId: "user_nobody" });
    await store.insertUser({
      email: "nobody@users.internal.athletehouze",
      fullName: "Nobody",
      clerkSubject: "user_nobody",
    });
    await expect(
      getOwnedRecruitingBoardFirstPaint(SESSION_ID),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
  });
});
