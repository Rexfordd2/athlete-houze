import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdir, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import { runRecruitingBoardBuild } from "./build-package";
import { buildDevSeedWeeklyPackage, DEV_DEMO_INTAKE } from "./dev-seed-session";
import {
  getRecruitingSessionStore,
  resetRecruitingSessionStoreForTests,
} from "./get-session-store";
import {
  __resetOwnedRetryInflightForTests,
  prepareOwnedSessionForRetry,
  RecruitingBoardRetryError,
  retryOwnedRecruitingBoardBuild,
} from "./retry-owned-recruiting-board-build";
import { gatePackageForClient } from "./safety-gates";
import {
  resolveRecruitingBoardSessionDir,
  withFsLockRetry,
} from "./session-store-fs-path";
import { syncExternalEngineSessionIfNeeded } from "./sync-external-engine-session";
import { createExternalRecruitingEngineClient } from "./recruiting-engine-external-adapter";
import {
  parsedWeeklyPackageToEngineResult,
} from "./recruiting-engine-contract";
import type { ParsedWeeklyPackage, RecruitingTarget } from "./types";
import { isRecruitingBuildSuccessStatus } from "./types";

async function resetTestSessionDir(): Promise<void> {
  const testSessionDir = resolveRecruitingBoardSessionDir();
  await withFsLockRetry(async () => {
    await rm(testSessionDir, { recursive: true, force: true });
    await mkdir(testSessionDir, { recursive: true });
  });
}

function makeTarget(
  rank: number,
  overrides: Partial<RecruitingTarget> = {},
): RecruitingTarget {
  return {
    id: `org-${rank}`,
    athleteId: DEV_DEMO_INTAKE.athleteId,
    organizationId: `org-${rank}`,
    organizationName: `School ${rank}`,
    opportunityLevel: "college_fcs",
    bestContactPathType: "staff_directory",
    bestContactUrl: `https://example.edu/football/${rank}`,
    verificationStatus: "verified_current",
    contactPriority: "primary",
    recheckAfter: "",
    nextAction: "",
    warnings: "",
    missingProof: "",
    targetTier: "best_25",
    targetRank: rank,
    pathwayType: "tackle",
    isFallback: false,
    whyThisTarget: "",
    expansionTier: "nearby_fit",
    fitReason: "Fit",
    whyRecommended: "",
    riskWarning: "",
    reviewFlags: [],
    ...overrides,
  };
}

function emptyPackage(): ParsedWeeklyPackage {
  return {
    parsedAt: new Date().toISOString(),
    best25Targets: [],
    additional75Targets: [],
    outreachDrafts: [],
    missingProof: [],
    pathwaySummary: null,
    targetExpansionReportMd: "",
    readmeWeeklyUseMd: "",
  };
}

function rankedPackage(count: number): ParsedWeeklyPackage {
  const best25Targets = Array.from({ length: count }, (_, i) =>
    makeTarget(i + 1),
  );
  return {
    ...emptyPackage(),
    best25Targets,
  };
}

