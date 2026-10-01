import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdir, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  resetRecruitingSessionStoreForTests,
  getRecruitingSessionStore,
} from "@/lib/recruiting-board/get-session-store";
import {
  resolveRecruitingBoardSessionDir,
  withFsLockRetry,
} from "@/lib/recruiting-board/session-store-fs-path";
import type { ExternalRecruitingEngineClient } from "@/lib/recruiting-board/recruiting-engine-adapter";
import { resolvePublicGamePlanSession } from "./resolve-public-game-plan-session";
import { buildFootballGamePlan } from "./build-game-plan";

async function resetTestSessionDir(): Promise<void> {
  const testSessionDir = resolveRecruitingBoardSessionDir();
  await withFsLockRetry(async () => {
    await rm(testSessionDir, { recursive: true, force: true });
    await mkdir(testSessionDir, { recursive: true });
  });
}

describe("resolvePublicGamePlanSession", () => {
  beforeEach(async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("RECRUITING_BOARD_SESSION_STORE", "json");
    vi.stubEnv("DATABASE_URL", "");
    resetRecruitingSessionStoreForTests();
    await resetTestSessionDir();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetRecruitingSessionStoreForTests();
  });

  it("does not call the external engine for terminal failed sessions", async () => {
    const store = getRecruitingSessionStore();
    const created = await store.createSession(
      {
        athleteId: "athlete-terminal",
        position: "WR",
        gradYear: "2026",
        currentLevel: "high_school",
        desiredLevels: ["college_d2"],
        statesRegions: ["TX"],
        countryPreference: "US",
        footballType: "tackle",
        urgency: "medium",
      },
      { sourceType: "external_engine" },
    );
    created.status = "failed";
    created.engineMode = "external";
    created.engineStatus = "failed";
    created.enginePublicError = "Engine unavailable.";
    created.externalJobId = "job-should-not-poll";
    created.nextPollAfter = new Date(0).toISOString();
    await store.saveSession(created);

    const getJobStatus = vi.fn();
    const client = {
      createJob: vi.fn(),
      getJobStatus,
      getJobResult: vi.fn(),
    } as unknown as ExternalRecruitingEngineClient;

    const first = await resolvePublicGamePlanSession(created.id, { client });
    const second = await resolvePublicGamePlanSession(created.id, { client });

    expect(getJobStatus).not.toHaveBeenCalled();
    expect(first?.status).toBe("failed");
    expect(second?.status).toBe("failed");
    expect(first?.intake.athleteId).toBe("athlete-terminal");
  });

  it("calls the external engine at most once while building", async () => {
    const store = getRecruitingSessionStore();
    const created = await store.createSession(
      {
        athleteId: "athlete-building",
        position: "WR",
        gradYear: "2026",
        currentLevel: "high_school",
        desiredLevels: ["college_d2"],
        statesRegions: ["TX"],
        countryPreference: "US",
        footballType: "tackle",
        urgency: "medium",
      },
      { sourceType: "external_engine" },
    );
    created.status = "running";
    created.engineMode = "external";
    created.engineStatus = "running";
    created.externalJobId = "job-once";
    created.nextPollAfter = new Date(0).toISOString();
    await store.saveSession(created);

    const getJobStatus = vi.fn().mockResolvedValue({
      ok: true,
      jobStatus: { status: "running", progress_label: "Still building" },
    });
    const client = {
      createJob: vi.fn(),
      getJobStatus,
      getJobResult: vi.fn(),
    } as unknown as ExternalRecruitingEngineClient;

    await resolvePublicGamePlanSession(created.id, {
      client,
      now: new Date("2026-07-16T12:00:00.000Z"),
    });
    // Immediate retry is throttled by nextPollAfter — still ≤1 engine call total.
    await resolvePublicGamePlanSession(created.id, {
      client,
      now: new Date("2026-07-16T12:00:01.000Z"),
    });

    expect(getJobStatus).toHaveBeenCalledTimes(1);
  });

  it("returns honest degraded projection when engine sync is disabled", async () => {
    const store = getRecruitingSessionStore();
    const created = await store.createSession(
      {
        athleteId: "athlete-nosync",
        position: "QB",
        gradYear: "2025",
        currentLevel: "college",
        desiredLevels: ["college_fcs"],
        statesRegions: ["TX"],
        countryPreference: "US",
        footballType: "tackle",
        urgency: "high",
      },
      { sourceType: "external_engine" },
    );
    created.status = "failed";
    created.enginePublicError = "Engine timed out.";
    await store.saveSession(created);

    const session = await resolvePublicGamePlanSession(created.id, {
      allowEngineSync: false,
    });
    expect(session).not.toBeNull();
    const plan = buildFootballGamePlan({
      sessionId: session!.id,
      status: session!.status,
      stage: session!.stage,
      targets: [],
      intake: session!.intake,
      publicError: session!.enginePublicError ?? session!.error,
    });
    expect(plan.mode).toBe("engine_failed");
    expect(plan.saveUnlocks.length).toBeGreaterThan(0);
    expect(plan.targetPreview).toEqual([]);
  });

  it("keeps duplicate resolves idempotent for completed sessions", async () => {
    const store = getRecruitingSessionStore();
    const created = await store.createSession(
      {
        athleteId: "athlete-done",
        position: "RB",
        gradYear: "2024",
        currentLevel: "college",
        desiredLevels: ["college_d2"],
        statesRegions: ["OK"],
        countryPreference: "US",
        footballType: "tackle",
        urgency: "low",
      },
      { sourceType: "external_engine" },
    );
    created.status = "completed";
    created.engineMode = "external";
    created.package = null;
    await store.saveSession(created);

    const a = await resolvePublicGamePlanSession(created.id);
    const b = await resolvePublicGamePlanSession(created.id);
    expect(a?.id).toBe(b?.id);
    expect(a?.status).toBe("completed");
    expect(b?.status).toBe("completed");
  });
});

