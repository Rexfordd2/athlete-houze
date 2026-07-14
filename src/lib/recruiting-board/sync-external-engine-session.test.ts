import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { readFileSync } from "node:fs";
import {
  parsedWeeklyPackageToEngineResult,
} from "./recruiting-engine-contract";
import { buildDevSeedWeeklyPackage, DEV_DEMO_INTAKE } from "./dev-seed-session";
import {
  createExternalRecruitingEngineClient,
  EXTERNAL_ENGINE_POLL_INTERVAL_MS,
} from "./recruiting-engine-external-adapter";
import { gatePackageForClient } from "./safety-gates";
import {
  getRecruitingSessionStore,
  resetRecruitingSessionStoreForTests,
} from "./get-session-store";
import {
  __externalEnginePollTestUtils,
  syncExternalEngineSessionIfNeeded,
} from "./sync-external-engine-session";
import type { RecruitingBoardSession } from "./types";

const TEST_SESSION_DIR = path.join(
  process.cwd(),
  ".data",
  "recruiting-board-sessions",
);

async function resetTestSessionDir(): Promise<void> {
  // Windows can briefly keep directory handles after parallel FS writes (ENOTEMPTY).
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      await rm(TEST_SESSION_DIR, { recursive: true, force: true });
      await mkdir(TEST_SESSION_DIR, { recursive: true });
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 40 * (attempt + 1)));
    }
  }
  await mkdir(TEST_SESSION_DIR, { recursive: true });
}

function makeBuildingExternalSession(
  overrides: Partial<RecruitingBoardSession> = {},
): RecruitingBoardSession {
  const now = new Date().toISOString();
  return {
    id: overrides.id ?? "sess-external-test",
    status: "running",
    stage: "queued",
    createdAt: now,
    updatedAt: now,
    intake: {
      athleteId: "athlete-external-poll",
      position: "WR",
      gradYear: "2027",
      currentLevel: "high_school",
      desiredLevels: ["college_fcs"],
      statesRegions: ["TX"],
      countryPreference: "US",
      footballType: "tackle",
      urgency: "medium",
    },
    jobLog: [],
    package: null,
    verifications: [],
    externalJobId: "job-abc",
    engineMode: "external",
    engineStatus: "queued",
    lastPolledAt: null,
    nextPollAfter: new Date(0).toISOString(),
    enginePublicError: null,
    engineInternalErrorCode: null,
    ...overrides,
  };
}

