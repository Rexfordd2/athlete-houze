/**
 * Local Phase-6 verification harness for durable recruiting-engine.
 * Uses an in-process mock runner for durability/auth matrix; optional real engine via env.
 *
 * Usage (repo root):
 *   node --require ./services/recruiting-engine/src/preload.cjs --import tsx \
 *     services/recruiting-engine/scripts/local-verify-matrix.mts
 */
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import type { RecruitingEngineBuildRequest } from "@/lib/recruiting-board/recruiting-engine-contract";
import { parsedWeeklyPackageToEngineResult } from "@/lib/recruiting-board/recruiting-engine-contract";
import { buildDevSeedWeeklyPackage } from "@/lib/recruiting-board/dev-seed-session";
import { loadServiceConfig } from "../src/config.js";
import { InMemoryJobQueue } from "../src/job-queue.js";
import { createRequestHandler } from "../src/request-handler.js";

const TOKEN = `local-verify-${randomBytes(16).toString("hex")}`;
const SAMPLE: RecruitingEngineBuildRequest = {
  athlete_id: "web-athlete-local-verify",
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
  notes: "Local verify matrix — public recruiting details only.",
};

const SAFE = parsedWeeklyPackageToEngineResult(
  buildDevSeedWeeklyPackage("web-athlete-local-verify"),
);
const EMPTY = {
  ...SAFE,
  best_25_targets: [],
  additional_75_targets: [],
  output_counts: {
    ...SAFE.output_counts,
    best_25: 0,
    additional_75: 0,
  },
};

type Row = {
  name: string;
  attempts: number;
  success: number;
  expectedFailures: number;
  unexpected5xx: number;
  duplicateJobs: number;
};

