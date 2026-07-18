import "server-only";

import type {
  RecruitingEngineBuildRequest,
  RecruitingEngineCreateJobResponse,
  RecruitingEngineError,
  RecruitingEngineJobStatus,
  RecruitingEngineJobStatusCode,
  RecruitingEnginePackageResult,
} from "./recruiting-engine-contract";
import {
  engineResultToParsedWeeklyPackage,
  isRecruitingEngineTerminalStatus,
} from "./recruiting-engine-contract";
import {
  getRecruitingEngineServiceToken,
  getRecruitingEngineServiceUrl,
} from "./recruiting-engine-env";
import type {
  RecruitingEngineAdapter,
  RecruitingEngineBuildContext,
  RecruitingEngineBuildOutcome,
} from "./recruiting-engine-adapter.types";
import {
  buildEngineFailure,
  buildEngineFailureFromMessage,
  buildEngineSuccess,
} from "./recruiting-engine-adapter.types";
import type { ParsedWeeklyPackage } from "./types";

/** Bound for upstream createJob so Workers cannot hang indefinitely. */
export const EXTERNAL_ENGINE_CREATE_JOB_TIMEOUT_MS = 25_000;

/** Minimum gap between upstream status polls for a session. */
export const EXTERNAL_ENGINE_POLL_INTERVAL_MS = 3_000;

const DEFAULT_MAX_POLL_MS = 10 * 60 * 1_000;

