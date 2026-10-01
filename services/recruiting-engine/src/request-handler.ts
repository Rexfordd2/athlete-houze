import type { IncomingMessage, ServerResponse } from "node:http";
import type {
  RecruitingEngineError,
  RecruitingEngineJobStatus,
  RecruitingEnginePackageResult,
} from "@/lib/recruiting-board/recruiting-engine-contract";
import {
  RECRUITING_ENGINE_FORBIDDEN_REQUEST_KEYS,
  recruitingEngineBuildRequestSchema,
} from "@/lib/recruiting-board/recruiting-engine-contract";
import { isAuthorizedRequest } from "./auth.js";
import { buildHealthResponse } from "./config.js";
import { buildPublicError } from "./errors.js";
import type { InMemoryJobQueue, RecruitingEngineJobRecord } from "./job-queue.js";
import {
  publicResultNotReadyError,
  sanitizePackageResultForApi,
} from "./result-sanitizer.js";

interface RouteMatch {
  method: "GET" | "POST";
  pattern: RegExp;
  /** When true, bearer auth is not required (health only). */
  public?: boolean;
  handler: (
    request: IncomingMessage,
    response: ServerResponse,
    params: Record<string, string>,
  ) => Promise<void>;
}

function sendJson(
  response: ServerResponse,
  status: number,
  body: unknown,
): void {
  const payload = JSON.stringify(body);
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Content-Length", Buffer.byteLength(payload));
  response.end(payload);
}

function sendError(
  response: ServerResponse,
  status: number,
  error: RecruitingEngineError,
): void {
  sendJson(response, status, error);
}

async function readJsonBody<T>(request: IncomingMessage): Promise<T | null> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  if (chunks.length === 0) return null;
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as T;
  } catch {
    return null;
  }
}

function containsForbiddenRequestKeys(body: unknown): boolean {
  if (!body || typeof body !== "object") return false;
  const record = body as Record<string, unknown>;
  return RECRUITING_ENGINE_FORBIDDEN_REQUEST_KEYS.some((key) =>
    Object.prototype.hasOwnProperty.call(record, key),
  );
}

function mapJobStatus(job: RecruitingEngineJobRecord): RecruitingEngineJobStatus {
  return {
    external_job_id: job.jobId,
    status: job.status,
    created_at: job.createdAt,
    updated_at: job.updatedAt,
    started_at: job.startedAt,
    completed_at: job.completedAt,
    failed_at: job.failedAt,
    progress_label: job.progressLabel,
    public_error: job.error?.public_error,
    retryable: job.error?.retryable,
  };
}

function sendHealth(
  response: ServerResponse,
  options: {
    version?: string;
    buildSha?: string | null;
    buildTime?: string | null;
    isReady?: () => boolean;
  },
): void {
  const ready = options.isReady ? options.isReady() : true;
  sendJson(
    response,
    ready ? 200 : 503,
    buildHealthResponse({
      version: options.version,
      buildSha: options.buildSha,
      buildTime: options.buildTime,
      ready,
    }),
  );
}

