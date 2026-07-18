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

// PRIVATE PILOT ONLY: in-memory queue. Jobs are lost on restart; not safe for
// multiple replicas. Durable upgrade plan (not implemented):
// docs/RECRUITING_ENGINE_DURABLE_QUEUE_PLAN.md
export class InMemoryJobQueue {
  private readonly jobs = new Map<string, RecruitingEngineJobRecord>();
  private readonly idempotencyKeys = new Map<string, string>();
  private activeJobId: string | null = null;
  private readonly queue: string[] = [];

  constructor(
    private readonly config: ServiceConfig,
    private readonly jobRunner?: JobRunner,
  ) {}

  createJob(
    request: RecruitingEngineBuildRequest,
    options?: { idempotencyKey?: string },
  ): CreateJobResult {
    const idempotencyKey = options?.idempotencyKey?.trim();
    if (idempotencyKey) {
      const existingId = this.idempotencyKeys.get(idempotencyKey);
      if (existingId) {
        const existing = this.jobs.get(existingId);
        if (existing) {
          return {
            jobId: existing.jobId,
            status: existing.status,
            createdAt: existing.createdAt,
          };
        }
      }
    }

    const jobId = randomUUID();
    const createdAt = new Date().toISOString();
    const record: RecruitingEngineJobRecord = {
      jobId,
      status: "queued",
      createdAt,
      updatedAt: createdAt,
      progressLabel: "Queued",
      request,
    };
    this.jobs.set(jobId, record);
    if (idempotencyKey) {
      this.idempotencyKeys.set(idempotencyKey, jobId);
    }
    this.queue.push(jobId);
    void this.pumpQueue();
    return { jobId, status: "queued", createdAt };
  }

  getJob(jobId: string): RecruitingEngineJobRecord | null {
    return this.jobs.get(jobId) ?? null;
  }

  private touch(
    job: RecruitingEngineJobRecord,
    patch: Partial<
      Pick<
        RecruitingEngineJobRecord,
        | "status"
        | "progressLabel"
        | "startedAt"
        | "completedAt"
        | "failedAt"
        | "result"
        | "error"
      >
    >,
  ): void {
    Object.assign(job, patch);
    job.updatedAt = new Date().toISOString();
  }

  private async pumpQueue(): Promise<void> {
    if (this.activeJobId) return;
    const nextJobId = this.queue.shift();
    if (!nextJobId) return;

    const job = this.jobs.get(nextJobId);
    if (!job) {
      void this.pumpQueue();
      return;
    }

    this.activeJobId = nextJobId;
    this.touch(job, {
      status: "running",
      startedAt: new Date().toISOString(),
      progressLabel: "Starting build",
    });

    try {
      const result = await this.runEngineJob(nextJobId, job.request, (label) => {
        this.touch(job, { progressLabel: label });
      });
      this.touch(job, {
        status: "completed",
        completedAt: new Date().toISOString(),
        progressLabel: "Complete",
        result,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unknown engine failure";
      console.error(
        `[recruiting-engine] job ${nextJobId} failed: ${sanitizeInternalLogMessage(message)}`,
      );
      this.touch(job, {
        status: "failed",
        failedAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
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