export interface ExternalRecruitingEngineClientOptions {
  serviceUrl?: string | null;
  serviceToken?: string | null;
  fetchImpl?: typeof fetch;
  pollIntervalMs?: number;
  maxPollMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

export type ExternalJobCreateOutcome =
  | {
      ok: true;
      externalJobId: string;
      status: RecruitingEngineJobStatusCode;
    }
  | { ok: false; error: RecruitingEngineError };

export type ExternalJobStatusOutcome =
  | { ok: true; jobStatus: RecruitingEngineJobStatus }
  | { ok: false; error: RecruitingEngineError };

export type ExternalJobResultOutcome =
  | { ok: true; package: ParsedWeeklyPackage }
  | { ok: false; error: RecruitingEngineError };

export interface ExternalRecruitingEngineClient {
  createJob(
    request: RecruitingEngineBuildRequest,
    context?: Pick<RecruitingEngineBuildContext, "onLog"> & {
      idempotencyKey?: string;
    },
  ): Promise<ExternalJobCreateOutcome>;
  getJobStatus(externalJobId: string): Promise<ExternalJobStatusOutcome>;
  getJobResult(externalJobId: string): Promise<ExternalJobResultOutcome>;
}

function resolveStatusUrl(serviceUrl: string, jobId: string): string {
  return `${serviceUrl}/recruiting-engine/jobs/${encodeURIComponent(jobId)}`;
}

function resolveResultUrl(serviceUrl: string, jobId: string): string {
  return `${serviceUrl}/recruiting-engine/jobs/${encodeURIComponent(jobId)}/result`;
}

function authHeaders(
  serviceToken: string,
  idempotencyKey?: string,
  serviceUrl?: string,
): HeadersInit {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${serviceToken}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (idempotencyKey?.trim()) {
    headers["Idempotency-Key"] = idempotencyKey.trim();
  }
  // localtunnel interstitial bypass for preview ingress hosts.
  try {
    if (serviceUrl) {
      const host = new URL(serviceUrl).hostname.toLowerCase();
      if (host.endsWith(".loca.lt")) {
        headers["Bypass-Tunnel-Reminder"] = "true";
      }
    }
  } catch {
    /* ignore */
  }
  return headers;
}

function createTimeoutSignal(ms: number): AbortSignal {
  if (typeof AbortSignal !== "undefined" && "timeout" in AbortSignal) {
    const timeoutFn = (
      AbortSignal as unknown as { timeout?: (delay: number) => AbortSignal }
    ).timeout;
    if (typeof timeoutFn === "function") {
      return timeoutFn(ms);
    }
  }
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
}

async function readJsonResponse<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

function extractExternalJobId(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  if (typeof record.external_job_id === "string" && record.external_job_id) {
    return record.external_job_id;
  }
  // Backward-compatible fallback for older service responses.
  if (typeof record.job_id === "string" && record.job_id) {
    return record.job_id;
  }
  return null;
}

function mapHttpFailure(
  status: number,
  body: RecruitingEngineError | null,
): RecruitingEngineError {
  if (body?.public_error) {
    return body;
  }

  if (status === 401 || status === 403) {
    return {
      public_error:
        "Recruiting builds are not configured yet. Please try again later.",
      internal_error_code: "RECRUITING_ENGINE_EXTERNAL_UNAUTHORIZED",
      retryable: false,
    };
  }

  if (status === 404) {
    return {
      public_error:
        "The recruiting engine endpoint was not found. Please try again later.",
      internal_error_code: "RECRUITING_ENGINE_EXTERNAL_NOT_FOUND",
      retryable: false,
    };
  }

  if (status === 530 || status === 1033) {
    return {
      public_error:
        "The recruiting engine is temporarily unavailable. Please try again shortly.",
      internal_error_code: "RECRUITING_ENGINE_EXTERNAL_TUNNEL_UNAVAILABLE",
      retryable: true,
    };
  }

  if (status >= 500) {
    return {
      public_error:
        "The recruiting engine is temporarily unavailable. Please try again shortly.",
      internal_error_code: "RECRUITING_ENGINE_EXTERNAL_UPSTREAM_ERROR",
      retryable: true,
    };
  }

  return {
    public_error:
      "We could not start your recruiting board build. Please try again.",
    internal_error_code: "RECRUITING_ENGINE_EXTERNAL_REQUEST_FAILED",
    retryable: true,
  };
}

function resolveCredentials(options: ExternalRecruitingEngineClientOptions): {
  serviceUrl: string;
  serviceToken: string;
} | null {
  // `null` means explicitly unconfigured (do not fall through to process.env).
  // `undefined` means “use environment defaults”.
  const serviceUrl =
    options.serviceUrl === undefined
      ? getRecruitingEngineServiceUrl()
      : options.serviceUrl;
  const serviceToken =
    options.serviceToken === undefined
      ? getRecruitingEngineServiceToken()
      : options.serviceToken;
  if (!serviceUrl || !serviceToken) return null;
  return { serviceUrl, serviceToken };
}

export function createExternalRecruitingEngineClient(
  options: ExternalRecruitingEngineClientOptions = {},
): ExternalRecruitingEngineClient {
  const fetchImpl = options.fetchImpl ?? fetch;

  return {
    async createJob(request, context) {
      const credentials = resolveCredentials(options);
      if (!credentials) {
        return {
          ok: false,
          error: {
            public_error:
              "Recruiting builds are not configured yet. Please try again later.",
            internal_error_code: "RECRUITING_ENGINE_EXTERNAL_NOT_CONFIGURED",
            retryable: false,
          },
        };
      }

      await context?.onLog?.(
        "Sending your recruiting profile to the recruiting engine.",
      );

      let buildResponse: Response;
      try {
        buildResponse = await fetchImpl(
          `${credentials.serviceUrl}/recruiting-engine/jobs`,
          {
            method: "POST",
            headers: authHeaders(
              credentials.serviceToken,
              context?.idempotencyKey,
              credentials.serviceUrl,
            ),
            body: JSON.stringify(request),
            signal: createTimeoutSignal(EXTERNAL_ENGINE_CREATE_JOB_TIMEOUT_MS),
          },
        );
      } catch {
        return {
          ok: false,
          error: {
            public_error:
              "The recruiting engine is temporarily unavailable. Please try again shortly.",
            internal_error_code: "RECRUITING_ENGINE_EXTERNAL_NETWORK_ERROR",
            retryable: true,
          },
        };
      }

      const buildBody = await readJsonResponse<
        RecruitingEngineCreateJobResponse | RecruitingEngineError
      >(buildResponse);

      if (!buildResponse.ok) {
        return {
          ok: false,
          error: mapHttpFailure(
            buildResponse.status,
            buildBody && "public_error" in buildBody ? buildBody : null,
          ),
        };
      }

      const jobId = extractExternalJobId(buildBody);
      if (!jobId) {
        return {
          ok: false,
          error: {
            public_error:
              "The recruiting engine returned an unexpected response.",
            internal_error_code:
              "RECRUITING_ENGINE_EXTERNAL_INVALID_BUILD_RESPONSE",
            retryable: true,
          },
        };
      }

      const status: RecruitingEngineJobStatusCode =
        buildBody &&
        "status" in buildBody &&
        typeof buildBody.status === "string"
          ? (buildBody.status as RecruitingEngineJobStatusCode)
          : "queued";

      await context?.onLog?.(`Recruiting engine job ${jobId} started.`);
      return { ok: true, externalJobId: jobId, status };
    },

    async getJobStatus(externalJobId) {
      const credentials = resolveCredentials(options);
      if (!credentials) {
        return {
          ok: false,
          error: {
            public_error:
              "Recruiting builds are not configured yet. Please try again later.",
            internal_error_code: "RECRUITING_ENGINE_EXTERNAL_NOT_CONFIGURED",
            retryable: false,
          },
        };
      }

      let statusResponse: Response;
      try {
        statusResponse = await fetchImpl(
          resolveStatusUrl(credentials.serviceUrl, externalJobId),
          {
            method: "GET",
            headers: authHeaders(
              credentials.serviceToken,
              undefined,
              credentials.serviceUrl,
            ),
          },
        );
      } catch {
        return {
          ok: false,
          error: {
            public_error:
              "Lost connection while waiting for your recruiting board.",
            internal_error_code: "RECRUITING_ENGINE_EXTERNAL_POLL_NETWORK_ERROR",
            retryable: true,
          },
        };
      }

      const statusBody = await readJsonResponse<
        RecruitingEngineJobStatus | RecruitingEngineError
      >(statusResponse);

      if (!statusResponse.ok) {
        return {
          ok: false,
          error: mapHttpFailure(
            statusResponse.status,
            statusBody &&
              "public_error" in statusBody &&
              !("status" in statusBody)
              ? (statusBody as RecruitingEngineError)
              : null,
          ),
        };
      }

      if (!statusBody || !("status" in statusBody)) {
        return {
          ok: false,
          error: {
            public_error:
              "The recruiting engine returned an unexpected status response.",
            internal_error_code:
              "RECRUITING_ENGINE_EXTERNAL_INVALID_STATUS_RESPONSE",
            retryable: true,
          },
        };
      }

      return { ok: true, jobStatus: statusBody as RecruitingEngineJobStatus };
    },

    async getJobResult(externalJobId) {
      const credentials = resolveCredentials(options);
      if (!credentials) {
        return {
          ok: false,
          error: {
            public_error:
              "Recruiting builds are not configured yet. Please try again later.",
            internal_error_code: "RECRUITING_ENGINE_EXTERNAL_NOT_CONFIGURED",
            retryable: false,
          },
        };
      }

      let resultResponse: Response;
      try {
        resultResponse = await fetchImpl(
          resolveResultUrl(credentials.serviceUrl, externalJobId),
          {
            method: "GET",
            headers: authHeaders(
              credentials.serviceToken,
              undefined,
              credentials.serviceUrl,
            ),
          },
        );
      } catch {
        return {
          ok: false,
          error: {
            public_error:
              "Lost connection while fetching your recruiting board.",
            internal_error_code:
              "RECRUITING_ENGINE_EXTERNAL_RESULT_NETWORK_ERROR",
            retryable: true,
          },
        };
      }

      const resultBody = await readJsonResponse<
        RecruitingEnginePackageResult | RecruitingEngineError
      >(resultResponse);

      if (!resultResponse.ok) {
        return {
          ok: false,
          error: mapHttpFailure(
            resultResponse.status,
            resultBody && "public_error" in resultBody ? resultBody : null,
          ),
        };
      }

      if (!resultBody || "public_error" in resultBody) {
        return {
          ok: false,
          error: {
            public_error:
              "The recruiting engine finished without a package result.",
            internal_error_code: "RECRUITING_ENGINE_EXTERNAL_RESULT_MISSING",
            retryable: true,
          },
        };
      }

      return {
        ok: true,
        package: engineResultToParsedWeeklyPackage(resultBody),
      };
    },
  };
}

export function createExternalRecruitingEngineAdapter(
  options: ExternalRecruitingEngineClientOptions = {},
): RecruitingEngineAdapter & { client: ExternalRecruitingEngineClient } {
  const client = createExternalRecruitingEngineClient(options);
  const pollIntervalMs =
    options.pollIntervalMs ?? EXTERNAL_ENGINE_POLL_INTERVAL_MS;
  const maxPollMs = options.maxPollMs ?? DEFAULT_MAX_POLL_MS;
  const sleep =
    options.sleep ??
    ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));

  return {
    mode: "external",
    client,

    async buildPackage(
      request: RecruitingEngineBuildRequest,
      context: RecruitingEngineBuildContext,
    ): Promise<RecruitingEngineBuildOutcome> {
      const created = await client.createJob(request, context);
      if (!created.ok) {
        return buildEngineFailure(created.error);
      }

      const startedAt = Date.now();
      while (Date.now() - startedAt < maxPollMs) {
        const statusOutcome = await client.getJobStatus(created.externalJobId);
        if (!statusOutcome.ok) {
          return buildEngineFailure(statusOutcome.error);
        }

        const jobStatus = statusOutcome.jobStatus;

        if (jobStatus.status === "failed") {
          if (jobStatus.public_error) {
            return buildEngineFailureFromMessage(
              jobStatus.public_error,
              "RECRUITING_ENGINE_EXTERNAL_JOB_FAILED",
              jobStatus.retryable ?? true,
            );
          }
          return buildEngineFailureFromMessage(
            "Your recruiting board build could not be completed.",
            "RECRUITING_ENGINE_EXTERNAL_JOB_FAILED",
            true,
          );
        }

        if (jobStatus.status === "completed") {
          const resultOutcome = await client.getJobResult(created.externalJobId);
          if (!resultOutcome.ok) {
            return buildEngineFailure(resultOutcome.error);
          }
          await context.onLog?.("Recruiting engine package received.");
          return buildEngineSuccess(resultOutcome.package);
        }

        if (!isRecruitingEngineTerminalStatus(jobStatus.status)) {
          await sleep(pollIntervalMs);
          continue;
        }

        return buildEngineFailureFromMessage(
          "Your recruiting board build ended in an unknown state.",
          "RECRUITING_ENGINE_EXTERNAL_UNKNOWN_STATUS",
          true,
        );
      }

      return buildEngineFailureFromMessage(
        "Your recruiting board build is taking longer than expected. Please try again.",
        "RECRUITING_ENGINE_EXTERNAL_POLL_TIMEOUT",
        true,
      );
    },
  };
}

export const externalRecruitingEngineAdapter =
  createExternalRecruitingEngineAdapter();