export function createRequestHandler(options: {
  serviceToken: string;
  jobQueue: InMemoryJobQueue;
  version?: string;
  buildSha?: string | null;
  buildTime?: string | null;
  isReady?: () => boolean;
}): (request: IncomingMessage, response: ServerResponse) => Promise<void> {
  const routes: RouteMatch[] = [
    {
      method: "GET",
      pattern: /^\/health\/?$/,
      public: true,
      handler: async (_request, response) => {
        sendHealth(response, options);
      },
    },
    {
      method: "GET",
      pattern: /^\/healthz\/?$/,
      public: true,
      handler: async (_request, response) => {
        sendHealth(response, options);
      },
    },
    {
      method: "POST",
      pattern: /^\/recruiting-engine\/jobs\/?$/,
      handler: async (request, response) => {
        if (!options.jobQueue.isAcceptingJobs()) {
          sendError(
            response,
            503,
            buildPublicError(
              "The recruiting engine is shutting down. Please try again shortly.",
              "RECRUITING_ENGINE_SHUTTING_DOWN",
              true,
            ),
          );
          return;
        }

        const body = await readJsonBody<unknown>(request);

        if (containsForbiddenRequestKeys(body)) {
          sendError(
            response,
            400,
            buildPublicError(
              "The recruiting profile payload was invalid.",
              "RECRUITING_ENGINE_INVALID_REQUEST",
              false,
            ),
          );
          return;
        }

        const parsed = recruitingEngineBuildRequestSchema.safeParse(body);
        if (!parsed.success) {
          sendError(
            response,
            400,
            buildPublicError(
              "The recruiting profile payload was invalid.",
              "RECRUITING_ENGINE_INVALID_REQUEST",
              false,
            ),
          );
          return;
        }

        const rawIdempotency = request.headers["idempotency-key"];
        const idempotencyKey =
          typeof rawIdempotency === "string"
            ? rawIdempotency.trim()
            : Array.isArray(rawIdempotency)
              ? rawIdempotency[0]?.trim()
              : undefined;

        const created = await options.jobQueue.createJob(parsed.data, {
          idempotencyKey: idempotencyKey || undefined,
        });

        sendJson(response, 202, {
          external_job_id: created.jobId,
          status: created.status,
          created_at: created.createdAt,
        });
      },
    },
    {
      method: "GET",
      pattern: /^\/recruiting-engine\/jobs\/([^/]+)\/result\/?$/,
      handler: async (_request, response, params) => {
        const job = options.jobQueue.getJob(params.jobId!);
        if (!job) {
          sendError(
            response,
            404,
            buildPublicError(
              "That recruiting build job was not found.",
              "RECRUITING_ENGINE_JOB_NOT_FOUND",
              false,
            ),
          );
          return;
        }

        if (job.status === "failed") {
          sendError(
            response,
            409,
            job.error ??
              buildPublicError(
                "Your recruiting board build could not be completed.",
                "RECRUITING_ENGINE_JOB_FAILED",
                true,
              ),
          );
          return;
        }

        if (job.status !== "completed" || !job.result) {
          sendError(response, 409, publicResultNotReadyError());
          return;
        }

        let safeResult: RecruitingEnginePackageResult;
        try {
          safeResult = sanitizePackageResultForApi(job.result);
        } catch {
          sendError(
            response,
            500,
            buildPublicError(
              "The recruiting engine is temporarily unavailable.",
              "RECRUITING_ENGINE_INTERNAL_ERROR",
              true,
            ),
          );
          return;
        }

        sendJson(response, 200, safeResult);
      },
    },
    {
      method: "GET",
      pattern: /^\/recruiting-engine\/jobs\/([^/]+)\/?$/,
      handler: async (_request, response, params) => {
        const job = options.jobQueue.getJob(params.jobId!);
        if (!job) {
          sendError(
            response,
            404,
            buildPublicError(
              "That recruiting build job was not found.",
              "RECRUITING_ENGINE_JOB_NOT_FOUND",
              false,
            ),
          );
          return;
        }

        sendJson(response, 200, mapJobStatus(job));
      },
    },
  ];

  return async (request, response) => {
    const method = request.method ?? "GET";
    const url = new URL(request.url ?? "/", "http://localhost");
    const pathname = url.pathname;

    for (const route of routes) {
      if (route.method !== method) continue;
      const match = pathname.match(route.pattern);
      if (!match) continue;

      if (!route.public && !isAuthorizedRequest(request, options.serviceToken)) {
        sendError(
          response,
          401,
          buildPublicError(
            "Recruiting engine authentication failed.",
            "RECRUITING_ENGINE_UNAUTHORIZED",
            false,
          ),
        );
        return;
      }

      const params: Record<string, string> = {};
      if (match[1]) params.jobId = match[1];

      try {
        await route.handler(request, response, params);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown handler failure";
        console.error(
          `[recruiting-engine] request failed: ${message
            .replace(/[A-Za-z]:\\[^\s]+/g, "[path]")
            .replace(/\/[^\s]+/g, "[path]")}`,
        );
        sendError(
          response,
          500,
          buildPublicError(
            "The recruiting engine is temporarily unavailable.",
            "RECRUITING_ENGINE_INTERNAL_ERROR",
            true,
          ),
        );
      }
      return;
    }

    if (!isAuthorizedRequest(request, options.serviceToken)) {
      sendError(
        response,
        401,
        buildPublicError(
          "Recruiting engine authentication failed.",
          "RECRUITING_ENGINE_UNAUTHORIZED",
          false,
        ),
      );
      return;
    }

    sendError(
      response,
      404,
      buildPublicError(
        "That recruiting engine endpoint was not found.",
        "RECRUITING_ENGINE_NOT_FOUND",
        false,
      ),
    );
  };
}
