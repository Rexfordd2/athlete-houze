import { describe, expect, it, vi } from "vitest";
import {
  getRecruitingEngineServiceUrl,
  isUnusableRecruitingEngineHostname,
  validateRecruitingEngineModeForRuntime,
} from "./recruiting-engine-mode";
import { createExternalRecruitingEngineClient } from "./recruiting-engine-external-adapter";
import { intakeToEngineBuildRequest } from "./recruiting-engine-contract";
import { DEV_DEMO_INTAKE } from "./dev-seed-session";

describe("recruiting engine URL usability", () => {
  it("rejects .invalid placeholder hosts", () => {
    expect(isUnusableRecruitingEngineHostname("engine-preview.invalid")).toBe(
      true,
    );
    expect(
      getRecruitingEngineServiceUrl({
        RECRUITING_ENGINE_SERVICE_URL: "https://engine-preview.invalid",
      }),
    ).toBeNull();
  });

  it("rejects example.com placeholder hosts", () => {
    expect(
      getRecruitingEngineServiceUrl({
        RECRUITING_ENGINE_SERVICE_URL: "https://recruiting-engine.example.com",
      }),
    ).toBeNull();
  });

  it("accepts workers.dev and trycloudflare hosts", () => {
    expect(
      getRecruitingEngineServiceUrl({
        RECRUITING_ENGINE_SERVICE_URL:
          "https://engine.example-preview.workers.dev",
      }),
    ).toBe("https://engine.example-preview.workers.dev");
    expect(
      getRecruitingEngineServiceUrl({
        RECRUITING_ENGINE_SERVICE_URL:
          "https://abc.trycloudflare.com",
      }),
    ).toBe("https://abc.trycloudflare.com");
  });

  it("maps unusable external URL to missing-config error", () => {
    const err = validateRecruitingEngineModeForRuntime("external", {
      RECRUITING_ENGINE_SERVICE_URL: "https://engine-preview.invalid",
      RECRUITING_ENGINE_SERVICE_TOKEN: "token",
    });
    expect(err?.internal_error_code).toBe(
      "RECRUITING_ENGINE_EXTERNAL_URL_MISSING",
    );
  });
});

describe("external createJob idempotency header", () => {
  it("sends Idempotency-Key when provided", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          external_job_id: "job-1",
          status: "queued",
          created_at: "2026-07-18T00:00:00.000Z",
        }),
        { status: 202 },
      ),
    );
    const client = createExternalRecruitingEngineClient({
      serviceUrl: "https://engine.example-preview.workers.dev",
      serviceToken: "token",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    const outcome = await client.createJob(
      intakeToEngineBuildRequest(DEV_DEMO_INTAKE),
      { idempotencyKey: "recruiting-board-build:sess-1" },
    );
    expect(outcome.ok).toBe(true);
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const headers = init.headers as Record<string, string>;
    expect(headers["Idempotency-Key"]).toBe(
      "recruiting-board-build:sess-1",
    );
  });
});