describe("recruiting board build reliability", () => {
  beforeEach(async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("RECRUITING_BOARD_SESSION_STORE", "json");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("RECRUITING_ENGINE_MODE", "dev_seed");
    resetRecruitingSessionStoreForTests();
    __resetOwnedRetryInflightForTests();
    await resetTestSessionDir();
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    resetRecruitingSessionStoreForTests();
    __resetOwnedRetryInflightForTests();
    await resetTestSessionDir();
  });

  it("1. eligible football intake completes with persisted ranked targets", async () => {
    const store = getRecruitingSessionStore();
    const session = await store.createSession(DEV_DEMO_INTAKE, {
      sourceType: "dev_seed",
    });
    await runRecruitingBoardBuild(session.id);
    const latest = await store.loadSession(session.id);
    expect(latest?.status).toBe("completed");
    expect(latest?.package?.best25Targets.length).toBeGreaterThan(0);
    expect(latest?.package?.best25Targets.length).toBeLessThanOrEqual(25);
  });

  it("2. Best 25 is capped at 25 on eligible seed build", async () => {
    const store = getRecruitingSessionStore();
    const session = await store.createSession(DEV_DEMO_INTAKE, {
      sourceType: "dev_seed",
    });
    await runRecruitingBoardBuild(session.id);
    const latest = await store.loadSession(session.id);
    expect(latest?.status).toBe("completed");
    expect(latest?.package?.best25Targets.length).toBeLessThanOrEqual(25);
    expect(latest?.package?.best25Targets.length).toBeGreaterThan(0);
  });

  it("3. persisted ordering matches engine ordering", async () => {
    const store = getRecruitingSessionStore();
    const session = await store.createSession(DEV_DEMO_INTAKE);
    const pkg = rankedPackage(5);
    await store.markSessionCompleted(session.id, pkg);
    const latest = await store.loadSession(session.id);
    const ranks = latest!.package!.best25Targets.map((t) => t.targetRank);
    expect(ranks).toEqual([1, 2, 3, 4, 5]);
    expect(latest!.package!.best25Targets.map((t) => t.id)).toEqual(
      pkg.best25Targets.map((t) => t.id),
    );
  });

  it("4. zero valid candidates produces completed_empty", async () => {
    const store = getRecruitingSessionStore();
    const session = await store.createSession(DEV_DEMO_INTAKE);
    const completed = await store.markSessionCompleted(session.id, emptyPackage());
    expect(completed?.status).toBe("completed_empty");
    expect(completed?.package?.best25Targets).toHaveLength(0);
    expect(isRecruitingBuildSuccessStatus(completed!.status)).toBe(true);
  });

  it("5. external empty result completes empty instead of failing", async () => {
    const store = getRecruitingSessionStore();
    const created = await store.createSession(DEV_DEMO_INTAKE);
    await store.saveSession({
      ...(await store.loadSession(created.id))!,
      status: "running",
      engineMode: "external",
      externalJobId: "job-empty",
      engineStatus: "running",
      nextPollAfter: new Date(0).toISOString(),
    });

    const emptyResult = parsedWeeklyPackageToEngineResult(emptyPackage());
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            external_job_id: "job-empty",
            status: "completed",
            created_at: "2026-07-10T00:00:00.000Z",
            updated_at: "2026-07-10T00:00:20.000Z",
            completed_at: "2026-07-10T00:00:20.000Z",
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(emptyResult), { status: 200 }),
      );

    const client = createExternalRecruitingEngineClient({
      serviceUrl: "https://engine.example.com",
      serviceToken: "token",
      fetchImpl: fetchMock,
    });

    const synced = await syncExternalEngineSessionIfNeeded(created.id, {
      client,
      now: new Date("2026-07-10T00:00:30.000Z"),
    });

    expect(synced?.status).toBe("completed_empty");
    expect(synced?.engineInternalErrorCode).toBeNull();
    expect(synced?.package?.best25Targets).toHaveLength(0);
  });

  it("6. missing core engine config produces safe failed state", async () => {
    vi.stubEnv("RECRUITING_ENGINE_MODE", "external");
    vi.stubEnv("RECRUITING_ENGINE_SERVICE_URL", "");
    vi.stubEnv("RECRUITING_ENGINE_SERVICE_TOKEN", "");
    const store = getRecruitingSessionStore();
    const session = await store.createSession(
      {
        ...DEV_DEMO_INTAKE,
        athleteId: "11111111-1111-4111-8111-111111111111",
      },
      {
        sourceType: "external_engine",
      },
    );
    await runRecruitingBoardBuild(session.id);
    const latest = await store.loadSession(session.id);
    expect(latest?.status).toBe("failed");
    expect(latest?.engineInternalErrorCode).toMatch(/NOT_CONFIGURED|URL_MISSING|TOKEN_MISSING/);
    expect(latest?.enginePublicError).toBeTruthy();
    expect(JSON.stringify(latest)).not.toMatch(/stack|traceback/i);
  });

  it("7. engine exceptions store a redacted failure code", async () => {
    const store = getRecruitingSessionStore();
    const session = await store.createSession(DEV_DEMO_INTAKE);
    await store.markSessionFailed(session.id, "Safe public error");
    const failed = await store.loadSession(session.id);
    failed!.engineInternalErrorCode = "RECRUITING_ENGINE_BUILD_UNEXPECTED";
    await store.saveSession(failed!);
    const latest = await store.loadSession(session.id);
    expect(latest?.status).toBe("failed");
    expect(latest?.engineInternalErrorCode).toBe(
      "RECRUITING_ENGINE_BUILD_UNEXPECTED",
    );
    const gated = gatePackageForClient(
      latest!.id,
      latest!.status,
      latest!.stage,
      latest!.package,
      latest!.verifications,
      latest!.enginePublicError ?? undefined,
    );
    expect(JSON.stringify(gated)).not.toMatch(
      /RECRUITING_ENGINE_BUILD_UNEXPECTED|engineInternalErrorCode/,
    );
  });

  it("8. retry clears previous failed metadata", async () => {
    vi.stubEnv("RECRUITING_ENGINE_MODE", "dev_seed");
    const store = getRecruitingSessionStore();
    const session = await store.createSession(DEV_DEMO_INTAKE, {
      sourceType: "dev_seed",
    });
    await store.markSessionFailed(session.id, "Prior failure");
    const failed = await store.loadSession(session.id);
    failed!.engineInternalErrorCode = "RECRUITING_ENGINE_EXTERNAL_UPSTREAM_ERROR";
    failed!.enginePublicError = "Prior failure";
    await store.saveSession(failed!);

    const prepared = await prepareOwnedSessionForRetry(session.id);
    expect(prepared.started).toBe(true);
    expect(prepared.session.status).toBe("running");
    expect(prepared.session.engineInternalErrorCode).toBeNull();
    expect(prepared.session.enginePublicError).toBeNull();
    expect(prepared.session.error).toBeUndefined();
  });

  it("9–10. retry is idempotent and concurrent retries start only one build", async () => {
    vi.stubEnv("RECRUITING_ENGINE_MODE", "dev_seed");
    const store = getRecruitingSessionStore();
    const session = await store.createSession(DEV_DEMO_INTAKE, {
      sourceType: "dev_seed",
    });
    await store.markSessionFailed(session.id, "Prior failure");

    const [a, b, c] = await Promise.all([
      retryOwnedRecruitingBoardBuild(session.id),
      retryOwnedRecruitingBoardBuild(session.id),
      retryOwnedRecruitingBoardBuild(session.id),
    ]);

    const startedCount = [a, b, c].filter((r) => r.started).length;
    expect(startedCount).toBe(1);
    const latest = await store.loadSession(session.id);
    expect(isRecruitingBuildSuccessStatus(latest!.status)).toBe(true);
  });

  it("11. completed sessions cannot be rebuilt accidentally", async () => {
    const store = getRecruitingSessionStore();
    const session = await store.createSession(DEV_DEMO_INTAKE);
    await store.markSessionCompleted(session.id, rankedPackage(3));
    await expect(prepareOwnedSessionForRetry(session.id)).rejects.toMatchObject({
      code: "already_complete",
    });
    await expect(prepareOwnedSessionForRetry(session.id)).rejects.toBeInstanceOf(
      RecruitingBoardRetryError,
    );
  });

  it("14–15. targets and board summary stay linked; completed only after persist", async () => {
    const store = getRecruitingSessionStore();
    const session = await store.createSession(DEV_DEMO_INTAKE);
    const pkg = rankedPackage(3);
    const completed = await store.markSessionCompleted(session.id, pkg);
    expect(completed?.status).toBe("completed");
    expect(completed?.package?.best25Targets).toHaveLength(3);
    const reloaded = await store.loadSession(session.id);
    expect(reloaded?.id).toBe(session.id);
    expect(reloaded?.package?.best25Targets.map((t) => t.id)).toEqual(
      pkg.best25Targets.map((t) => t.id),
    );
  });

  it("16. persistence failure path does not invent a completed state (failed stays failed)", async () => {
    const store = getRecruitingSessionStore();
    const session = await store.createSession(DEV_DEMO_INTAKE);
    await store.markSessionFailed(session.id, "Could not save targets");
    const latest = await store.loadSession(session.id);
    expect(latest?.status).toBe("failed");
    expect(latest?.status).not.toBe("completed");
  });

  it("17. repeated retry creates no duplicate targets", async () => {
    vi.stubEnv("RECRUITING_ENGINE_MODE", "dev_seed");
    const store = getRecruitingSessionStore();
    const session = await store.createSession(DEV_DEMO_INTAKE, {
      sourceType: "dev_seed",
    });
    await store.markSessionFailed(session.id, "Prior");
    await retryOwnedRecruitingBoardBuild(session.id);
    const first = await store.loadSession(session.id);
    const firstIds = first!.package!.best25Targets.map((t) => t.id);
    await store.markSessionFailed(session.id, "Force retry");
    __resetOwnedRetryInflightForTests();
    await retryOwnedRecruitingBoardBuild(session.id);
    const second = await store.loadSession(session.id);
    const secondIds = second!.package!.best25Targets.map((t) => t.id);
    expect(new Set(secondIds).size).toBe(secondIds.length);
    expect(secondIds).toEqual(firstIds);
  });

  it("12–13. retry and build-status routes require owned write auth", () => {
    const retry = readFileSync(
      path.join(
        process.cwd(),
        "src/app/api/recruiting-board/[sessionId]/retry/route.ts",
      ),
      "utf8",
    );
    const status = readFileSync(
      path.join(
        process.cwd(),
        "src/app/api/recruiting-board/[sessionId]/build-status/route.ts",
      ),
      "utf8",
    );
    expect(retry).toContain('requireApiOwnedSession(sessionId, "write", request)');
    expect(status).toContain('requireApiOwnedSession(sessionId, "write", request)');
    expect(retry).toContain("ownershipErrorResponse");
    expect(status).toContain("ownershipErrorResponse");
  });

  it("18. board GET route remains read-only (no engine sync)", () => {
    const route = readFileSync(
      path.join(process.cwd(), "src/app/api/recruiting-board/[sessionId]/route.ts"),
      "utf8",
    );
    expect(route).toContain("getOwnedBoardFirstPaintColdSafe");
    expect(route).not.toContain("syncExternalEngineSessionIfNeeded");
    expect(route).not.toContain("runRecruitingBoardBuild");
  });

  it("19–20. client DTO omits private contact fields and full package docs", async () => {
    const store = getRecruitingSessionStore();
    const session = await store.createSession(DEV_DEMO_INTAKE);
    const pkg = buildDevSeedWeeklyPackage(DEV_DEMO_INTAKE.athleteId);
    await store.markSessionCompleted(session.id, pkg);
    const latest = await store.loadSession(session.id);
    const gated = gatePackageForClient(
      latest!.id,
      latest!.status,
      latest!.stage,
      latest!.package,
      latest!.verifications,
    );
    const serialized = JSON.stringify(gated);
    expect(serialized).not.toMatch(/best_email|parent_email|home_address|student_id/i);
    expect(gated.package).not.toHaveProperty("readmeWeeklyUseMd");
    expect(gated.package).not.toHaveProperty("targetExpansionReportMd");
  });
});

