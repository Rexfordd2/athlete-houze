import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { RecruitingEngineBuildRequest } from "@/lib/recruiting-board/recruiting-engine-contract";
import { parsedWeeklyPackageToEngineResult } from "@/lib/recruiting-board/recruiting-engine-contract";
import { buildDevSeedWeeklyPackage } from "@/lib/recruiting-board/dev-seed-session";
import { loadServiceConfig } from "../src/config.js";
import { InMemoryJobQueue, type JobRunner } from "../src/job-queue.js";
import { DurableJobStore } from "../src/durable-store.js";

const SAMPLE_REQUEST: RecruitingEngineBuildRequest = {
  athlete_id: "web-athlete-restart-test",
  sport: "football",
  position: "WR",
  grad_year: "2027",
  current_level: "high_school",
  desired_levels: ["college_d2"],
  states_regions: ["OK"],
  country_preference: "US",
  football_type: "tackle",
  radius_miles: 200,
  urgency: "low",
  notes: "Restart recovery test.",
};

const SAFE_RESULT = parsedWeeklyPackageToEngineResult(
  buildDevSeedWeeklyPackage("web-athlete-restart-test"),
);

async function waitForPersistedJobStatus(
  dataDir: string,
  jobId: string,
  expected: string[],
) {
  await vi.waitFor(async () => {
    const jobsDir = path.join(dataDir, "jobs");
    const files = await readdir(jobsDir).catch(() => []);
    const raw = await Promise.all(
      files
        .filter((file) => file.endsWith(".json"))
        .map(async (file) => {
          const text = await readFile(path.join(jobsDir, file), "utf8");
          return JSON.parse(text) as { jobId?: string; status?: string };
        }),
    );
    const persisted = raw.find((job) => job.jobId === jobId);
    expect(expected).toContain(persisted?.status);
  });
}

const EMPTY_RESULT = {
  ...SAFE_RESULT,
  best_25_targets: [],
  additional_75_targets: [],
  output_counts: {
    ...SAFE_RESULT.output_counts,
    best_25: 0,
    additional_75: 0,
  },
};

describe("recruiting engine restart recovery", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  async function buildQueue(dataDir: string, runner?: JobRunner) {
    process.env.RECRUITING_ENGINE_SERVICE_TOKEN =
      process.env.RECRUITING_ENGINE_SERVICE_TOKEN ?? "test-token";
    process.env.RECRUITING_ENGINE_DATA_DIR = dataDir;
    const config = {
      ...loadServiceConfig(),
      dataDir,
      workRoot: path.join(dataDir, "work"),
      engineRoot: path.join(process.cwd(), "tools", "football-contact-engine"),
    };
    const queue = new InMemoryJobQueue(
      config,
      runner ?? (async () => SAFE_RESULT),
    );
    await queue.init();
    return queue;
  }

  it("preserves completed job + idempotency after process restart", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "re-restart-"));
    const first = await buildQueue(dataDir);
    const created = await first.createJob(SAMPLE_REQUEST, {
      idempotencyKey: "restart-key-1",
    });

    await vi.waitFor(() => {
      const job = first.getJob(created.jobId);
      expect(job?.status).toBe("completed");
      expect(job?.result?.best_25_targets.length).toBeGreaterThan(0);
    });
    // In-memory completion can land before the Windows atomic rename finishes.
    // Opening a second store too early still reads `running` and recovers it as
    // interrupted/failed — the same durable-write race the empty-package test
    // already waits out.
    await waitForPersistedJobStatus(dataDir, created.jobId, ["completed"]);

    const second = await buildQueue(dataDir);
    const job = second.getJob(created.jobId);
    expect(job?.status).toBe("completed");
    expect(job?.result?.best_25_targets.length).toBeGreaterThan(0);

    const dup = await second.createJob(SAMPLE_REQUEST, {
      idempotencyKey: "restart-key-1",
    });
    expect(dup.jobId).toBe(created.jobId);
    expect(dup.status).toBe("completed");
  });

  it("recovers interrupted running jobs as retryable failed", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "re-interrupt-"));
    const store = new DurableJobStore(dataDir);
    await store.init();
    await store.createJob(SAMPLE_REQUEST, "interrupted-1", {
      idempotencyKey: "interrupt-key",
    });
    await store.updateJob("interrupted-1", {
      status: "running",
      startedAt: new Date().toISOString(),
      progressLabel: "Starting build",
      attemptCount: 1,
    });

    const queue = await buildQueue(dataDir);
    const job = queue.getJob("interrupted-1");
    expect(job?.status).toBe("failed");
    expect(job?.error?.internal_error_code).toBe(
      "RECRUITING_ENGINE_JOB_INTERRUPTED",
    );
    expect(job?.error?.retryable).toBe(true);
  });

  it("requeues the same job id on retryable idempotent retry", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "re-requeue-"));
    const store = new DurableJobStore(dataDir);
    await store.init();
    await store.createJob(SAMPLE_REQUEST, "retryable-1", {
      idempotencyKey: "retry-key",
    });
    await store.updateJob("retryable-1", {
      status: "failed",
      failedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
      progressLabel: "Failed",
      interrupted: true,
      error: {
        public_error: "Interrupted",
        internal_error_code: "RECRUITING_ENGINE_JOB_INTERRUPTED",
        retryable: true,
      },
    });

    const queue = await buildQueue(dataDir);
    const retried = await queue.createJob(SAMPLE_REQUEST, {
      idempotencyKey: "retry-key",
    });
    expect(retried.jobId).toBe("retryable-1");
    expect(retried.status).toBe("queued");

    await vi.waitFor(() => {
      expect(queue.getJob("retryable-1")?.status).toBe("completed");
    });
  });

  it("maps empty packages to completed API status without fabricating targets", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "re-empty-"));
    const queue = await buildQueue(dataDir, async () => EMPTY_RESULT);
    const created = await queue.createJob(SAMPLE_REQUEST, {
      idempotencyKey: "empty-key",
    });

    await vi.waitFor(() => {
      const job = queue.getJob(created.jobId);
      expect(job?.status).toBe("completed");
      expect(job?.result?.best_25_targets).toEqual([]);
    });

    // The public API maps completed_empty → completed in memory before the
    // job file is guaranteed durable. Opening a store too early treats a
    // still-running file as interrupted and persists failed.
    await vi.waitFor(async () => {
      const jobsDir = path.join(dataDir, "jobs");
      const files = await readdir(jobsDir).catch(() => []);
      const raw = await Promise.all(
        files
          .filter((file) => file.endsWith(".json"))
          .map(async (file) => {
            const text = await readFile(path.join(jobsDir, file), "utf8");
            return JSON.parse(text) as { jobId?: string; status?: string };
          }),
      );
      const persisted = raw.find((job) => job.jobId === created.jobId);
      expect(persisted?.status).toBe("completed_empty");
    });

    const store = new DurableJobStore(dataDir);
    await store.init();
    expect(store.getJob(created.jobId)?.status).toBe("completed_empty");
  });

  it("does not create a duplicate job after restart for the same key", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "re-nodup-"));
    const first = await buildQueue(dataDir);
    const a = await first.createJob(SAMPLE_REQUEST, {
      idempotencyKey: "nodup-key",
    });
    await vi.waitFor(() => {
      expect(first.getJob(a.jobId)?.status).toBe("completed");
    });
    await waitForPersistedJobStatus(dataDir, a.jobId, ["completed"]);

    const second = await buildQueue(dataDir);
    const b = await second.createJob(SAMPLE_REQUEST, {
      idempotencyKey: "nodup-key",
    });
    expect(b.jobId).toBe(a.jobId);
  });
});
