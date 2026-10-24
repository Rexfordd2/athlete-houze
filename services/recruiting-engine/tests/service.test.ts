import { afterEach, describe, expect, it, vi } from "vitest";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { RecruitingEngineBuildRequest } from "@/lib/recruiting-board/recruiting-engine-contract";
import { parsedWeeklyPackageToEngineResult } from "@/lib/recruiting-board/recruiting-engine-contract";
import { buildDevSeedWeeklyPackage } from "@/lib/recruiting-board/dev-seed-session";
import { buildHealthResponse, loadServiceConfig, normalizeBuildSha } from "../src/config.js";
import { InMemoryJobQueue } from "../src/job-queue.js";
import { createRequestHandler } from "../src/request-handler.js";

const SAMPLE_BUILD_REQUEST: RecruitingEngineBuildRequest = {
  athlete_id: "web-athlete-service-test",
  sport: "football",
  position: "WR",
  grad_year: "2027",
  current_level: "high_school",
  desired_levels: ["college_fcs", "college_d2"],
  states_regions: ["TX", "OK"],
  country_preference: "US",
  football_type: "tackle",
  radius_miles: 250,
  urgency: "medium",
  notes: "Service test intake — public recruiting details only.",
};

const SAFE_PACKAGE_RESULT = parsedWeeklyPackageToEngineResult(
  buildDevSeedWeeklyPackage("web-athlete-service-test"),
);

