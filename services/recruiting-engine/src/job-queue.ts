import { randomUUID } from "node:crypto";
import type {
  RecruitingEngineBuildRequest,
  RecruitingEngineError,
  RecruitingEngineJobStatusCode,
  RecruitingEnginePackageResult,
} from "@/lib/recruiting-board/recruiting-engine-contract";
import { parsedWeeklyPackageToEngineResult } from "@/lib/recruiting-board/recruiting-engine-contract";
import { parseWeeklyPackageFromDir } from "@/lib/recruiting-board/parse-weekly-package";
import type { ServiceConfig } from "./config.js";
import { buildPublicError, sanitizeInternalLogMessage } from "./errors.js";
import { writeJobAthleteCsv } from "./athlete-csv.js";
import {
  getWeeklyPackageDir,
  runWeeklyPackageWorkflow,
} from "./engine-runner.js";
import { sanitizePackageResultForApi } from "./result-sanitizer.js";
import {
  DurableJobStore,
  type DurableJobRecord,
} from "./durable-store.js";

export interface RecruitingEngineJobRecord {
  jobId: string;
  status: RecruitingEngineJobStatusCode;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
  failedAt?: string;
  progressLabel: string;
  request: RecruitingEngineBuildRequest;
  result?: RecruitingEnginePackageResult;
  error?: RecruitingEngineError;
}

export interface CreateJobResult {
  jobId: string;
  status: RecruitingEngineJobStatusCode;
  createdAt: string;
}

export type JobRunner = (
  jobId: string,
  request: RecruitingEngineBuildRequest,
) => Promise<RecruitingEnginePackageResult>;

function toApiStatus(
  status: DurableJobRecord["status"],
): RecruitingEngineJobStatusCode {
  if (status === "completed_empty") return "completed";
  return status;
}

function toPublicRecord(
  job: DurableJobRecord,
  result?: RecruitingEnginePackageResult | null,
): RecruitingEngineJobRecord {
  return {
    jobId: job.jobId,
    status: toApiStatus(job.status),
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    startedAt: job.startedAt,
    completedAt: job.completedAt,
    failedAt: job.failedAt,
    progressLabel: job.progressLabel,
    request: job.request,
    result: result ?? undefined,
    error: job.error,
  };
}

/**
 * Single-replica durable job queue.
 * Persists job metadata + idempotency under RECRUITING_ENGINE_DATA_DIR.
 */
export class InMemoryJobQueue {
  private readonly store: DurableJobStore;
  private activeJobId: string | null = null;
  private readonly queue: string[] = [];
  private acceptingJobs = true;
  private initialized = false;

  constructor(
    private readonly config: ServiceConfig,
    private readonly jobRunner?: JobRunner,
    store?: DurableJobStore,
  ) {
    this.store =
      store ??
      new DurableJobStore(
        config.dataDir ??
          `${config.repoRoot}/services/recruiting-engine/.local-data`,
      );
  }

  async init(): Promise<{ recoveredInterrupted: number }> {
    const recovery = await this.store.init();
    for (const jobId of this.store.listQueuedJobIds()) {
      if (!this.queue.includes(jobId)) {
        this.queue.push(jobId);
      }
    }
    this.initialized = true;
    void this.pumpQueue();
    return recovery;
  }

  stopAcceptingJobs(): void {
    this.acceptingJobs = false;
  }

  isAcceptingJobs(): boolean {
    return this.acceptingJobs;
  }

  getActiveJobId(): string | null {
    return this.activeJobId;
  }

  getDataDir(): string {
    return this.store.paths.dataDir;
  }

