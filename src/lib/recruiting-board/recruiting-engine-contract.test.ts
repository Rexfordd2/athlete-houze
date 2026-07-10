import { describe, expect, it } from "vitest";
import {
  RECRUITING_ENGINE_FORBIDDEN_PACKAGE_RESULT_KEYS,
  RECRUITING_ENGINE_FORBIDDEN_REQUEST_KEYS,
  RECRUITING_ENGINE_JOB_STATUS_VALUES,
  engineResultToParsedWeeklyPackage,
  intakeToEngineBuildRequest,
  isRecruitingEngineTerminalStatus,
  parsedWeeklyPackageToEngineResult,
  recruitingEngineBuildRequestSchema,
  recruitingEngineCreateJobResponseSchema,
  recruitingEngineErrorSchema,
  recruitingEngineJobStatusCodeSchema,
  recruitingEngineJobStatusSchema,
  recruitingEnginePackageResultSchema,
} from "./recruiting-engine-contract";
import { buildDevSeedWeeklyPackage, DEV_DEMO_INTAKE } from "./dev-seed-session";

describe("recruiting engine shared contract", () => {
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
    expect(recruitingEngineBuildRequestSchema.safeParse(request).success).toBe(
      true,
    );
  });

  it("rejects unsafe private fields on the build request contract", () => {
    const base = intakeToEngineBuildRequest(DEV_DEMO_INTAKE);

    for (const key of RECRUITING_ENGINE_FORBIDDEN_REQUEST_KEYS) {
      const polluted = { ...base, [key]: "should-not-be-allowed" };
      const parsed = recruitingEngineBuildRequestSchema.safeParse(polluted);
      expect(parsed.success, `expected rejection for ${key}`).toBe(false);
    }

    expect(Object.keys(base)).not.toEqual(
      expect.arrayContaining(["parent_phone", "home_address", "best_email"]),
    );
  });

  it("keeps operator-only fields out of the completed package result contract", () => {
    const pkg = buildDevSeedWeeklyPackage();
    const engineResult = parsedWeeklyPackageToEngineResult(pkg);

    expect(engineResult).not.toHaveProperty("target_expansion_report");
    expect(engineResult).not.toHaveProperty("readmeWeeklyUseMd");
    expect(engineResult).not.toHaveProperty("targetExpansionReportMd");
    expect(engineResult).toHaveProperty("package_created_at", pkg.parsedAt);
    expect(
      recruitingEnginePackageResultSchema.safeParse(engineResult).success,
    ).toBe(true);

    for (const key of RECRUITING_ENGINE_FORBIDDEN_PACKAGE_RESULT_KEYS) {
      const polluted = { ...engineResult, [key]: "operator-only" };
      const parsed = recruitingEnginePackageResultSchema.safeParse(polluted);
      expect(parsed.success, `expected rejection for ${key}`).toBe(false);
    }

    const roundTrip = engineResultToParsedWeeklyPackage(
      engineResult,
      pkg.parsedAt,
    );
    expect(roundTrip.targetExpansionReportMd).toBe("");
    expect(roundTrip.readmeWeeklyUseMd).toBe("");
    expect(roundTrip.best25Targets).toHaveLength(pkg.best25Targets.length);
  });

  it("uses the queued | running | completed | failed status enum", () => {
    expect([...RECRUITING_ENGINE_JOB_STATUS_VALUES]).toEqual([
      "queued",
      "running",
      "completed",
      "failed",
    ]);

    for (const status of RECRUITING_ENGINE_JOB_STATUS_VALUES) {
      expect(recruitingEngineJobStatusCodeSchema.safeParse(status).success).toBe(
        true,
      );
    }

    expect(recruitingEngineJobStatusCodeSchema.safeParse("pending").success).toBe(
      false,
    );
    expect(isRecruitingEngineTerminalStatus("completed")).toBe(true);
    expect(isRecruitingEngineTerminalStatus("failed")).toBe(true);
    expect(isRecruitingEngineTerminalStatus("running")).toBe(false);
    expect(isRecruitingEngineTerminalStatus("queued")).toBe(false);

    const statusPayload = {
      external_job_id: "job-1",
      status: "running" as const,
      created_at: "2026-07-10T00:00:00.000Z",
      updated_at: "2026-07-10T00:00:01.000Z",
      started_at: "2026-07-10T00:00:01.000Z",
      progress_label: "Building opportunity map",
    };
    expect(recruitingEngineJobStatusSchema.safeParse(statusPayload).success).toBe(
      true,
    );

    const createPayload = {
      external_job_id: "job-1",
      status: "queued" as const,
      created_at: "2026-07-10T00:00:00.000Z",
      status_url: "https://engine.example.com/recruiting-engine/jobs/job-1",
    };
    expect(
      recruitingEngineCreateJobResponseSchema.safeParse(createPayload).success,
    ).toBe(true);
  });

  it("keeps error responses free of raw stack trace fields", () => {
    const error = {
      public_error: "Your recruiting board build could not be completed.",
      internal_error_code: "RECRUITING_ENGINE_JOB_FAILED",
      retryable: true,
      status_code: 500,
    };

    expect(recruitingEngineErrorSchema.safeParse(error).success).toBe(true);
    expect(error).not.toHaveProperty("stack");
    expect(error).not.toHaveProperty("stack_trace");
    expect(JSON.stringify(error)).not.toMatch(/stack/i);

    const withStack = {
      ...error,
      stack: "Error: boom\n    at run.py:1",
    };
    expect(recruitingEngineErrorSchema.safeParse(withStack).success).toBe(false);

    const withTrace = {
      ...error,
      stack_trace: "Traceback (most recent call last)",
    };
    expect(recruitingEngineErrorSchema.safeParse(withTrace).success).toBe(false);
  });
});