describe("recruiting engine service", () => {
  const originalEnv = { ...process.env };
  let server: Server | null = null;

  afterEach(async () => {
    process.env = { ...originalEnv };
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server!.close((error) => (error ? reject(error) : resolve()));
      });
      server = null;
    }
  });

  async function buildTestConfig() {
    process.env.RECRUITING_ENGINE_SERVICE_TOKEN =
      process.env.RECRUITING_ENGINE_SERVICE_TOKEN ?? "test-token";
    const dataDir = await mkdtemp(path.join(tmpdir(), "re-svc-"));
    process.env.RECRUITING_ENGINE_DATA_DIR = dataDir;
    return {
      ...loadServiceConfig(),
      dataDir,
      engineRoot: path.join(process.cwd(), "tools", "football-contact-engine"),
      workRoot: path.join(dataDir, "work"),
    };
  }

  async function startTestServer(
    jobQueue: InMemoryJobQueue,
    serviceToken = "test-token",
  ) {
    await jobQueue.init();
    const handler = createRequestHandler({
      serviceToken,
      jobQueue,
      version: "0.1.0-test",
      buildSha: "33bb7bc351348590096c7070cffa5fd07ddf0c2b",
      buildTime: "2026-07-10T00:00:00.000Z",
      isReady: () => jobQueue.isAcceptingJobs(),
    });
    server = createServer((request, response) => {
      void handler(request, response);
    });
    return new Promise<number>((resolve, reject) => {
      server!.listen(0, "127.0.0.1", () => {
        const address = server!.address() as AddressInfo;
        resolve(address.port);
      });
      server!.on("error", reject);
    });
  }

  it("reports a full commit and omits an unknown build placeholder", () => {
    expect(normalizeBuildSha("unknown")).toBeNull();
    expect(normalizeBuildSha("ABCDEFAB1234567890ABCDEFAB1234567890ABCD")).toBe(
      "abcdefab1234567890abcdefab1234567890abcd",
    );
    expect(
      buildHealthResponse({
        buildSha: "unknown",
        buildTime: "unknown",
      }).build,
    ).toEqual({ sha: null, time: null });
    const previous = process.env.RECRUITING_ENGINE_BUILD_SHA;
    const render = process.env.RENDER_GIT_COMMIT;
    process.env.RECRUITING_ENGINE_BUILD_SHA = "unknown";
    process.env.RENDER_GIT_COMMIT = "33bb7bc351348590096c7070cffa5fd07ddf0c2b";
    expect(buildHealthResponse().build.sha).toBe(
      "33bb7bc351348590096c7070cffa5fd07ddf0c2b",
    );
    if (previous === undefined) delete process.env.RECRUITING_ENGINE_BUILD_SHA;
    else process.env.RECRUITING_ENGINE_BUILD_SHA = previous;
    if (render === undefined) delete process.env.RENDER_GIT_COMMIT;
    else process.env.RENDER_GIT_COMMIT = render;
  });

  it("exposes public /health and /healthz without secrets", async () => {
    const port = await startTestServer(new InMemoryJobQueue(await buildTestConfig()));

    for (const pathName of ["/health", "/healthz"] as const) {
      const response = await fetch(`http://127.0.0.1:${port}${pathName}`);
      expect(response.status).toBe(200);
      const body = (await response.json()) as {
        status?: string;
        service?: string;
        version?: string;
        build?: { sha?: string | null; time?: string | null };
      };
      expect(body.status).toBe("ok");
      expect(body.service).toBe("recruiting-engine");
      expect(body.version).toBe("0.1.0-test");
      expect(body.build?.sha).toBe("33bb7bc351348590096c7070cffa5fd07ddf0c2b");
      expect(JSON.stringify(body)).not.toMatch(
        /token|SECRET|workRoot|engineRoot|football-contact-engine|stack|traceback/i,
      );
    }
  });

  it("exposes a public health endpoint without secrets (legacy /health)", async () => {
    const port = await startTestServer(new InMemoryJobQueue(await buildTestConfig()));

    const response = await fetch(`http://127.0.0.1:${port}/health`);
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      status?: string;
      service?: string;
      version?: string;
      build?: { sha?: string | null; time?: string | null };
    };

    expect(body.status).toBe("ok");
    expect(body.service).toBe("recruiting-engine");
    expect(body.version).toBe("0.1.0-test");
    expect(body.build?.sha).toBe("33bb7bc351348590096c7070cffa5fd07ddf0c2b");
    expect(JSON.stringify(body)).not.toMatch(
      /token|SECRET|workRoot|engineRoot|football-contact-engine|stack|traceback/i,
    );
  });

  it("rejects unauthenticated requests", async () => {
    const port = await startTestServer(new InMemoryJobQueue(await buildTestConfig()));

    const response = await fetch(`http://127.0.0.1:${port}/recruiting-engine/jobs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(SAMPLE_BUILD_REQUEST),
    });

    expect(response.status).toBe(401);
    const body = (await response.json()) as { public_error?: string };
    expect(body.public_error).toBeTruthy();
    expect(JSON.stringify(body)).not.toMatch(/stack|ENOENT|football-contact-engine/i);
  });

  it("reuses the same job for duplicate Idempotency-Key submissions", async () => {
    const jobQueue = new InMemoryJobQueue(await buildTestConfig(), async () => SAFE_PACKAGE_RESULT);
    const port = await startTestServer(jobQueue);
    const headers = {
      Authorization: "Bearer test-token",
      "Content-Type": "application/json",
      "Idempotency-Key": "recruiting-board-build:sess-dup",
    };

    const first = await fetch(`http://127.0.0.1:${port}/recruiting-engine/jobs`, {
      method: "POST",
      headers,
      body: JSON.stringify(SAMPLE_BUILD_REQUEST),
    });
    const second = await fetch(`http://127.0.0.1:${port}/recruiting-engine/jobs`, {
      method: "POST",
      headers,
      body: JSON.stringify(SAMPLE_BUILD_REQUEST),
    });
    expect(first.status).toBe(202);
    expect(second.status).toBe(202);
    const a = (await first.json()) as { external_job_id?: string };
    const b = (await second.json()) as { external_job_id?: string };
    expect(a.external_job_id).toBeTruthy();
    expect(b.external_job_id).toBe(a.external_job_id);
  });

  it("rejects invalid and private payloads", async () => {
    const port = await startTestServer(new InMemoryJobQueue(await buildTestConfig()));
    const headers = {
      Authorization: "Bearer test-token",
      "Content-Type": "application/json",
    };

    const privateResponse = await fetch(
      `http://127.0.0.1:${port}/recruiting-engine/jobs`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          ...SAMPLE_BUILD_REQUEST,
          parent_email: "parent@example.com",
          best_email: "athlete@example.com",
        }),
      },
    );
    expect(privateResponse.status).toBe(400);
    const privateBody = (await privateResponse.json()) as {
      public_error?: string;
      internal_error_code?: string;
    };
    expect(privateBody.internal_error_code).toBe("RECRUITING_ENGINE_INVALID_REQUEST");
    expect(JSON.stringify(privateBody)).not.toMatch(/parent@|stack/i);

    const invalidResponse = await fetch(
      `http://127.0.0.1:${port}/recruiting-engine/jobs`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ athlete_id: "only-id" }),
      },
    );
    expect(invalidResponse.status).toBe(400);
  });

  it("creates jobs and returns safe status responses", async () => {
    const jobQueue = new InMemoryJobQueue(await buildTestConfig(), async () => SAFE_PACKAGE_RESULT);

    const port = await startTestServer(jobQueue);
    const headers = {
      Authorization: "Bearer test-token",
      "Content-Type": "application/json",
    };

    const createResponse = await fetch(`http://127.0.0.1:${port}/recruiting-engine/jobs`, {
      method: "POST",
      headers,
      body: JSON.stringify(SAMPLE_BUILD_REQUEST),
    });

    expect(createResponse.status).toBe(202);
    const created = (await createResponse.json()) as {
      external_job_id: string;
      status: string;
      created_at: string;
    };
    expect(created.external_job_id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(created.status).toBe("queued");
    expect(created.created_at).toBeTruthy();

    await vi.waitFor(async () => {
      const statusResponse = await fetch(
        `http://127.0.0.1:${port}/recruiting-engine/jobs/${created.external_job_id}`,
        { headers: { Authorization: "Bearer test-token" } },
      );
      const statusBody = (await statusResponse.json()) as {
        status: string;
        external_job_id: string;
        updated_at: string;
        progress_label?: string;
      };
      expect(statusBody.external_job_id).toBe(created.external_job_id);
      expect(statusBody.updated_at).toBeTruthy();
      expect(statusBody.status).toBe("completed");
      expect(statusBody.progress_label).toBe("Complete");
    });

    const resultResponse = await fetch(
      `http://127.0.0.1:${port}/recruiting-engine/jobs/${created.external_job_id}/result`,
      { headers: { Authorization: "Bearer test-token" } },
    );
    expect(resultResponse.status).toBe(200);
    const result = (await resultResponse.json()) as Record<string, unknown>;
    expect(result).toHaveProperty("best_25_targets");
    expect(result).toHaveProperty("output_counts");
    expect(result).not.toHaveProperty("readmeWeeklyUseMd");
    expect(result).not.toHaveProperty("targetExpansionReportMd");
    expect(result).not.toHaveProperty("readme_weekly_use_md");
    expect(result).not.toHaveProperty("target_expansion_report");
    expect(JSON.stringify(result)).not.toMatch(
      /best_email|parent_phone|stack trace|mailto:|tel:|sms:/i,
    );
  });

  it("does not expose operator fields on the result endpoint", async () => {
    const polluted = {
      ...SAFE_PACKAGE_RESULT,
      readmeWeeklyUseMd: "operator only",
      target_expansion_report: "operator only",
    } as typeof SAFE_PACKAGE_RESULT & {
      readmeWeeklyUseMd: string;
      target_expansion_report: string;
    };

    const jobQueue = new InMemoryJobQueue(await buildTestConfig(), async () => polluted);

    const port = await startTestServer(jobQueue);
    const headers = {
      Authorization: "Bearer test-token",
      "Content-Type": "application/json",
    };

    const createResponse = await fetch(`http://127.0.0.1:${port}/recruiting-engine/jobs`, {
      method: "POST",
      headers,
      body: JSON.stringify(SAMPLE_BUILD_REQUEST),
    });
    const created = (await createResponse.json()) as { external_job_id: string };

    await vi.waitFor(async () => {
      const statusResponse = await fetch(
        `http://127.0.0.1:${port}/recruiting-engine/jobs/${created.external_job_id}`,
        { headers: { Authorization: "Bearer test-token" } },
      );
      const statusBody = (await statusResponse.json()) as { status: string };
      expect(statusBody.status).toBe("completed");
    });

    const resultResponse = await fetch(
      `http://127.0.0.1:${port}/recruiting-engine/jobs/${created.external_job_id}/result`,
      { headers: { Authorization: "Bearer test-token" } },
    );
    expect(resultResponse.status).toBe(200);
    const result = (await resultResponse.json()) as Record<string, unknown>;
    expect(result).not.toHaveProperty("readmeWeeklyUseMd");
    expect(result).not.toHaveProperty("target_expansion_report");
    expect(JSON.stringify(result)).not.toMatch(/operator only/i);
  });

  it("returns a safe public error when a job fails", async () => {
    const jobQueue = new InMemoryJobQueue(await buildTestConfig(), async () => {
      throw new Error("C:\\secret\\path\\run.py Traceback: boom");
    });

    const port = await startTestServer(jobQueue);
    const headers = {
      Authorization: "Bearer test-token",
      "Content-Type": "application/json",
    };

    const createResponse = await fetch(`http://127.0.0.1:${port}/recruiting-engine/jobs`, {
      method: "POST",
      headers,
      body: JSON.stringify(SAMPLE_BUILD_REQUEST),
    });
    const created = (await createResponse.json()) as { external_job_id: string };

    let statusBody: {
      status: string;
      public_error?: string;
      retryable?: boolean;
    } = { status: "queued" };

    await vi.waitFor(async () => {
      const statusResponse = await fetch(
        `http://127.0.0.1:${port}/recruiting-engine/jobs/${created.external_job_id}`,
        { headers: { Authorization: "Bearer test-token" } },
      );
      statusBody = (await statusResponse.json()) as typeof statusBody;
      expect(statusBody.status).toBe("failed");
    });

    expect(statusBody.public_error).toMatch(/could not be completed/i);
    expect(JSON.stringify(statusBody)).not.toMatch(/Traceback|C:\\\\secret|run\.py/i);

    const resultResponse = await fetch(
      `http://127.0.0.1:${port}/recruiting-engine/jobs/${created.external_job_id}/result`,
      { headers: { Authorization: "Bearer test-token" } },
    );
    expect(resultResponse.status).toBe(409);
    const resultBody = (await resultResponse.json()) as {
      public_error?: string;
      internal_error_code?: string;
    };
    expect(resultBody.public_error).toBeTruthy();
    expect(resultBody.internal_error_code).toBe("RECRUITING_ENGINE_JOB_FAILED");
    expect(JSON.stringify(resultBody)).not.toMatch(/Traceback|secret|stack/i);
  });

  it.skipIf(process.env.RECRUITING_ENGINE_INTEGRATION !== "1")(
    "completes one job against the existing football contact engine",
    async () => {
      process.env.RECRUITING_ENGINE_SERVICE_TOKEN = "integration-token";
      const port = await startTestServer(
        new InMemoryJobQueue(await buildTestConfig()),
        "integration-token",
      );
      const headers = {
        Authorization: "Bearer integration-token",
        "Content-Type": "application/json",
      };

      const createResponse = await fetch(`http://127.0.0.1:${port}/recruiting-engine/jobs`, {
        method: "POST",
        headers,
        body: JSON.stringify(SAMPLE_BUILD_REQUEST),
      });
      expect(createResponse.status).toBe(202);
      const created = (await createResponse.json()) as {
        external_job_id: string;
        status: string;
      };

      await vi.waitFor(
        async () => {
          const statusResponse = await fetch(
            `http://127.0.0.1:${port}/recruiting-engine/jobs/${created.external_job_id}`,
            { headers: { Authorization: "Bearer integration-token" } },
          );
          const statusBody = (await statusResponse.json()) as {
            status: string;
            public_error?: string;
          };
          expect(["completed", "failed"]).toContain(statusBody.status);
          if (statusBody.status === "failed") {
            throw new Error(statusBody.public_error ?? "integration job failed");
          }
        },
        { timeout: 12 * 60 * 1000, interval: 2000 },
      );

      const resultResponse = await fetch(
        `http://127.0.0.1:${port}/recruiting-engine/jobs/${created.external_job_id}/result`,
        { headers: { Authorization: "Bearer integration-token" } },
      );
      expect(resultResponse.status).toBe(200);
      const result = (await resultResponse.json()) as {
        best_25_targets: unknown[];
        additional_75_targets: unknown[];
        outreach_drafts: Array<{ draftOnly: boolean }>;
        output_counts: Record<string, number>;
      };
      expect(result.best_25_targets.length).toBeGreaterThan(0);
      expect(result.additional_75_targets.length).toBeGreaterThan(0);
      expect(
        result.outreach_drafts.every((draft: { draftOnly: boolean }) => draft.draftOnly),
      ).toBe(true);
      expect(JSON.stringify(result)).not.toMatch(
        /best_email|parent_phone|mailto:|tel:|sms:|readmeWeeklyUseMd/i,
      );
    },
    12 * 60 * 1000,
  );
});
