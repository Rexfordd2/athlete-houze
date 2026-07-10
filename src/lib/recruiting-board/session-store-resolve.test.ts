import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildOutputCountsFromPackage,
  buildPackageSummaryFromSession,
  extractTargetState,
  parseOutputCountsJson,
  parsePackageSummaryJson,
  recruitingTargetToRow,
  scopeRecruitingBoardRowId,
  trackerToWeeklyTaskRows,
} from "./session-db-mapper";
import {
  resolveRecruitingBoardSessionStoreMode,
  resolveRecruitingBoardStorage,
  getRecruitingBoardSessionStoreWarning,
  RecruitingBoardStorageConfigError,
} from "./session-store-mode";
import { deriveRecruitingBoardSourceType } from "./session-store.types";
import { MAX_ADDITIONAL_TARGETS } from "./types";
import { resetRecruitingSessionStoreForTests } from "./get-session-store";
import { createDefaultWeeklyTracker } from "./weekly-tracker";
import type { RecruitingBoardSession, RecruitingTarget } from "./types";

function makeTarget(overrides: Partial<RecruitingTarget> = {}): RecruitingTarget {
  return {
    id: "org-1-1",
    athleteId: "athlete-1",
    organizationId: "org-1",
    organizationName: "Test University",
    opportunityLevel: "college_fcs",
    bestContactPathType: "staff_directory",
    bestContactUrl: "https://example.edu/football",
    verificationStatus: "verified_current",
    contactPriority: "primary",
    recheckAfter: "",
    nextAction: "",
    warnings: "",
    missingProof: "",
    targetTier: "best_25",
    targetRank: 1,
    pathwayType: "tackle",
    isFallback: false,
    whyThisTarget: "",
    expansionTier: "nearby_fit",
    fitReason: "Strong fit in TX region",
    whyRecommended: "",
    riskWarning: "",
    reviewFlags: [],
    ...overrides,
  };
}

describe("recruiting board storage resolver", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetRecruitingSessionStoreForTests();
  });

  it("exports recruiting board tables from schema index", async () => {
    const schema = await import("@/db/schema");
    expect(schema.recruitingBoardSessions).toBeDefined();
    expect(schema.recruitingBoardTargets).toBeDefined();
    expect(schema.recruitingBoardDrafts).toBeDefined();
    expect(schema.recruitingBoardProofGaps).toBeDefined();
    expect(schema.recruitingBoardWeeklyTasks).toBeDefined();
    expect(schema.recruitingBoardVerificationEvents).toBeDefined();
    expect(schema.recruitingBoardCoachNotes).toBeDefined();
  });

  it("uses json storage in test env by default", () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost/db");
    expect(resolveRecruitingBoardSessionStoreMode()).toBe("json");
    expect(resolveRecruitingBoardStorage()).toBe("json");
  });

  it("honors explicit json override when DATABASE_URL is set in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost/db");
    vi.stubEnv("RECRUITING_BOARD_SESSION_STORE", "json");
    expect(resolveRecruitingBoardSessionStoreMode()).toBe("json");
  });

  it("accepts legacy RECRUITING_BOARD_STORAGE=filesystem as json", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("RECRUITING_BOARD_STORAGE", "filesystem");
    expect(resolveRecruitingBoardSessionStoreMode()).toBe("json");
  });

  it("accepts legacy RECRUITING_BOARD_STORAGE=drizzle as db", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost/db");
    vi.stubEnv("RECRUITING_BOARD_STORAGE", "drizzle");
    expect(resolveRecruitingBoardSessionStoreMode()).toBe("db");
  });

  it("requires db in production when DATABASE_URL is configured", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost/db");
    expect(resolveRecruitingBoardSessionStoreMode()).toBe("db");
  });

  it("throws in production without DATABASE_URL", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", "");
    expect(() => resolveRecruitingBoardSessionStoreMode()).toThrow(
      RecruitingBoardStorageConfigError,
    );
    expect(() => resolveRecruitingBoardSessionStoreMode()).toThrow(/DATABASE_URL/);
  });

  it("rejects json session store in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost/db");
    vi.stubEnv("RECRUITING_BOARD_SESSION_STORE", "json");
    vi.stubEnv("RECRUITING_BOARD_STORAGE", undefined);
    expect(() => resolveRecruitingBoardSessionStoreMode()).toThrow(
      RecruitingBoardStorageConfigError,
    );
    expect(() => resolveRecruitingBoardSessionStoreMode()).toThrow(/cannot use/i);
  });

  it("rejects legacy filesystem override in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost/db");
    vi.stubEnv("RECRUITING_BOARD_SESSION_STORE", undefined);
    vi.stubEnv("RECRUITING_BOARD_STORAGE", "filesystem");
    expect(() => resolveRecruitingBoardSessionStoreMode()).toThrow(
      RecruitingBoardStorageConfigError,
    );
  });

  it("defaults to json in development without DATABASE_URL", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("RECRUITING_BOARD_SESSION_STORE", undefined);
    vi.stubEnv("RECRUITING_BOARD_STORAGE", undefined);
    expect(resolveRecruitingBoardSessionStoreMode()).toBe("json");
  });

  it("defaults to db in development when DATABASE_URL is set", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost/db");
    vi.stubEnv("RECRUITING_BOARD_SESSION_STORE", undefined);
    vi.stubEnv("RECRUITING_BOARD_STORAGE", undefined);
    expect(resolveRecruitingBoardSessionStoreMode()).toBe("db");
  });

  it("warns when json store is used with external engine (production-like QA)", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("RECRUITING_BOARD_SESSION_STORE", "json");
    vi.stubEnv("RECRUITING_ENGINE_MODE", "external");
    expect(resolveRecruitingBoardSessionStoreMode()).toBe("json");
    expect(getRecruitingBoardSessionStoreWarning("json")).toMatch(/production-like/i);
  });

  it("does not warn for json store in plain local demos", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("RECRUITING_BOARD_SESSION_STORE", "json");
    vi.stubEnv("RECRUITING_ENGINE_MODE", "local");
    vi.stubEnv("APP_ENV", "local");
    expect(getRecruitingBoardSessionStoreWarning("json")).toBeNull();
  });
});

