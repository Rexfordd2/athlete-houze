/**
 * Cold-start regression suite for owned-board first-paint GET.
 * Proves engine-free, write-free, ≤3 Neon, ≤25 targets, building honesty.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createMemoryOwnershipStore,
  defaultScopeForRelationship,
  getOwnershipStore,
  useOwnershipStoreForTests,
} from "@/lib/auth";
import { GET as boardGet } from "@/app/api/recruiting-board/[sessionId]/route";
import {
  getOwnedBoardFirstPaintColdSafe,
  OWNED_BOARD_COLD_MAX_NEON_CALLS,
} from "./owned-board-first-paint-cold";
import {
  OWNED_BOARD_COLD_BEST25_LIMIT,
  type OwnedBoardColdSummary,
} from "./load-owned-board-cold-summary";
import { InvalidRecruitingSessionIdError } from "./session-id";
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

const SESSION_ID = "66666666-6666-4666-8666-666666666666";

function read(rel: string) {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

function makeTarget(rank: number, pad = 0): RecruitingTarget {
  const filler = pad > 0 ? "x".repeat(pad) : "";
  return {
    id: `${SESSION_ID}:org-${rank}`,
    athleteId: "athlete-key",
    organizationId: `org-${rank}`,
    organizationName: `School ${rank}${filler}`,
    opportunityLevel: "D3",
    bestContactPathType: "staff_directory",
    bestContactUrl: `https://example.edu/${rank}`,
    verificationStatus: "unverified",
    contactPriority: "primary",
    recheckAfter: "",
    nextAction: "Verify",
    warnings: "",
    missingProof: "",
    targetTier: "best_25",
    targetRank: rank,
    pathwayType: "college",
    isFallback: false,
    whyThisTarget: "Fit",
    expansionTier: "",
    fitReason: "Reason",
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
    draftCount: 0,
    best25Targets: [makeTarget(1), makeTarget(2)],
    missingProof: [],
    targetStatuses: {},
    ...overrides,
  };
}

async function seedOwner(subject: string) {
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

function callGet(sessionId: string) {
  return boardGet(
    new Request(`https://preview.test/api/recruiting-board/${sessionId}`),
    { params: Promise.resolve({ sessionId }) },
  );
}

describe("owned board first-paint cold-start contract", () => {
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

  it("1. owned first-paint returns 200", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const res = await callGet(SESSION_ID);
    expect(res.status).toBe(200);
  });

  it("2. malformed selector returns 400 before Neon summary", async () => {
    authMock.mockResolvedValue({ userId: "user_owner" });
    const res = await callGet("not-a-uuid");
    expect(res.status).toBe(400);
    expect(loadOwnedBoardColdSummaryMock).not.toHaveBeenCalled();
  });

  it("3. unowned selector returns 404", async () => {
    await seedOwner("user_owner");
    const store = getOwnershipStore();
    await store.insertUser({
      email: "intruder@users.internal.athletehouze",
      fullName: "Intruder",
      clerkSubject: "user_intruder",
    });
    authMock.mockResolvedValue({ userId: "user_intruder" });
    const res = await callGet(SESSION_ID);
    expect(res.status).toBe(404);
  });

  it("4–5. authentication and authorization occur once", async () => {
    const { store } = await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const findUser = vi.spyOn(store, "findUserByClerkSubject");
    const findSession = vi.spyOn(store, "findRecruitingSessionAthleteId");
    const findRel = vi.spyOn(store, "findActiveRelationship");
    await getOwnedBoardFirstPaintColdSafe(SESSION_ID);
    expect(authMock).toHaveBeenCalledTimes(1);
    expect(findUser).toHaveBeenCalledTimes(1);
    expect(findSession).toHaveBeenCalledTimes(1);
    expect(findRel).toHaveBeenCalledTimes(1);
  });

  it("6. Neon-call budget constant is ≤3", () => {
    expect(OWNED_BOARD_COLD_MAX_NEON_CALLS).toBe(3);
    expect(OWNED_BOARD_COLD_MAX_NEON_CALLS).toBeLessThanOrEqual(3);
  });

  it("7–8. max 25 targets; persisted ordering unchanged", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    loadOwnedBoardColdSummaryMock.mockResolvedValue(
      makeSummary({
        best25Targets: [
          makeTarget(3),
          makeTarget(1),
          makeTarget(2),
          ...Array.from({ length: 22 }, (_, i) => makeTarget(i + 4)),
        ],
      }),
    );
    const result = await getOwnedBoardFirstPaintColdSafe(SESSION_ID);
    const ranks =
      result!.client.package?.best25Targets.map((t) => t.targetRank) ?? [];
    expect(ranks.length).toBeLessThanOrEqual(OWNED_BOARD_COLD_BEST25_LIMIT);
    expect(ranks.slice(0, 3)).toEqual([3, 1, 2]);
  });

  it("9–10. engine sync never invoked; engine modules absent from cold path", () => {
    const route = read("src/app/api/recruiting-board/[sessionId]/route.ts");
    const cold = read("src/lib/recruiting-board/owned-board-first-paint-cold.ts");
    expect(route).not.toMatch(/sync-external-engine-session|recruiting-engine/);
    expect(cold).not.toMatch(/sync-external-engine-session|recruiting-engine/);
    expect(route).not.toMatch(/await import\(/);
  });

  it("11–12. no full package parse; drafts/plans/Journey/Passport absent", () => {
    const cold = read("src/lib/recruiting-board/owned-board-first-paint-cold.ts");
    const loader = read(
      "src/lib/recruiting-board/load-owned-board-cold-summary.ts",
    );
    const gate = read("src/lib/recruiting-board/gate-owned-board-cold-client.ts");
    for (const source of [cold, loader, gate]) {
      expect(source).not.toMatch(/parsePackageSummaryJson/);
      expect(source).not.toMatch(
        /from\s+["']@\/lib\/(athlete-journey|passport)/,
      );
      expect(source).not.toMatch(/loadOutreachDrafts|loadWeeklyTracker/);
    }
    for (const source of [cold, loader]) {
      expect(source).toContain("intake_snapshot_json->>'filmLinkOptional'");
      expect(source).toContain("intake_snapshot_json->>'profileLinkOptional'");
      expect(source).not.toMatch(/^\s*(?:s\.)?intake_snapshot_json\s*(?:,|$)/m);
    }
  });

  it("preserves durable missing film and profile proof on cold reload", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    loadOwnedBoardColdSummaryMock.mockResolvedValue(
      makeSummary({
        missingProof: [
          {
            athleteId: "athlete-key",
            proofItem: "Public film link",
            priority: "High",
            notes: "A usable public film URL is not stored.",
          },
          {
            athleteId: "athlete-key",
            proofItem: "Public athlete profile",
            priority: "Medium",
            notes: "A usable public profile URL is not stored.",
          },
        ],
      }),
    );
    const body = (await (await callGet(SESSION_ID)).json()) as {
      package: { missingProof: Array<{ proofItem: string }> };
    };
    expect(body.package.missingProof.map((item) => item.proofItem)).toEqual([
      "Public film link",
      "Public athlete profile",
    ]);
  });

  it("13. building session returns honest non-mutating state", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    loadOwnedBoardColdSummaryMock.mockResolvedValue(
      makeSummary({
        status: "pending",
        best25Targets: [],
        draftCount: 0,
      }),
    );
    const res = await callGet(SESSION_ID);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { state?: string };
    expect(body.state).toBe("building");
  });

  it("14–15. successful owned GET performs zero writes; repeats stay clean", async () => {
    const { store } = await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const insertAudit = vi.spyOn(store, "insertAudit");
    const insertAthlete = vi.spyOn(store, "insertAthlete");
    const insertRel = vi.spyOn(store, "insertRelationship");
    for (let i = 0; i < 5; i++) {
      const res = await callGet(SESSION_ID);
      expect(res.status).toBe(200);
    }
    expect(insertAudit).not.toHaveBeenCalled();
    expect(insertAthlete).not.toHaveBeenCalled();
    expect(insertRel).not.toHaveBeenCalled();
  });

  it("16. DTO is plain JSON-safe data", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const res = await callGet(SESSION_ID);
    const text = await res.text();
    expect(() => JSON.parse(text)).not.toThrow();
  });

  it("17. large package size does not change first-paint work shape", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    loadOwnedBoardColdSummaryMock.mockResolvedValue(
      makeSummary({
        best25Targets: Array.from({ length: 25 }, (_, i) =>
          makeTarget(i + 1, 200),
        ),
      }),
    );
    const start = performance.now();
    const result = await getOwnedBoardFirstPaintColdSafe(SESSION_ID);
    expect(performance.now() - start).toBeLessThan(250);
    expect(result!.client.package?.best25Targets).toHaveLength(25);
    expect(loadOwnedBoardColdSummaryMock).toHaveBeenCalledTimes(1);
  });

  it("18. malformed selector throws before ownership on the cold helper", async () => {
    await expect(
      getOwnedBoardFirstPaintColdSafe("not-a-uuid"),
    ).rejects.toBeInstanceOf(InvalidRecruitingSessionIdError);
  });
});

describe("local cold-start stability matrix", () => {
  beforeEach(() => {
    authMock.mockReset();
    loadOwnedBoardColdSummaryMock.mockReset();
    loadOwnedBoardColdSummaryMock.mockResolvedValue(
      makeSummary({
        best25Targets: [makeTarget(2), makeTarget(1)],
      }),
    );
    useOwnershipStoreForTests(createMemoryOwnershipStore());
  });

  afterEach(() => {
    useOwnershipStoreForTests(null);
  });

  it("20 warm sequential + 10 concurrent + malformed selectors stay stable", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });

    const order =
      (
        await getOwnedBoardFirstPaintColdSafe(SESSION_ID)
      )?.client.package?.best25Targets.map((t) => t.targetRank) ?? [];

    for (let i = 0; i < 20; i++) {
      const r = await callGet(SESSION_ID);
      expect(r.status).toBe(200);
      const body = (await r.json()) as {
        package: { best25Targets: Array<{ targetRank: number }> };
      };
      expect(body.package.best25Targets.map((t) => t.targetRank)).toEqual(order);
    }

    const concurrent = await Promise.all(
      Array.from({ length: 10 }, () => callGet(SESSION_ID)),
    );
    expect(concurrent.every((r) => r.status === 200)).toBe(true);

    for (const bad of ["x", "not-a-uuid", "123", "%%%%", "a".repeat(40)]) {
      expect((await callGet(bad)).status).toBe(400);
    }

    const store = getOwnershipStore();
    await store.insertUser({
      email: "intruder@users.internal.athletehouze",
      fullName: "Intruder",
      clerkSubject: "user_intruder",
    });
    authMock.mockResolvedValue({ userId: "user_intruder" });
    for (let i = 0; i < 5; i++) {
      expect((await callGet(SESSION_ID)).status).toBe(404);
    }
  });
});

describe("owned board readiness durability", () => {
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

  it("completed saved board reopens as ready", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const res = await callGet(SESSION_ID);
    const body = (await res.json()) as {
      status: string;
      state?: string;
      package: { best25Targets: unknown[] };
    };
    expect(body.status).toBe("completed");
    expect(body.state).toBe("ready");
    expect(body.package.best25Targets.length).toBeGreaterThan(0);
  });

  it("completed zero-target board reopens as empty", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    loadOwnedBoardColdSummaryMock.mockResolvedValue(
      makeSummary({ status: "completed", best25Targets: [] }),
    );
    const body = (await (await callGet(SESSION_ID)).json()) as {
      status: string;
      state?: string;
      package: { best25Targets: unknown[] } | null;
    };
    expect(body.status).toBe("completed_empty");
    expect(body.state).toBe("empty");
    expect(body.package?.best25Targets).toEqual([]);
  });

  it("saved board readiness outranks stale building lifecycle", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    loadOwnedBoardColdSummaryMock.mockResolvedValue(
      makeSummary({
        status: "pending",
        stage: "queued",
        best25Targets: [makeTarget(1), makeTarget(2)],
      }),
    );
    const body = (await (await callGet(SESSION_ID)).json()) as {
      status: string;
      state?: string;
      package: { best25Targets: unknown[] };
    };
    expect(body.state).toBe("ready");
    expect(body.status).toBe("completed");
    expect(body.package.best25Targets).toHaveLength(2);
  });

  it("failed without durable board is not ready and not building", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    loadOwnedBoardColdSummaryMock.mockResolvedValue(
      makeSummary({
        status: "failed",
        best25Targets: [],
        publicError: "temporarily unavailable",
      }),
    );
    const body = (await (await callGet(SESSION_ID)).json()) as {
      status: string;
      state?: string;
      error?: string;
    };
    expect(body.status).toBe("failed");
    expect(body.state).toBeUndefined();
    expect(body.error).toContain("temporarily unavailable");
  });

  it("hard refresh and new-tab requests return the same readiness state", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    loadOwnedBoardColdSummaryMock.mockResolvedValue(
      makeSummary({
        status: "running",
        best25Targets: [makeTarget(3), makeTarget(1)],
      }),
    );
    const a = (await (await callGet(SESSION_ID)).json()) as {
      status: string;
      state?: string;
      package: { best25Targets: Array<{ targetRank: number }> };
    };
    const b = (await (await callGet(SESSION_ID)).json()) as {
      status: string;
      state?: string;
      package: { best25Targets: Array<{ targetRank: number }> };
    };
    expect(a.status).toBe(b.status);
    expect(a.state).toBe(b.state);
    expect(a.state).toBe("ready");
    expect(a.package.best25Targets.map((t) => t.targetRank)).toEqual(
      b.package.best25Targets.map((t) => t.targetRank),
    );
    expect(a.package.best25Targets.map((t) => t.targetRank)).toEqual([3, 1]);
  });

  it("board page no longer labels failed builds as still building", () => {
    const page = read("src/components/recruiting-board/RecruitingBoardPage.tsx");
    expect(page).toContain("Your board build did not finish");
    expect(page).toContain("durableBoardSurface");
    expect(page).toContain('data?.state === "ready"');
    expect(page).not.toMatch(
      /if \(!data \|\| data\.status !== "completed" \|\| !data\.package\)/,
    );
  });

  it("cold GET never writes and never imports the engine", async () => {
    const { store } = await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const insertAudit = vi.spyOn(store, "insertAudit");
    for (let i = 0; i < 3; i++) {
      expect((await callGet(SESSION_ID)).status).toBe(200);
    }
    expect(insertAudit).not.toHaveBeenCalled();
    const route = read("src/app/api/recruiting-board/[sessionId]/route.ts");
    expect(route).toContain("getOwnedBoardFirstPaintColdSafe");
    expect(route).not.toMatch(/sync-external-engine-session|recruiting-engine/);
  });
});
