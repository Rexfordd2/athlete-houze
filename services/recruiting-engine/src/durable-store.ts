/**
 * Durable on-disk job + idempotency store for a single recruiting-engine replica.
 *
 * Layout under RECRUITING_ENGINE_DATA_DIR:
 *   idempotency.json
 *   jobs/{jobId}.json
 *   results/{jobId}.json
 *
 * Never writes secrets, Bearer tokens, Clerk identities, or emails.
 */
import path from "node:path";
import type {
  RecruitingEngineBuildRequest,
  RecruitingEngineError,
  RecruitingEngineJobStatusCode,
  RecruitingEnginePackageResult,
} from "@/lib/recruiting-board/recruiting-engine-contract";
import {
  ensureDir,
  listJsonFiles,
  readJsonFile,
  writeJsonAtomic,
} from "./durable-fs.js";

/** Durable lifecycle includes completed_empty; HTTP API still maps empty → completed. */
export type DurableJobLifecycleStatus =
  | RecruitingEngineJobStatusCode
  | "completed_empty";

export interface DurableJobRecord {
  jobId: string;
  status: DurableJobLifecycleStatus;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
  failedAt?: string;
  progressLabel: string;
  /** Safe intake-shaped request only (schema-validated). */
  request: RecruitingEngineBuildRequest;
  error?: RecruitingEngineError;
  attemptCount: number;
  resultPath?: string | null;
  /** Present when a prior process died while status was running. */
  interrupted?: boolean;
}

export interface DurableStorePaths {
  dataDir: string;
  jobsDir: string;
  resultsDir: string;
  idempotencyPath: string;
}

export function resolveDurableStorePaths(dataDir: string): DurableStorePaths {
  const root = path.resolve(dataDir);
  return {
    dataDir: root,
    jobsDir: path.join(root, "jobs"),
    resultsDir: path.join(root, "results"),
    idempotencyPath: path.join(root, "idempotency.json"),
  };
}

function jobPath(paths: DurableStorePaths, jobId: string): string {
  return path.join(paths.jobsDir, `${jobId}.json`);
}

function resultPath(paths: DurableStorePaths, jobId: string): string {
  return path.join(paths.resultsDir, `${jobId}.json`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function sanitizeLoadedJob(raw: unknown): DurableJobRecord | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.jobId !== "string" || !raw.jobId) return null;
  if (typeof raw.status !== "string") return null;
  if (typeof raw.createdAt !== "string" || typeof raw.updatedAt !== "string") {
    return null;
  }
  if (!isRecord(raw.request)) return null;
  // Reject accidental secret-like fields if ever present.
  const request = raw.request as Record<string, unknown>;
  for (const key of Object.keys(request)) {
    if (/token|password|secret|authorization|email|clerk/i.test(key)) {
      return null;
    }
  }
  return {
    jobId: raw.jobId,
    status: raw.status as DurableJobLifecycleStatus,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    startedAt: typeof raw.startedAt === "string" ? raw.startedAt : undefined,
    completedAt:
      typeof raw.completedAt === "string" ? raw.completedAt : undefined,
    failedAt: typeof raw.failedAt === "string" ? raw.failedAt : undefined,
    progressLabel:
      typeof raw.progressLabel === "string" ? raw.progressLabel : "Unknown",
    request: raw.request as unknown as RecruitingEngineBuildRequest,
    error: isRecord(raw.error)
      ? (raw.error as unknown as RecruitingEngineError)
      : undefined,
    attemptCount:
      typeof raw.attemptCount === "number" && Number.isFinite(raw.attemptCount)
        ? raw.attemptCount
        : 0,
    resultPath: typeof raw.resultPath === "string" ? raw.resultPath : null,
    interrupted: raw.interrupted === true,
  };
}

export class DurableJobStore {
  readonly paths: DurableStorePaths;
  private idempotency = new Map<string, string>();
  private jobs = new Map<string, DurableJobRecord>();
  private results = new Map<string, RecruitingEnginePackageResult>();
  private corruptJobCount = 0;

  constructor(dataDir: string) {
    this.paths = resolveDurableStorePaths(dataDir);
  }

  getCorruptJobCount(): number {
    return this.corruptJobCount;
  }

