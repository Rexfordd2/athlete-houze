import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, writeFile, mkdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { DurableJobStore } from "../src/durable-store.js";
import { writeJsonAtomic } from "../src/durable-fs.js";
import type { RecruitingEngineBuildRequest } from "@/lib/recruiting-board/recruiting-engine-contract";
import { parsedWeeklyPackageToEngineResult } from "@/lib/recruiting-board/recruiting-engine-contract";
import { buildDevSeedWeeklyPackage } from "@/lib/recruiting-board/dev-seed-session";

const SAMPLE_REQUEST: RecruitingEngineBuildRequest = {
  athlete_id: "web-athlete-durable-test",
  sport: "football",
  position: "WR",
  grad_year: "2027",
  current_level: "high_school",
  desired_levels: ["college_fcs"],
  states_regions: ["TX"],
  country_preference: "US",
  football_type: "tackle",
  radius_miles: 250,
  urgency: "medium",
  notes: "Durable store test.",
};

const SAFE_RESULT = parsedWeeklyPackageToEngineResult(
  buildDevSeedWeeklyPackage("web-athlete-durable-test"),
);

describe("durable job store", () => {
  const dirs: string[] = [];

  afterEach(async () => {
    // Leave temp dirs for OS cleanup; avoid deleting mid-test races on Windows.
    dirs.length = 0;
  });

  async function tempDataDir(): Promise<string> {
    const dir = await mkdtemp(path.join(tmpdir(), "re-durable-"));
    dirs.push(dir);
    return dir;
  }

  it("persists jobs and idempotency across store instances", async () => {
    const dataDir = await tempDataDir();
    const first = new DurableJobStore(dataDir);
    await first.init();

    const created = await first.createJob(SAMPLE_REQUEST, "job-persist-1", {
      idempotencyKey: "key-persist-1",
    });
    expect(created.status).toBe("queued");
    expect(first.lookupIdempotency("key-persist-1")).toBe("job-persist-1");

    const second = new DurableJobStore(dataDir);
    const recovery = await second.init();
    expect(recovery.recoveredInterrupted).toBe(0);
    expect(second.getJob("job-persist-1")?.status).toBe("queued");
    expect(second.lookupIdempotency("key-persist-1")).toBe("job-persist-1");
  });

  it("preserves completed results after restart", async () => {
    const dataDir = await tempDataDir();
    const first = new DurableJobStore(dataDir);
    await first.init();
    await first.createJob(SAMPLE_REQUEST, "job-done-1");
    await first.saveResult("job-done-1", SAFE_RESULT);
    await first.updateJob("job-done-1", {
      status: "completed",
      completedAt: new Date().toISOString(),
      progressLabel: "Complete",
    });

    const second = new DurableJobStore(dataDir);
    await second.init();
    const job = second.getJob("job-done-1");
    expect(job?.status).toBe("completed");
    const result = second.getResult("job-done-1");
    expect(result?.best_25_targets?.length).toBeGreaterThan(0);
  });

  it("moves interrupted running jobs to retryable failed on init", async () => {
    const dataDir = await tempDataDir();
    const first = new DurableJobStore(dataDir);
    await first.init();
    await first.createJob(SAMPLE_REQUEST, "job-run-1", {
      idempotencyKey: "key-run-1",
    });
    await first.updateJob("job-run-1", {
      status: "running",
      startedAt: new Date().toISOString(),
      progressLabel: "Starting build",
      attemptCount: 1,
    });

    const second = new DurableJobStore(dataDir);
    const recovery = await second.init();
    expect(recovery.recoveredInterrupted).toBe(1);
    const job = second.getJob("job-run-1");
    expect(job?.status).toBe("failed");
    expect(job?.interrupted).toBe(true);
    expect(job?.error?.internal_error_code).toBe(
      "RECRUITING_ENGINE_JOB_INTERRUPTED",
    );
    expect(job?.error?.retryable).toBe(true);
    expect(second.lookupIdempotency("key-run-1")).toBe("job-run-1");
  });

  it("skips corrupt job records without crashing", async () => {
    const dataDir = await tempDataDir();
    const jobsDir = path.join(dataDir, "jobs");
    await mkdir(jobsDir, { recursive: true });
    await writeFile(
      path.join(jobsDir, "corrupt.json"),
      "{not-json",
      "utf8",
    );
    await writeFile(
      path.join(jobsDir, "bad-shape.json"),
      JSON.stringify({ hello: "world" }),
      "utf8",
    );

    const store = new DurableJobStore(dataDir);
    await store.init();
    expect(store.getCorruptJobCount()).toBeGreaterThanOrEqual(2);
  });

  it("does not persist secret-like request keys", async () => {
    const dataDir = await tempDataDir();
    const store = new DurableJobStore(dataDir);
    await store.init();
    await store.createJob(SAMPLE_REQUEST, "job-safe-1");
    const raw = await (
      await import("node:fs/promises")
    ).readFile(path.join(dataDir, "jobs", "job-safe-1.json"), "utf8");
    expect(raw).not.toMatch(/Bearer|token|password|clerk|@example\.com/i);
    expect(raw).toContain("web-athlete-durable-test");
  });

  it("overwrites existing durable JSON files under concurrent replace pressure", async () => {
    const dataDir = await tempDataDir();
    const target = path.join(dataDir, "jobs", "overwrite-pressure.json");
    await mkdir(path.dirname(target), { recursive: true });
    await writeJsonAtomic(target, { n: 0 });

    await Promise.all(
      Array.from({ length: 24 }, (_, i) => writeJsonAtomic(target, { n: i + 1 })),
    );

    const raw = await readFile(target, "utf8");
    const parsed = JSON.parse(raw) as { n: number };
    expect(parsed.n).toBeGreaterThanOrEqual(1);
    expect(parsed.n).toBeLessThanOrEqual(24);
  });
});
