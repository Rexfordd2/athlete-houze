import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  collectPackageWarnings,
  engineResultToParsedWeeklyPackage,
  intakeToEngineBuildRequest,
  isRecruitingEngineTerminalStatus,
  parsedWeeklyPackageToEngineResult,
} from "./recruiting-engine-contract";
import { buildDevSeedWeeklyPackage } from "./dev-seed-session";
import { DEV_DEMO_INTAKE } from "./dev-seed-session";
import { gatePackageForClient, sanitizePackageForClient } from "./safety-gates";

describe("recruiting engine contract", () => {
  it("maps intake to a safe public build request", () => {
    const request = intakeToEngineBuildRequest(DEV_DEMO_INTAKE);

    expect(request).toEqual({
      athlete_id: DEV_DEMO_INTAKE.athleteId,
      sport: "football",
      position: DEV_DEMO_INTAKE.position,
      grad_year: DEV_DEMO_INTAKE.gradYear,
      current_level: DEV_DEMO_INTAKE.currentLevel,
      desired_levels: DEV_DEMO_INTAKE.desiredLevels,
      states_regions: DEV_DEMO_INTAKE.statesRegions,
      country_preference: DEV_DEMO_INTAKE.countryPreference,
      football_type: DEV_DEMO_INTAKE.footballType,
      radius_miles: DEV_DEMO_INTAKE.radiusMiles,
      academic_gpa_optional: undefined,
      film_link_optional: undefined,
      profile_link_optional: undefined,
      urgency: DEV_DEMO_INTAKE.urgency,
      notes: DEV_DEMO_INTAKE.notes,
    });
    expect(request).not.toHaveProperty("athleteNameOptional");
  });

  it("keeps client payloads sanitized after engine result mapping", () => {
    const pkg = buildDevSeedWeeklyPackage();
    const engineResult = parsedWeeklyPackageToEngineResult(pkg);
    const mapped = engineResultToParsedWeeklyPackage(engineResult, pkg.parsedAt);
    const sanitized = sanitizePackageForClient(mapped);
    const gated = gatePackageForClient(
      "sess-sanitize",
      "completed",
      "done",
      mapped,
      [],
    );

    expect(sanitized).not.toBeNull();
    expect(sanitized).not.toHaveProperty("readmeWeeklyUseMd");
    expect(sanitized).not.toHaveProperty("targetExpansionReportMd");
    expect(gated.package).not.toHaveProperty("readmeWeeklyUseMd");
    expect(gated.package).not.toHaveProperty("targetExpansionReportMd");
    expect(gated.diagnostics).toBeUndefined();
    expect(JSON.stringify(gated)).not.toMatch(/guaranteed scholarship/i);
  });

  it("round-trips parsed weekly packages through engine result shape", () => {
    const pkg = buildDevSeedWeeklyPackage();
    const engineResult = parsedWeeklyPackageToEngineResult(pkg);
    const roundTrip = engineResultToParsedWeeklyPackage(engineResult, pkg.parsedAt);

    expect(roundTrip.best25Targets).toHaveLength(pkg.best25Targets.length);
    expect(roundTrip.additional75Targets).toHaveLength(pkg.additional75Targets.length);
    expect(roundTrip.outreachDrafts).toHaveLength(pkg.outreachDrafts.length);
    expect(roundTrip.missingProof).toHaveLength(pkg.missingProof.length);
    expect(engineResult.output_counts.best_25).toBe(25);
    expect(engineResult.output_counts.additional_75).toBe(75);
    expect(engineResult.package_created_at).toBe(pkg.parsedAt);
    expect(engineResult).not.toHaveProperty("target_expansion_report");
    expect(collectPackageWarnings(pkg).length).toBeGreaterThan(0);
  });

  it("identifies terminal engine job statuses", () => {
    expect(isRecruitingEngineTerminalStatus("completed")).toBe(true);
    expect(isRecruitingEngineTerminalStatus("failed")).toBe(true);
    expect(isRecruitingEngineTerminalStatus("running")).toBe(false);
  });
});

