/**
 * First-paint API regression suite for owned Recruiting Board GET
 * `/api/recruiting-board/[sessionId]`.
 *
 * Guards the pre-fix 5xx on malformed session selectors (Postgres uuid cast)
 * and the safe result contract for owned / empty / degraded / unauthorized paths.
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
import { GET as boardGet } from "@/app/api/recruiting-board/[sessionId]/route";
import {
  getOwnedRecruitingBoardFirstPaint,
} from "@/lib/recruiting-board/owned-board-first-paint";
import {
  gateBoardSummaryForClient,
  OWNED_BOARD_BEST25_LIMIT,
  type OwnedBoardSummary,
} from "@/lib/recruiting-board/load-owned-board-summary";
import {
  InvalidRecruitingSessionIdError,
  isInvalidUuidDatabaseError,
  isRecruitingSessionIdFormat,
  normalizeRecruitingSessionId,
} from "@/lib/recruiting-board/session-id";
import { recruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";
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

const SESSION_ID = "44444444-4444-4444-8444-444444444444";

function read(rel: string) {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

function makeTarget(rank: number): RecruitingTarget {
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
    whyThisTarget: "Fit",
    expansionTier: "",
    fitReason: "Reason",
    whyRecommended: "Fit",
    riskWarning: "",
    reviewFlags: [],
  } as RecruitingTarget;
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
    best25Targets: [makeTarget(1), makeTarget(2)],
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
  return boardGet(new Request(`https://preview.test/api/recruiting-board/${sessionId}`), {
    params: Promise.resolve({ sessionId }),
  });
}

describe("session-id format contract", () => {
  it("accepts canonical UUIDs and rejects malformed selectors", () => {
    expect(isRecruitingSessionIdFormat(SESSION_ID)).toBe(true);
    expect(normalizeRecruitingSessionId(` ${SESSION_ID} `)).toBe(
      SESSION_ID.toLowerCase(),
    );
    expect(isRecruitingSessionIdFormat("not-a-uuid")).toBe(false);
    expect(normalizeRecruitingSessionId("not-a-uuid")).toBeNull();
    expect(isInvalidUuidDatabaseError(new Error("invalid input syntax for type uuid"))).toBe(
      true,
    );
  });
});

describe("GET /api/recruiting-board/[sessionId] result contract", () => {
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

  it("1. existing owned session returns 200 ready", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const res = await callGet(SESSION_ID);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      status: string;
      package: { best25Targets: unknown[] };
    };
    expect(body.status).toBe("completed");
    expect(body.package.best25Targets).toHaveLength(2);
  });

  it("2–3. empty owned session returns honest empty package", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    loadOwnedBoardSummaryMock.mockResolvedValue(
      makeSummary({
        best25Targets: [],
        missingProof: [],
        status: "completed",
      }),
    );
    const res = await callGet(SESSION_ID);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      status: string;
      package: { best25Targets: unknown[] } | null;
    };
    expect(body.status).toBe("completed");
    expect(body.package?.best25Targets ?? []).toEqual([]);
  });

  it("4. malformed session selector returns 400 invalid_session", async () => {
    authMock.mockResolvedValue({ userId: "user_owner" });
    const res = await callGet("not-a-uuid");
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string; code: string };
    expect(body.code).toBe("invalid_session");
    expect(loadOwnedBoardSummaryMock).not.toHaveBeenCalled();
  });

  it("5. unauthenticated request returns 401", async () => {
    authMock.mockResolvedValue({ userId: null });
    authMock.mockImplementation(async () => {
      throw Object.assign(new Error("Authentication required"), {
        name: "AuthenticationRequiredError",
      });
    });
    const res = await callGet(SESSION_ID);
    expect(res.status).toBe(401);
  });

  it("6–7. cross-user and missing session fail closed (existence-hiding 404)", async () => {
    await seedOwner("user_owner");
    const store = getOwnershipStore();
    await store.insertUser({
      email: "intruder@users.internal.athletehouze",
      fullName: "Intruder",
      clerkSubject: "user_intruder",
    });
    authMock.mockResolvedValue({ userId: "user_intruder" });
    const cross = await callGet(SESSION_ID);
    expect(cross.status).toBe(404);

    authMock.mockResolvedValue({ userId: "user_owner" });
    const missing = await callGet("55555555-5555-4555-8555-555555555555");
    expect(missing.status).toBe(404);
  });

  it("8. optional-data degraded summary still returns 200", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    loadOwnedBoardSummaryMock.mockResolvedValue(
      makeSummary({ optionalDegraded: true, best25Targets: [makeTarget(1)] }),
    );
    const res = await callGet(SESSION_ID);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { optionalDegraded?: boolean };
    expect(body.optionalDegraded).toBe(true);
  });

  it("9. core Neon timeout maps to redacted 503", () => {
    const res = recruitingBoardStoreErrorResponse(
      new Error("operation timed out after 6000ms"),
      "Could not load your board.",
    );
    expect(res.status).toBe(503);
  });

  it("10–11. DTO is JSON-serializable; store errors map invalid uuid to 400", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const res = await callGet(SESSION_ID);
    const text = await res.text();
    expect(() => JSON.parse(text)).not.toThrow();
    const mapped = recruitingBoardStoreErrorResponse(
      new Error("invalid input syntax for type uuid: \"not-a-uuid\""),
      "Could not load your board.",
    );
    expect(mapped.status).toBe(400);
  });

  it("12–14. ordering preserved and target limit bounded", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    loadOwnedBoardSummaryMock.mockResolvedValue(
      makeSummary({
        best25Targets: [makeTarget(3), makeTarget(1), makeTarget(2)],
      }),
    );
    const res = await callGet(SESSION_ID);
    const body = (await res.json()) as {
      package: { best25Targets: Array<{ targetRank: number }> };
    };
    expect(body.package.best25Targets.map((t) => t.targetRank)).toEqual([
      3, 1, 2,
    ]);
    expect(body.package.best25Targets.length).toBeLessThanOrEqual(
      OWNED_BOARD_BEST25_LIMIT,
    );
  });

  it("15–16. route source never loads full package/drafts/plan/Journey/Passport", () => {
    const route = read("src/app/api/recruiting-board/[sessionId]/route.ts");
    expect(route).toContain("getOwnedRecruitingBoardFirstPaint");
    expect(route).not.toMatch(/parsePackageSummaryJson|intake_snapshot_json/);
    expect(route).not.toMatch(/from\s+["']@\/lib\/(athlete-journey|passport)/);
  });

  it("17–18. repeated owned GETs create no ownership mutations", async () => {
    const { store } = await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const insertAthlete = vi.spyOn(store, "insertAthlete");
    const insertRel = vi.spyOn(store, "insertRelationship");
    for (let i = 0; i < 5; i++) {
      const res = await callGet(SESSION_ID);
      expect(res.status).toBe(200);
    }
    expect(insertAthlete).not.toHaveBeenCalled();
    expect(insertRel).not.toHaveBeenCalled();
  });

  it("19. private identifiers are not present in the public DTO", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const res = await callGet(SESSION_ID);
    const text = await res.text();
    expect(text).not.toContain("user_owner");
    expect(text).not.toContain("clerkSubject");
    expect(text).not.toContain("@users.internal.athletehouze");
  });

  it("pre-fix malformed selector would throw InvalidRecruitingSessionIdError from access helper", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    await expect(
      getOwnedRecruitingBoardFirstPaint("not-a-uuid"),
    ).rejects.toBeInstanceOf(InvalidRecruitingSessionIdError);
  });
});

describe("first-paint API local stability matrix", () => {
  beforeEach(() => {
    authMock.mockReset();
    loadOwnedBoardSummaryMock.mockReset();
    loadOwnedBoardSummaryMock.mockResolvedValue(
      makeSummary({
        best25Targets: [makeTarget(2), makeTarget(1)],
      }),
    );
    useOwnershipStoreForTests(createMemoryOwnershipStore());
  });

  afterEach(() => {
    useOwnershipStoreForTests(null);
    vi.clearAllMocks();
  });

  it("20 sequential owned-session API requests succeed", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    for (let i = 0; i < 20; i++) {
      const res = await callGet(SESSION_ID);
      expect(res.status).toBe(200);
    }
  });

  it("10 missing-selector-equivalent invalid paths return 400", async () => {
    authMock.mockResolvedValue({ userId: "user_owner" });
    for (let i = 0; i < 10; i++) {
      const res = await callGet("bad");
      expect(res.status).toBe(400);
    }
  });

  it("5 low-concurrency owned requests succeed", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    const results = await Promise.all(
      Array.from({ length: 5 }, () => callGet(SESSION_ID)),
    );
    expect(results.every((r) => r.status === 200)).toBe(true);
  });

  it("5 invalid + cross-user requests stay non-5xx", async () => {
    await seedOwner("user_owner");
    const store = getOwnershipStore();
    await store.insertUser({
      email: "intruder@users.internal.athletehouze",
      fullName: "Intruder",
      clerkSubject: "user_intruder",
    });
    for (let i = 0; i < 5; i++) {
      authMock.mockResolvedValue({ userId: "user_owner" });
      expect((await callGet("nope")).status).toBe(400);
    }
    authMock.mockResolvedValue({ userId: "user_intruder" });
    for (let i = 0; i < 5; i++) {
      expect((await callGet(SESSION_ID)).status).toBe(404);
    }
  });

  it("legacy failed session with publicError still returns 200", async () => {
    await seedOwner("user_owner");
    authMock.mockResolvedValue({ userId: "user_owner" });
    loadOwnedBoardSummaryMock.mockResolvedValue(
      makeSummary({
        status: "failed",
        publicError: "The recruiting engine is temporarily unavailable.",
        best25Targets: [],
      }),
    );
    const res = await callGet(SESSION_ID);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; error?: string };
    expect(body.status).toBe("failed");
    expect(body.error).toContain("temporarily unavailable");
  });

  it("gated summary with Date-like values remains JSON-safe", () => {
    const gated = gateBoardSummaryForClient(
      makeSummary({
        verifications: [
          {
            targetId: `${SESSION_ID}:org-1`,
            sourceUrl: "https://example.edu",
            verifiedAt: new Date().toISOString(),
          },
        ],
      }),
    );
    expect(() => JSON.stringify(gated)).not.toThrow();
    expect(JSON.parse(JSON.stringify(gated)).verifications[0].verifiedAt).toEqual(
      expect.any(String),
    );
  });
});

describe("ownership helper rejects malformed ids without Neon", () => {
  it("throws InvalidRecruitingSessionIdError before ownership lookups", async () => {
    useOwnershipStoreForTests(createMemoryOwnershipStore());
    authMock.mockResolvedValue({ userId: "user_owner" });
    await expect(
      getOwnedRecruitingBoardFirstPaint("not-a-uuid"),
    ).rejects.toBeInstanceOf(InvalidRecruitingSessionIdError);
    useOwnershipStoreForTests(null);
  });
});