describe("durable external engine polling", () => {
  beforeEach(async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("RECRUITING_BOARD_SESSION_STORE", "json");
    vi.stubEnv("DATABASE_URL", "");
    resetRecruitingSessionStoreForTests();
    await resetTestSessionDir();
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    resetRecruitingSessionStoreForTests();
    await resetTestSessionDir();
  });

  it("marks session building after external job is queued", async () => {
    const store = getRecruitingSessionStore();
    const created = await store.createSession(DEV_DEMO_INTAKE);
    const session = makeBuildingExternalSession({
      id: created.id,
      intake: created.intake,
      engineStatus: "queued",
      status: "running",
      stage: "queued",
    });
    await store.saveSession(session);

    const client = createExternalRecruitingEngineClient({
      serviceUrl: "https://engine.example.com",
      serviceToken: "token",
      fetchImpl: vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            external_job_id: "job-abc",
            status: "queued",
            created_at: "2026-07-10T00:00:00.000Z",
            updated_at: "2026-07-10T00:00:00.000Z",
          }),
          { status: 200 },
        ),
      ),
    });

    const synced = await syncExternalEngineSessionIfNeeded(created.id, {
      client,
      now: new Date("2026-07-10T00:00:10.000Z"),
    });

    expect(synced?.status).toBe("running");
    expect(synced?.engineStatus).toBe("queued");
    expect(synced?.stage).toBe("queued");
    expect(synced?.externalJobId).toBe("job-abc");
    expect(synced?.package).toBeNull();
  });

  it("returns safe progress while the external job is running", async () => {
    const store = getRecruitingSessionStore();
    const created = await store.createSession(DEV_DEMO_INTAKE);
    await store.saveSession(
      makeBuildingExternalSession({
        id: created.id,
        intake: created.intake,
        engineStatus: "running",
        stage: "building_map",
      }),
    );

    const client = createExternalRecruitingEngineClient({
      serviceUrl: "https://engine.example.com",
      serviceToken: "token",
      fetchImpl: vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            external_job_id: "job-abc",
            status: "running",
            created_at: "2026-07-10T00:00:00.000Z",
            updated_at: "2026-07-10T00:00:05.000Z",
            progress_label: "Building opportunity map",
          }),
          { status: 200 },
        ),
      ),
    });

    const synced = await syncExternalEngineSessionIfNeeded(created.id, {
      client,
      now: new Date("2026-07-10T00:00:10.000Z"),
    });

    expect(synced?.status).toBe("running");
    expect(synced?.engineStatus).toBe("running");
    expect(synced?.package).toBeNull();
    expect(synced?.engineInternalErrorCode).toBeNull();

    const gated = gatePackageForClient(
      synced!.id,
      synced!.status,
      synced!.stage,
      synced!.package,
      synced!.verifications,
      synced!.enginePublicError ?? synced!.error,
    );
    expect(gated.error).toBeUndefined();
    expect(JSON.stringify(gated)).not.toMatch(
      /external_job_id|engine_internal|stack|job-abc/i,
    );
  });

  it("saves the sanitized package when the external job completes", async () => {
    const store = getRecruitingSessionStore();
    const created = await store.createSession(DEV_DEMO_INTAKE);
    await store.saveSession(
      makeBuildingExternalSession({
        id: created.id,
        intake: created.intake,
      }),
    );

    const engineResult = parsedWeeklyPackageToEngineResult(
      buildDevSeedWeeklyPackage(created.intake.athleteId),
    );
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            external_job_id: "job-abc",
            status: "completed",
            created_at: "2026-07-10T00:00:00.000Z",
            updated_at: "2026-07-10T00:00:20.000Z",
            completed_at: "2026-07-10T00:00:20.000Z",
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(engineResult), { status: 200 }),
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

    expect(synced?.status).toBe("completed");
    expect(synced?.engineStatus).toBe("completed");
    expect(synced?.package?.best25Targets.length).toBeGreaterThan(0);
    expect(synced?.package?.readmeWeeklyUseMd).toBe("");
    expect(synced?.package?.targetExpansionReportMd).toBe("");
    expect(synced?.nextPollAfter).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const gated = gatePackageForClient(
      synced!.id,
      synced!.status,
      synced!.stage,
      synced!.package,
      synced!.verifications,
      synced!.error,
    );
    expect(gated.package).not.toHaveProperty("readmeWeeklyUseMd");
    expect(gated.package).not.toHaveProperty("targetExpansionReportMd");
    expect(JSON.stringify(gated)).not.toMatch(
      /externalJobId|engineInternalErrorCode|job-abc/i,
    );
  });

  it("stores a safe public error when the external job fails", async () => {
    const store = getRecruitingSessionStore();
    const created = await store.createSession(DEV_DEMO_INTAKE);
    await store.saveSession(
      makeBuildingExternalSession({
        id: created.id,
        intake: created.intake,
      }),
    );

    const client = createExternalRecruitingEngineClient({
      serviceUrl: "https://engine.example.com",
      serviceToken: "token",
      fetchImpl: vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            external_job_id: "job-abc",
            status: "failed",
            created_at: "2026-07-10T00:00:00.000Z",
            updated_at: "2026-07-10T00:00:08.000Z",
            failed_at: "2026-07-10T00:00:08.000Z",
            public_error: "Your recruiting board build could not be completed.",
            retryable: true,
          }),
          { status: 200 },
        ),
      ),
    });

    const synced = await syncExternalEngineSessionIfNeeded(created.id, {
      client,
      now: new Date("2026-07-10T00:00:10.000Z"),
    });

    expect(synced?.status).toBe("failed");
    expect(synced?.engineStatus).toBe("failed");
    expect(synced?.enginePublicError).toBe(
      "Your recruiting board build could not be completed.",
    );
    expect(synced?.engineInternalErrorCode).toBe(
      "RECRUITING_ENGINE_EXTERNAL_JOB_FAILED",
    );

    const gated = gatePackageForClient(
      synced!.id,
      synced!.status,
      synced!.stage,
      synced!.package,
      synced!.verifications,
      synced!.enginePublicError ?? synced!.error,
    );
    expect(gated.error).toBe(
      "Your recruiting board build could not be completed.",
    );
    expect(JSON.stringify(gated)).not.toMatch(
      /RECRUITING_ENGINE_EXTERNAL_JOB_FAILED|stack|traceback/i,
    );
  });

  it("throttles polling until next_poll_after has passed", async () => {
    const store = getRecruitingSessionStore();
    const created = await store.createSession(DEV_DEMO_INTAKE);
    const future = new Date("2026-07-10T00:01:00.000Z").toISOString();
    await store.saveSession(
      makeBuildingExternalSession({
        id: created.id,
        intake: created.intake,
        nextPollAfter: future,
      }),
    );

    const fetchMock = vi.fn();
    const client = createExternalRecruitingEngineClient({
      serviceUrl: "https://engine.example.com",
      serviceToken: "token",
      fetchImpl: fetchMock,
    });

    const beforeDue = await syncExternalEngineSessionIfNeeded(created.id, {
      client,
      now: new Date("2026-07-10T00:00:30.000Z"),
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(beforeDue?.engineStatus).toBe("queued");

    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          external_job_id: "job-abc",
          status: "running",
          created_at: "2026-07-10T00:00:00.000Z",
          updated_at: "2026-07-10T00:01:00.000Z",
        }),
        { status: 200 },
      ),
    );

    const afterDue = await syncExternalEngineSessionIfNeeded(created.id, {
      client,
      now: new Date("2026-07-10T00:01:00.000Z"),
      pollIntervalMs: EXTERNAL_ENGINE_POLL_INTERVAL_MS,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(afterDue?.engineStatus).toBe("running");
    expect(afterDue?.lastPolledAt).toBe("2026-07-10T00:01:00.000Z");
    expect(Date.parse(afterDue!.nextPollAfter!)).toBeGreaterThan(
      Date.parse("2026-07-10T00:01:00.000Z"),
    );
  });

  it("fails safely when external mode is set without a job id", async () => {
    const store = getRecruitingSessionStore();
    const created = await store.createSession(DEV_DEMO_INTAKE);
    await store.saveSession(
      makeBuildingExternalSession({
        id: created.id,
        intake: created.intake,
        externalJobId: null,
      }),
    );

    const fetchMock = vi.fn();
    const client = createExternalRecruitingEngineClient({
      serviceUrl: "https://engine.example.com",
      serviceToken: "token",
      fetchImpl: fetchMock,
    });

    const synced = await syncExternalEngineSessionIfNeeded(created.id, {
      client,
      now: new Date("2026-07-10T00:00:10.000Z"),
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(synced?.status).toBe("failed");
    expect(synced?.engineInternalErrorCode).toBe(
      "RECRUITING_ENGINE_EXTERNAL_JOB_ID_MISSING",
    );
    expect(synced?.enginePublicError).not.toMatch(/stack|null|undefined/i);

    const gated = gatePackageForClient(
      synced!.id,
      synced!.status,
      synced!.stage,
      synced!.package,
      synced!.verifications,
      synced!.enginePublicError ?? synced!.error,
    );
    expect(gated.error).toBeTruthy();
    expect(JSON.stringify(gated)).not.toMatch(
      /RECRUITING_ENGINE_EXTERNAL_JOB_ID_MISSING|externalJobId/i,
    );
  });

  it("keeps technical engine metadata out of the client payload", async () => {
    const gated = gatePackageForClient(
      "sess-1",
      "failed",
      "building_map",
      null,
      [],
      "Your recruiting board build could not be completed.",
    );

    expect(gated.error).toBe(
      "Your recruiting board build could not be completed.",
    );
    expect(gated).not.toHaveProperty("externalJobId");
    expect(gated).not.toHaveProperty("engineInternalErrorCode");
    expect(gated).not.toHaveProperty("engineStatus");
    expect(gated).not.toHaveProperty("nextPollAfter");
    expect(gated).not.toHaveProperty("lastPolledAt");
    expect(JSON.stringify(gated)).not.toMatch(/stack|traceback|internal_error/i);
  });

  it("exposes throttle helper behavior for unit checks", () => {
    const session = makeBuildingExternalSession({
      nextPollAfter: "2026-07-10T00:00:05.000Z",
    });
    expect(
      __externalEnginePollTestUtils.shouldPollExternalSession(
        session,
        Date.parse("2026-07-10T00:00:04.000Z"),
      ),
    ).toBe(false);
    expect(
      __externalEnginePollTestUtils.shouldPollExternalSession(
        session,
        Date.parse("2026-07-10T00:00:05.000Z"),
      ),
    ).toBe(true);
  });
});

describe("external poll import boundaries", () => {
  const repoRoot = path.resolve(__dirname, "../../..");

  it("keeps sync-external-engine-session off Node-only local engine modules", () => {
    const source = readFileSync(
      path.join(
        repoRoot,
        "src/lib/recruiting-board/sync-external-engine-session.ts",
      ),
      "utf8",
    );
    expect(source).not.toMatch(/engine-runner|athlete-csv|parse-weekly-package/);
    expect(source).not.toMatch(/node:child_process|node:fs|node:path/);
    expect(source).not.toMatch(/recruiting-engine-local-adapter/);
  });

  it("keeps the session GET route off Node-only local engine modules", () => {
    const source = readFileSync(
      path.join(
        repoRoot,
        "src/app/api/recruiting-board/[sessionId]/route.ts",
      ),
      "utf8",
    );
    expect(source).not.toMatch(/engine-runner|athlete-csv|parse-weekly-package/);
    expect(source).not.toMatch(/recruiting-engine-local-adapter/);
    expect(source).toContain("syncExternalEngineSessionIfNeeded");
  });
});