describe("recruiting engine import boundaries", () => {
  const repoRoot = path.resolve(__dirname, "../../..");

  it("keeps build-package off direct engine-runner imports", () => {
    const source = readFileSync(
      path.join(repoRoot, "src/lib/recruiting-board/build-package.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/from\s+["']\.\/engine-runner["']/);
    expect(source).toContain("./recruiting-engine-adapter");
  });

  it("keeps the build API route off direct engine-runner imports", () => {
    const source = readFileSync(
      path.join(repoRoot, "src/app/api/recruiting-board/build/route.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/engine-runner/);
    expect(source).toContain("recruiting-engine-adapter");
  });

  it("keeps the adapter facade off static local/Node engine imports", () => {
    const source = readFileSync(
      path.join(repoRoot, "src/lib/recruiting-board/recruiting-engine-adapter.ts"),
      "utf8",
    );
    expect(source).not.toMatch(
      /from\s+["']\.\/recruiting-engine-local-adapter["']/,
    );
    expect(source).not.toMatch(/from\s+["']\.\/engine-runner["']/);
    expect(source).not.toMatch(/node:child_process|node:fs|node:path|node:crypto/);
    expect(source).toContain('"./recruiting-engine-local-adapter"');
    expect(source).toContain("await import(");
  });

  it("keeps external adapter off Node builtins and Python runner", () => {
    const source = readFileSync(
      path.join(
        repoRoot,
        "src/lib/recruiting-board/recruiting-engine-external-adapter.ts",
      ),
      "utf8",
    );
    expect(source).not.toMatch(/node:child_process|node:fs|node:path|node:crypto/);
    expect(source).not.toMatch(/engine-runner|athlete-csv|parse-weekly-package/);
  });

  it("keeps build-package off static local adapter imports", () => {
    const source = readFileSync(
      path.join(repoRoot, "src/lib/recruiting-board/build-package.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/recruiting-engine-local-adapter/);
    expect(source).not.toMatch(/engine-runner|athlete-csv/);
    expect(source).toContain("createExternalRecruitingEngineClient");
  });
});

describe("recruiting engine env and adapters", () => {
  const originalEnv = { ...process.env };

  afterEach(async () => {
    process.env = { ...originalEnv };
    const { setRecruitingEngineAdapterForTests } = await import(
      "./recruiting-engine-adapter"
    );
    setRecruitingEngineAdapterForTests(null);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("blocks local mode on Cloudflare workers runtimes", async () => {
    process.env.RECRUITING_ENGINE_MODE = "local";
    process.env.CF_PAGES = "1";
    delete process.env.APP_ENV;

    const { validateRecruitingEngineModeForRuntime } = await import(
      "./recruiting-engine-env"
    );
    const error = validateRecruitingEngineModeForRuntime("local");

    expect(error).toMatchObject({
      internal_error_code: "RECRUITING_ENGINE_LOCAL_BLOCKED_ON_WORKERS",
      retryable: false,
    });
    expect(error?.public_error).not.toMatch(/stack|python|child_process/i);
  });

  it("blocks local mode in production app environments", async () => {
    process.env.RECRUITING_ENGINE_MODE = "local";
    process.env.APP_ENV = "production";
    delete process.env.CF_PAGES;
    delete process.env.CLOUDFLARE_PAGES;
    delete process.env.CLOUDFLARE_WORKERS;
    delete process.env.NEXT_RUNTIME;

    const { validateRecruitingEngineModeForRuntime } = await import(
      "./recruiting-engine-env"
    );
    const error = validateRecruitingEngineModeForRuntime("local");

    expect(error).toMatchObject({
      internal_error_code: "RECRUITING_ENGINE_LOCAL_BLOCKED_IN_PRODUCTION",
      retryable: false,
    });
    expect(error?.public_error).not.toMatch(/stack|python/i);
  });

  it("allows local mode in non-production Node development", async () => {
    process.env.RECRUITING_ENGINE_MODE = "local";
    process.env.APP_ENV = "local";
    delete process.env.CF_PAGES;
    delete process.env.CLOUDFLARE_PAGES;
    delete process.env.CLOUDFLARE_WORKERS;
    delete process.env.NEXT_RUNTIME;

    const { validateRecruitingEngineModeForRuntime } = await import(
      "./recruiting-engine-env"
    );
    expect(validateRecruitingEngineModeForRuntime("local")).toBeNull();
  });

  it("requires external service configuration in external mode", async () => {
    delete process.env.RECRUITING_ENGINE_SERVICE_URL;
    delete process.env.RECRUITING_ENGINE_SERVICE_TOKEN;

    const { validateRecruitingEngineModeForRuntime } = await import(
      "./recruiting-engine-env"
    );

    const missingUrl = validateRecruitingEngineModeForRuntime("external");
    expect(missingUrl?.internal_error_code).toBe(
      "RECRUITING_ENGINE_EXTERNAL_URL_MISSING",
    );
    expect(missingUrl?.public_error).not.toMatch(/token|stack/i);

    process.env.RECRUITING_ENGINE_SERVICE_URL =
      "https://engine.example-preview.workers.dev";
    const missingToken = validateRecruitingEngineModeForRuntime("external");
    expect(missingToken?.internal_error_code).toBe(
      "RECRUITING_ENGINE_EXTERNAL_TOKEN_MISSING",
    );
    expect(missingToken?.public_error).not.toMatch(/token|stack/i);
  });

  it("builds demo packages through the dev_seed adapter", async () => {
    const { devSeedRecruitingEngineAdapter } = await import(
      "./recruiting-engine-dev-seed-adapter"
    );

    const outcome = await devSeedRecruitingEngineAdapter.buildPackage(
      intakeToEngineBuildRequest(DEV_DEMO_INTAKE),
      { sessionId: "dev-seed-test" },
    );

    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.package.best25Targets).toHaveLength(25);
      expect(outcome.package.additional75Targets).toHaveLength(75);
    }
  });

  it("resolves the local adapter dynamically in local mode", async () => {
    process.env.RECRUITING_ENGINE_MODE = "local";
    process.env.APP_ENV = "local";
    delete process.env.CF_PAGES;

    const { getRecruitingEngineAdapter } = await import(
      "./recruiting-engine-adapter"
    );
    const adapter = await getRecruitingEngineAdapter("local");
    expect(adapter.mode).toBe("local");
  });

  it("uses a mocked adapter override for expected job outcomes", async () => {
    const {
      getRecruitingEngineAdapter,
      setRecruitingEngineAdapterForTests,
    } = await import("./recruiting-engine-adapter");

    setRecruitingEngineAdapterForTests({
      mode: "external",
      async buildPackage() {
        return {
          ok: true,
          package: buildDevSeedWeeklyPackage(),
        };
      },
    });

    const adapter = await getRecruitingEngineAdapter("external");
    const outcome = await adapter.buildPackage(
      intakeToEngineBuildRequest(DEV_DEMO_INTAKE),
      { sessionId: "mock-adapter-test" },
    );

    expect(adapter.mode).toBe("external");
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.package.best25Targets).toHaveLength(25);
    }
  });

  it("polls an external recruiting engine service until completion", async () => {
    const engineResult = parsedWeeklyPackageToEngineResult(buildDevSeedWeeklyPackage());
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            external_job_id: "job-123",
            status: "queued",
            created_at: "2026-07-09T00:00:00.000Z",
          }),
          { status: 202 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            external_job_id: "job-123",
            status: "running",
            created_at: "2026-07-09T00:00:00.000Z",
            updated_at: "2026-07-09T00:00:01.000Z",
            progress_label: "Building opportunity map",
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            external_job_id: "job-123",
            status: "completed",
            created_at: "2026-07-09T00:00:00.000Z",
            updated_at: "2026-07-09T00:00:05.000Z",
            completed_at: "2026-07-09T00:00:05.000Z",
            progress_label: "Complete",
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(engineResult), { status: 200 }),
      );

    const { createExternalRecruitingEngineAdapter } = await import(
      "./recruiting-engine-external-adapter"
    );

    const adapter = createExternalRecruitingEngineAdapter({
      serviceUrl: "https://engine.example.com",
      serviceToken: "test-token",
      fetchImpl: fetchMock,
      sleep: async () => undefined,
    });

    const outcome = await adapter.buildPackage(
      intakeToEngineBuildRequest(DEV_DEMO_INTAKE),
      { sessionId: "external-test" },
    );

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "https://engine.example.com/recruiting-engine/jobs",
    );
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      headers: expect.objectContaining({
        Authorization: "Bearer test-token",
      }),
    });
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.package.best25Targets).toHaveLength(25);
    }
  });

  it("returns safe public errors for external upstream failures", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          public_error: "Engine queue is full. Try again soon.",
          internal_error_code: "QUEUE_FULL",
          retryable: true,
        }),
        { status: 503 },
      ),
    );

    const { createExternalRecruitingEngineAdapter } = await import(
      "./recruiting-engine-external-adapter"
    );

    const adapter = createExternalRecruitingEngineAdapter({
      serviceUrl: "https://engine.example.com",
      serviceToken: "test-token",
      fetchImpl: fetchMock,
    });

    const outcome = await adapter.buildPackage(
      intakeToEngineBuildRequest(DEV_DEMO_INTAKE),
      { sessionId: "external-failure-test" },
    );

    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.error.public_error).toBe("Engine queue is full. Try again soon.");
      expect(outcome.error.retryable).toBe(true);
      expect(JSON.stringify(outcome.error)).not.toMatch(/stack/i);
    }
  });

  it("returns a safe config error when external adapter lacks URL/token", async () => {
    const { createExternalRecruitingEngineAdapter } = await import(
      "./recruiting-engine-external-adapter"
    );

    const adapter = createExternalRecruitingEngineAdapter({
      serviceUrl: null,
      serviceToken: null,
    });

    const outcome = await adapter.buildPackage(
      intakeToEngineBuildRequest(DEV_DEMO_INTAKE),
      { sessionId: "external-unconfigured" },
    );

    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.error.internal_error_code).toBe(
        "RECRUITING_ENGINE_EXTERNAL_NOT_CONFIGURED",
      );
      expect(outcome.error.public_error).not.toMatch(/token|url|stack/i);
    }
  });
});