  async init(): Promise<{ recoveredInterrupted: number }> {
    await ensureDir(this.paths.dataDir);
    await ensureDir(this.paths.jobsDir);
    await ensureDir(this.paths.resultsDir);

    const idem = await readJsonFile<Record<string, string>>(
      this.paths.idempotencyPath,
    );
    if (idem.ok && isRecord(idem.value)) {
      for (const [key, jobId] of Object.entries(idem.value)) {
        if (typeof key === "string" && typeof jobId === "string" && key && jobId) {
          this.idempotency.set(key, jobId);
        }
      }
    }

    let recoveredInterrupted = 0;
    const files = await listJsonFiles(this.paths.jobsDir);
    for (const file of files) {
      const loaded = await readJsonFile<unknown>(
        path.join(this.paths.jobsDir, file),
      );
      if (!loaded.ok) {
        this.corruptJobCount += 1;
        continue;
      }
      const job = sanitizeLoadedJob(loaded.value);
      if (!job) {
        this.corruptJobCount += 1;
        continue;
      }

      if (job.status === "running") {
        const now = new Date().toISOString();
        job.status = "failed";
        job.interrupted = true;
        job.failedAt = now;
        job.completedAt = now;
        job.updatedAt = now;
        job.progressLabel = "Interrupted";
        job.error = {
          public_error:
            "Your recruiting board build was interrupted. Please try again.",
          internal_error_code: "RECRUITING_ENGINE_JOB_INTERRUPTED",
          retryable: true,
        };
        recoveredInterrupted += 1;
        await this.persistJob(job);
      }

      this.jobs.set(job.jobId, job);

      if (job.status === "completed" || job.status === "completed_empty") {
        const resultFile = resultPath(this.paths, job.jobId);
        const resultLoaded =
          await readJsonFile<RecruitingEnginePackageResult>(resultFile);
        if (resultLoaded.ok) {
          this.results.set(job.jobId, resultLoaded.value);
          job.resultPath = resultFile;
        }
      }
    }

    // Drop idempotency entries that no longer resolve to a known job.
    let idempotencyDirty = false;
    for (const [key, jobId] of [...this.idempotency.entries()]) {
      if (!this.jobs.has(jobId)) {
        this.idempotency.delete(key);
        idempotencyDirty = true;
      }
    }
    if (idempotencyDirty || !idem.ok) {
      await this.persistIdempotency();
    }

    return { recoveredInterrupted };
  }

  getJob(jobId: string): DurableJobRecord | null {
    return this.jobs.get(jobId) ?? null;
  }

  getResult(jobId: string): RecruitingEnginePackageResult | null {
    return this.results.get(jobId) ?? null;
  }

  lookupIdempotency(key: string): string | null {
    return this.idempotency.get(key) ?? null;
  }

  listQueuedJobIds(): string[] {
    return [...this.jobs.values()]
      .filter((job) => job.status === "queued")
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((job) => job.jobId);
  }

  async createJob(
    request: RecruitingEngineBuildRequest,
    jobId: string,
    options?: { idempotencyKey?: string },
  ): Promise<DurableJobRecord> {
    const createdAt = new Date().toISOString();
    const record: DurableJobRecord = {
      jobId,
      status: "queued",
      createdAt,
      updatedAt: createdAt,
      progressLabel: "Queued",
      request,
      attemptCount: 0,
      resultPath: null,
    };
    this.jobs.set(jobId, record);
    const idempotencyKey = options?.idempotencyKey?.trim();
    if (idempotencyKey) {
      this.idempotency.set(idempotencyKey, jobId);
      await this.persistIdempotency();
    }
    await this.persistJob(record);
    return record;
  }

  async updateJob(
    jobId: string,
    patch: Partial<{
      status: DurableJobRecord["status"];
      progressLabel: string;
      startedAt: string | undefined;
      completedAt: string | undefined;
      failedAt: string | undefined;
      error: RecruitingEngineError | undefined;
      attemptCount: number;
      interrupted: boolean | undefined;
      resultPath: string | null | undefined;
    }>,
  ): Promise<DurableJobRecord | null> {
    const job = this.jobs.get(jobId);
    if (!job) return null;
    Object.assign(job, patch);
    job.updatedAt = new Date().toISOString();
    await this.persistJob(job);
    return job;
  }

  async saveResult(
    jobId: string,
    result: RecruitingEnginePackageResult,
  ): Promise<void> {
    const file = resultPath(this.paths, jobId);
    await writeJsonAtomic(file, result);
    this.results.set(jobId, result);
    await this.updateJob(jobId, { resultPath: file });
  }

  private async persistJob(job: DurableJobRecord): Promise<void> {
    // Never persist in-memory result payloads on the job record itself.
    const { ...safe } = job;
    await writeJsonAtomic(jobPath(this.paths, job.jobId), safe);
  }

  private async persistIdempotency(): Promise<void> {
    const obj: Record<string, string> = {};
    for (const [key, jobId] of this.idempotency.entries()) {
      obj[key] = jobId;
    }
    await writeJsonAtomic(this.paths.idempotencyPath, obj);
  }
}