describe("public game-plan Worker boundaries", () => {
  const repoRoot = path.resolve(__dirname, "../../..");

  it("game-plan route does not import local engine filesystem paths", () => {
    const source = readFileSync(
      path.join(repoRoot, "src/app/api/football/game-plan/[sessionId]/route.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/football-contact-engine|engine-runner|node:fs|readFile/);
    expect(source).not.toMatch(/dev-seed-session/);
    expect(source).toContain("resolvePublicGamePlanSession");
    expect(source).toContain("dev-demo-guard");
  });

  it("middleware runs Clerk on /football while CPU-bypassing game-plan polls", () => {
    const source = readFileSync(
      path.join(repoRoot, "src/middleware.ts"),
      "utf8",
    );
    expect(source).toContain("isPublicFootballPage");
    expect(source).toContain("isPublicFootballApi");
    expect(source).toContain("isClerkCpuBypassSurface");
    expect(source).toMatch(
      /if \(isPublicFootballPage\(request\)\) \{\s*return nextWithBetaRobots\(request\);\s*\}/,
    );
    expect(source).toMatch(
      /if \(isClerkCpuBypassSurface\(request\)\) \{\s*return nextWithBetaRobots\(request\);\s*\}/,
    );
    expect(source).not.toContain("isAnonymousPublicSurface");
  });

  it("session store entrypoint does not statically import node:fs", () => {
    const source = readFileSync(
      path.join(repoRoot, "src/lib/recruiting-board/session-store.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/from\s+["']\.\/session-store-fs["']/);
    expect(source).not.toMatch(/node:fs/);
  });

  it("Workers reject filesystem session store backend", () => {
    const source = readFileSync(
      path.join(repoRoot, "src/lib/recruiting-board/get-session-store.ts"),
      "utf8",
    );
    expect(source).toContain("isCloudflareWorkersRuntime");
    expect(source).toMatch(/Filesystem recruiting session store is not available on Cloudflare Workers/);
  });

  it("game-plan route never creates ownership relationships", () => {
    const source = readFileSync(
      path.join(repoRoot, "src/app/api/football/game-plan/[sessionId]/route.ts"),
      "utf8",
    );
    expect(source).not.toMatch(
      /createAthleteRelationship|claimAnonymous|getOwnershipStore|createAnonymousAthleteClaim/,
    );
  });
});