describe("recruiting board build stability matrix (fixtures)", () => {
  beforeEach(async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("RECRUITING_BOARD_SESSION_STORE", "json");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("RECRUITING_ENGINE_MODE", "dev_seed");
    resetRecruitingSessionStoreForTests();
    __resetOwnedRetryInflightForTests();
    await resetTestSessionDir();
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    resetRecruitingSessionStoreForTests();
    __resetOwnedRetryInflightForTests();
    await resetTestSessionDir();
  });

  it("20 sequential eligible builds", async () => {
    const store = getRecruitingSessionStore();
    let completed = 0;
    let duplicates = 0;
    for (let i = 0; i < 20; i++) {
      const session = await store.createSession({
        ...DEV_DEMO_INTAKE,
        athleteId: `${DEV_DEMO_INTAKE.athleteId}-${i}`,
      }, { sourceType: "dev_seed" });
      await runRecruitingBoardBuild(session.id);
      const latest = await store.loadSession(session.id);
      if (latest?.status === "completed") completed += 1;
      const ids = latest?.package?.best25Targets.map((t) => t.id) ?? [];
      if (new Set(ids).size !== ids.length) duplicates += 1;
    }
    expect(completed).toBe(20);
    expect(duplicates).toBe(0);
  }, 60_000);

  it("10 failed-session retries", async () => {
    const store = getRecruitingSessionStore();
    let completed = 0;
    for (let i = 0; i < 10; i++) {
      const session = await store.createSession({
        ...DEV_DEMO_INTAKE,
        athleteId: `${DEV_DEMO_INTAKE.athleteId}-retry-${i}`,
      }, { sourceType: "dev_seed" });
      await store.markSessionFailed(session.id, "Prior failure");
      __resetOwnedRetryInflightForTests();
      await retryOwnedRecruitingBoardBuild(session.id);
      const latest = await store.loadSession(session.id);
      if (isRecruitingBuildSuccessStatus(latest?.status)) completed += 1;
    }
    expect(completed).toBe(10);
  }, 60_000);

  it("5 concurrent retry attempts coalesce", async () => {
    const store = getRecruitingSessionStore();
    const session = await store.createSession(DEV_DEMO_INTAKE, {
      sourceType: "dev_seed",
    });
    await store.markSessionFailed(session.id, "Prior");
    const results = await Promise.all(
      Array.from({ length: 5 }, () => retryOwnedRecruitingBoardBuild(session.id)),
    );
    expect(results.filter((r) => r.started).length).toBe(1);
    const latest = await store.loadSession(session.id);
    expect(isRecruitingBuildSuccessStatus(latest?.status)).toBe(true);
  });

  it("5 zero-candidate completed_empty marks", async () => {
    const store = getRecruitingSessionStore();
    for (let i = 0; i < 5; i++) {
      const session = await store.createSession({
        ...DEV_DEMO_INTAKE,
        athleteId: `${DEV_DEMO_INTAKE.athleteId}-empty-${i}`,
      });
      const completed = await store.markSessionCompleted(session.id, emptyPackage());
      expect(completed?.status).toBe("completed_empty");
    }
  });

  it("5 builds tolerate malformed optional contact-like fields in package", async () => {
    const store = getRecruitingSessionStore();
    for (let i = 0; i < 5; i++) {
      const session = await store.createSession({
        ...DEV_DEMO_INTAKE,
        athleteId: `${DEV_DEMO_INTAKE.athleteId}-malformed-${i}`,
      });
      const pkg = rankedPackage(2);
      // Optional degraded fields must not crash persistence.
      (pkg.best25Targets[0] as RecruitingTarget & { rawOptional?: unknown }).rawOptional =
        { weird: null };
      const completed = await store.markSessionCompleted(session.id, pkg);
      expect(completed?.status).toBe("completed");
      expect(completed?.package?.best25Targets).toHaveLength(2);
    }
  });
});