function authHeaders(extra?: Record<string, string>) {
  return {
    Authorization: `Bearer ${TOKEN}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

async function pollTerminal(
  base: string,
  jobId: string,
  timeoutMs = 15_000,
): Promise<{ status: string; body: Record<string, unknown> }> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const res = await fetch(`${base}/recruiting-engine/jobs/${jobId}`, {
      headers: { Authorization: `Bearer ${TOKEN}` },
    });
    const body = (await res.json()) as Record<string, unknown>;
    const status = String(body.status ?? "");
    if (status === "completed" || status === "failed") {
      return { status, body };
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`timeout polling ${jobId}`);
}

async function scanDataDirForSecrets(dataDir: string): Promise<string[]> {
  const hits: string[] = [];
  const tokenNeedle = TOKEN;
  async function walk(dir: string) {
    let entries: string[] = [];
    try {
      entries = await readdir(dir);
    } catch {
      return;
    }
    for (const name of entries) {
      const full = path.join(dir, name);
      try {
        const text = await readFile(full, "utf8");
        if (text.includes(tokenNeedle)) hits.push(full);
        if (/Bearer\s+[A-Za-z0-9_-]{20,}/i.test(text)) hits.push(full);
        if (/clerk|sk_live|sk_test/i.test(text)) hits.push(full);
      } catch {
        // directory or binary
        await walk(full);
      }
    }
  }
  await walk(dataDir);
  return hits;
}

async function main() {
  const dataDir = await mkdtemp(path.join(tmpdir(), "re-local-verify-"));
  process.env.RECRUITING_ENGINE_SERVICE_TOKEN = TOKEN;
  process.env.RECRUITING_ENGINE_DATA_DIR = dataDir;

  let runnerMode: "safe" | "empty" = "safe";
  const config = {
    ...loadServiceConfig(),
    dataDir,
    workRoot: path.join(dataDir, "work"),
    engineRoot: path.join(process.cwd(), "tools", "football-contact-engine"),
  };

  const queue = new InMemoryJobQueue(config, async () =>
    runnerMode === "empty" ? EMPTY : SAFE,
  );
  await queue.init();

  const handler = createRequestHandler({
    serviceToken: TOKEN,
    jobQueue: queue,
    version: "0.1.0-local-verify",
    isReady: () => queue.isAcceptingJobs(),
  });

  const server: Server = createServer((req, res) => {
    void handler(req, res);
  });
  await new Promise<void>((resolve, reject) => {
    server.listen(0, "127.0.0.1", () => resolve());
    server.on("error", reject);
  });
  const port = (server.address() as AddressInfo).port;
  const base = `http://127.0.0.1:${port}`;

  const rows: Row[] = [];
  const record = (row: Row) => {
    rows.push(row);
    console.log(
      JSON.stringify({
        scenario: row.name,
        attempts: row.attempts,
        success: row.success,
        expectedFailures: row.expectedFailures,
        unexpected5xx: row.unexpected5xx,
        duplicateJobs: row.duplicateJobs,
      }),
    );
  };

  // 1 health
  {
    const h = await fetch(`${base}/healthz`);
    if (h.status !== 200) throw new Error(`healthz ${h.status}`);
  }

  // unauthorized
  {
    const res = await fetch(`${base}/recruiting-engine/jobs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(SAMPLE),
    });
    record({
      name: "unauthorized",
      attempts: 1,
      success: res.status === 401 ? 1 : 0,
      expectedFailures: 1,
      unexpected5xx: res.status >= 500 ? 1 : 0,
      duplicateJobs: 0,
    });
  }

  // invalid
  {
    const res = await fetch(`${base}/recruiting-engine/jobs`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ athlete_id: "only" }),
    });
    record({
      name: "invalid",
      attempts: 1,
      success: res.status === 400 ? 1 : 0,
      expectedFailures: 1,
      unexpected5xx: res.status >= 500 ? 1 : 0,
      duplicateJobs: 0,
    });
  }

  // 10 sequential + Best 25
  {
    let success = 0;
    let unexpected5xx = 0;
    const ids = new Set<string>();
    for (let i = 0; i < 10; i++) {
      const res = await fetch(`${base}/recruiting-engine/jobs`, {
        method: "POST",
        headers: authHeaders({
          "Idempotency-Key": `seq-${i}`,
        }),
        body: JSON.stringify(SAMPLE),
      });
      if (res.status >= 500) unexpected5xx += 1;
      if (res.status === 202) {
        const body = (await res.json()) as { external_job_id: string };
        ids.add(body.external_job_id);
        const term = await pollTerminal(base, body.external_job_id);
        if (term.status === "completed") {
          const resultRes = await fetch(
            `${base}/recruiting-engine/jobs/${body.external_job_id}/result`,
            { headers: { Authorization: `Bearer ${TOKEN}` } },
          );
          const result = (await resultRes.json()) as {
            best_25_targets?: unknown[];
          };
          if ((result.best_25_targets?.length ?? 0) > 0) success += 1;
        }
      }
    }
    record({
      name: "sequential_createJob",
      attempts: 10,
      success,
      expectedFailures: 0,
      unexpected5xx,
      duplicateJobs: ids.size === 10 ? 0 : 10 - ids.size,
    });
  }

  // 5 duplicate idempotency
  {
    const key = "dup-matrix-key";
    const ids: string[] = [];
    let success = 0;
    let unexpected5xx = 0;
    for (let i = 0; i < 5; i++) {
      const res = await fetch(`${base}/recruiting-engine/jobs`, {
        method: "POST",
        headers: authHeaders({ "Idempotency-Key": key }),
        body: JSON.stringify(SAMPLE),
      });
      if (res.status >= 500) unexpected5xx += 1;
      if (res.status === 202) {
        const body = (await res.json()) as { external_job_id: string };
        ids.push(body.external_job_id);
        success += 1;
      }
    }
    const unique = new Set(ids).size;
    record({
      name: "duplicate_idempotency",
      attempts: 5,
      success,
      expectedFailures: 0,
      unexpected5xx,
      duplicateJobs: unique === 1 ? 0 : unique,
    });
  }

  // zero candidates
  {
    runnerMode = "empty";
    const res = await fetch(`${base}/recruiting-engine/jobs`, {
      method: "POST",
      headers: authHeaders({ "Idempotency-Key": "zero-target" }),
      body: JSON.stringify(SAMPLE),
    });
    const body = (await res.json()) as { external_job_id: string };
    const term = await pollTerminal(base, body.external_job_id);
    const resultRes = await fetch(
      `${base}/recruiting-engine/jobs/${body.external_job_id}/result`,
      { headers: { Authorization: `Bearer ${TOKEN}` } },
    );
    const result = (await resultRes.json()) as { best_25_targets?: unknown[] };
    record({
      name: "zero_candidates",
      attempts: 1,
      success:
        term.status === "completed" && (result.best_25_targets?.length ?? -1) === 0
          ? 1
          : 0,
      expectedFailures: 0,
      unexpected5xx: res.status >= 500 ? 1 : 0,
      duplicateJobs: 0,
    });
    runnerMode = "safe";
  }

  // 3 restart cycles
  {
    let success = 0;
    let unexpected5xx = 0;
    let duplicateJobs = 0;
    for (let cycle = 0; cycle < 3; cycle++) {
      const key = `restart-cycle-${cycle}`;
      const res = await fetch(`${base}/recruiting-engine/jobs`, {
        method: "POST",
        headers: authHeaders({ "Idempotency-Key": key }),
        body: JSON.stringify(SAMPLE),
      });
      if (res.status >= 500) unexpected5xx += 1;
      const body = (await res.json()) as { external_job_id: string };
      await pollTerminal(base, body.external_job_id);

      // Simulate process restart: new queue on same data dir
      const restarted = new InMemoryJobQueue(config, async () => SAFE);
      await restarted.init();
      const job = restarted.getJob(body.external_job_id);
      if (job?.status === "completed" && job.result) success += 1;
      const again = await restarted.createJob(SAMPLE, { idempotencyKey: key });
      if (again.jobId !== body.external_job_id) duplicateJobs += 1;
    }
    record({
      name: "restart_cycles",
      attempts: 3,
      success,
      expectedFailures: 0,
      unexpected5xx,
      duplicateJobs,
    });
  }

  // interrupted recovery
  {
    const storePath = dataDir;
    const { DurableJobStore } = await import("../src/durable-store.js");
    const store = new DurableJobStore(storePath);
    await store.init();
    await store.createJob(SAMPLE, "interrupted-local", {
      idempotencyKey: "interrupted-local-key",
    });
    await store.updateJob("interrupted-local", {
      status: "running",
      startedAt: new Date().toISOString(),
      progressLabel: "Starting build",
      attemptCount: 1,
    });
    const recovered = new InMemoryJobQueue(config, async () => SAFE);
    const recovery = await recovered.init();
    const job = recovered.getJob("interrupted-local");
    const ok =
      recovery.recoveredInterrupted >= 1 &&
      job?.status === "failed" &&
      job.error?.retryable === true;
    record({
      name: "interrupted_recovery",
      attempts: 1,
      success: ok ? 1 : 0,
      expectedFailures: 0,
      unexpected5xx: 0,
      duplicateJobs: 0,
    });
  }

  const secretHits = await scanDataDirForSecrets(dataDir);
  record({
    name: "secrets_on_disk",
    attempts: 1,
    success: secretHits.length === 0 ? 1 : 0,
    expectedFailures: 0,
    unexpected5xx: 0,
    duplicateJobs: 0,
  });

  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });

  const failed = rows.filter(
    (r) =>
      r.unexpected5xx > 0 ||
      r.duplicateJobs > 0 ||
      (r.name === "unauthorized" || r.name === "invalid"
        ? r.success !== 1
        : r.success < r.attempts),
  );
  console.log(
    JSON.stringify({
      summary: "local-verify-matrix",
      dataDirOmitted: true,
      failedScenarios: failed.map((f) => f.name),
      ok: failed.length === 0,
    }),
  );
  if (failed.length > 0) process.exit(1);
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : "verify_failed");
  process.exit(1);
});