  async createJob(
    request: RecruitingEngineBuildRequest,
    options?: { idempotencyKey?: string },
  ): Promise<CreateJobResult> {
    if (!this.initialized) {
      await this.init();
    }
    if (!this.acceptingJobs) {
      throw Object.assign(new Error("Service is shutting down"), {
        code: "RECRUITING_ENGINE_SHUTTING_DOWN",
      });
    }

    const idempotencyKey = options?.idempotencyKey?.trim();
    if (idempotencyKey) {
      const existingId = this.store.lookupIdempotency(idempotencyKey);
      if (existingId) {
        const existing = this.store.getJob(existingId);
        if (existing) {
          // Same key + terminal success → return existing (no duplicate results).
          if (
            existing.status === "completed" ||
            existing.status === "completed_empty" ||
            existing.status === "queued" ||
            existing.status === "running"
          ) {
            return {
              jobId: existing.jobId,
              status: toApiStatus(existing.status),
              createdAt: existing.createdAt,
            };
          }

          // Retryable failure (including process-interrupted): re-queue same job id.
          if (
            existing.status === "failed" &&
            existing.error?.retryable !== false
          ) {
            await this.store.updateJob(existing.jobId, {
              status: "queued",
              progressLabel: "Queued",
              error: undefined,
              interrupted: false,
              failedAt: undefined,
              completedAt: undefined,
              startedAt: undefined,
            });
            if (!this.queue.includes(existing.jobId)) {
              this.queue.push(existing.jobId);
            }
            void this.pumpQueue();
            return {
              jobId: existing.jobId,
              status: "queued",
              createdAt: existing.createdAt,
            };
          }

          return {
            jobId: existing.jobId,
            status: toApiStatus(existing.status),
            createdAt: existing.createdAt,
          };
        }
      }
    }

    const jobId = randomUUID();
    const record = await this.store.createJob(request, jobId, {
      idempotencyKey: idempotencyKey || undefined,
    });
    this.queue.push(jobId);
    void this.pumpQueue();
    return {
      jobId: record.jobId,
      status: "queued",
      createdAt: record.createdAt,
    };
  }

  getJob(jobId: string): RecruitingEngineJobRecord | null {
    const job = this.store.getJob(jobId);
    if (!job) return null;
    const result =
      job.status === "completed" || job.status === "completed_empty"
        ? this.store.getResult(jobId)
        : null;
    return toPublicRecord(job, result);
  }

  private async pumpQueue(): Promise<void> {
    if (this.activeJobId) return;
    const nextJobId = this.queue.shift();
    if (!nextJobId) return;

    const job = this.store.getJob(nextJobId);
    if (!job || job.status !== "queued") {
      void this.pumpQueue();
      return;
    }

    this.activeJobId = nextJobId;
    await this.store.updateJob(nextJobId, {
      status: "running",
      startedAt: new Date().toISOString(),
      progressLabel: "Starting build",
      attemptCount: job.attemptCount + 1,
      interrupted: false,
      error: undefined,
    });

    try {
      const result = await this.runEngineJob(nextJobId, job.request, (label) => {
        void this.store.updateJob(nextJobId, { progressLabel: label });
      });
      const empty =
        !result.best_25_targets || result.best_25_targets.length === 0;
      await this.store.saveResult(nextJobId, result);
      await this.store.updateJob(nextJobId, {
        status: empty ? "completed_empty" : "completed",
        completedAt: new Date().toISOString(),
        progressLabel: "Complete",
        error: undefined,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unknown engine failure";
      console.error(
        `[recruiting-engine] job ${nextJobId} failed: ${sanitizeInternalLogMessage(message)}`,
      );
      const now = new Date().toISOString();
      await this.store.updateJob(nextJobId, {
        status: "failed",
        failedAt: now,
        completedAt: now,
        progressLabel: "Failed",
        error: buildPublicError(
          "Your recruiting board build could not be completed. Please try again.",
          "RECRUITING_ENGINE_JOB_FAILED",
          true,
        ),
      });
    } finally {
      this.activeJobId = null;
      void this.pumpQueue();
    }
  }

  private async runEngineJob(
    jobId: string,
    request: RecruitingEngineBuildRequest,
    onProgress: (label: string) => void,
  ): Promise<RecruitingEnginePackageResult> {
    if (this.jobRunner) {
      onProgress("Running build");
      const result = await this.jobRunner(jobId, request);
      return sanitizePackageResultForApi(result);
    }

    onProgress("Saving athlete profile");
    const csvPaths = await writeJobAthleteCsv(
      this.config.workRoot,
      this.config.engineRoot,
      jobId,
      request,
    );

    await runWeeklyPackageWorkflow(
      this.config.engineRoot,
      this.config.pythonCommand,
      csvPaths.engineRelativePath,
      (line) => {
        console.log(
          `[recruiting-engine] ${sanitizeInternalLogMessage(line)}`,
        );
      },
      onProgress,
    );

    onProgress("Reading package outputs");
    const packageDir = getWeeklyPackageDir(this.config.engineRoot);
    const parsed = await parseWeeklyPackageFromDir(packageDir);
    return sanitizePackageResultForApi(parsedWeeklyPackageToEngineResult(parsed));
  }
}