describe("deriveRecruitingBoardSourceType", () => {
  it("keeps external_engine when engineMode/externalJobId are set", () => {
    expect(
      deriveRecruitingBoardSourceType({
        engineMode: "external",
        externalJobId: "job-1",
      }),
    ).toBe("external_engine");
    expect(
      deriveRecruitingBoardSourceType({
        sourceType: "external_engine",
        engineMode: "external",
      }),
    ).toBe("external_engine");
  });

  it("does not overwrite remembered external_engine with local default", () => {
    expect(
      deriveRecruitingBoardSourceType({
        sourceType: "external_engine",
      }),
    ).toBe("external_engine");
  });

  it("maps local and dev_seed correctly", () => {
    expect(deriveRecruitingBoardSourceType({ engineMode: "local" })).toBe(
      "local_engine",
    );
    expect(deriveRecruitingBoardSourceType({ isDevDemo: true })).toBe("dev_seed");
    expect(deriveRecruitingBoardSourceType({ engineMode: "dev_seed" })).toBe(
      "dev_seed",
    );
  });

  it("documents additional targets as a soft cap of 75", () => {
    expect(MAX_ADDITIONAL_TARGETS).toBe(75);
  });
});

describe("session db mapper", () => {
  it("extracts state codes from fit reason", () => {
    expect(extractTargetState(makeTarget({ fitReason: "Strong fit in TX region" }))).toBe("TX");
    expect(extractTargetState(makeTarget({ fitReason: "National reach" }))).toBeNull();
  });

  it("round-trips package summary and output counts", () => {
    const session: RecruitingBoardSession = {
      id: "session-1",
      status: "running",
      stage: "building_map",
      createdAt: "2026-07-01T00:00:00.000Z",
      updatedAt: "2026-07-01T00:00:00.000Z",
      intake: {
        athleteId: "athlete-1",
        position: "WR",
        gradYear: "2027",
        currentLevel: "high_school",
        desiredLevels: ["college_fcs"],
        statesRegions: ["TX"],
        countryPreference: "US",
        footballType: "tackle",
        urgency: "medium",
      },
      jobLog: ["[2026-07-01T00:00:00.000Z] started"],
      package: {
        parsedAt: "2026-07-01T00:00:00.000Z",
        best25Targets: [makeTarget()],
        additional75Targets: [],
        outreachDrafts: [],
        missingProof: [],
        pathwaySummary: null,
        targetExpansionReportMd: "",
        readmeWeeklyUseMd: "",
      },
      verifications: [],
      weeklyTracker: createDefaultWeeklyTracker(),
    };

    const summary = buildPackageSummaryFromSession(session);
    const parsedSummary = parsePackageSummaryJson(summary as unknown as Record<string, unknown>);
    expect(parsedSummary.stage).toBe("building_map");
    expect(parsedSummary.jobLog).toHaveLength(1);

    const counts = buildOutputCountsFromPackage(session.package);
    const parsedCounts = parseOutputCountsJson(counts as unknown as Record<string, unknown>);
    expect(parsedCounts.best25).toBe(1);
  });

  it("maps weekly tracker plan to task rows", () => {
    const tracker = createDefaultWeeklyTracker();
    tracker.days.day1.status = "done";
    tracker.days.day1.notes = "Checked top schools";

    const rows = trackerToWeeklyTaskRows("session-1", tracker);
    expect(rows).toHaveLength(5);
    expect(rows.find((row) => row.stepKey === "day1")?.status).toBe("done");
    expect(rows.find((row) => row.stepKey === "day1")?.notes).toBe("Checked top schools");
  });

  it("scopes target row ids by session to avoid cross-session PK collisions", () => {
    expect(scopeRecruitingBoardRowId("sess-a", "org-1-1")).toBe("sess-a:org-1-1");
    expect(scopeRecruitingBoardRowId("sess-a", "sess-a:org-1-1")).toBe("sess-a:org-1-1");

    const row = recruitingTargetToRow(
      "sess-b",
      makeTarget({ id: "org-buffalo-bills-1" }),
      "best_25",
      "new",
      null,
      null,
    );
    expect(row.id).toBe("sess-b:org-buffalo-bills-1");
  });
});
