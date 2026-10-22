import "server-only";

import {
  createExternalRecruitingEngineClient,
  EXTERNAL_ENGINE_POLL_INTERVAL_MS,
  type ExternalRecruitingEngineClient,
} from "./recruiting-engine-external-adapter";
import { resolveRecruitingEngineMode } from "./recruiting-engine-mode";
import { enforceVerifiedRecommendationPackage } from "./recommendation-eligibility";
import {
  sanitizePackageForClient,
  sanitizeRecruitingJobLogLine,
  toStoredWeeklyPackage,
} from "./safety-gates";
import {
  appendJobLog,
  loadSession,
  markSessionCompleted,
  markSessionFailed,
  saveSession,
  updateSessionStage,
} from "./session-store";
import type {
  RecruitingBoardSession,
  RecruitingEngineStatusStored,
  RecruitingJobStage,
} from "./types";

const SAFE_MISSING_JOB_ERROR =
  "Your recruiting board build could not continue. Please try again.";
const SAFE_UNEXPECTED_ERROR =
  "We could not finish checking your recruiting board. Please try again.";

function isBuildingStatus(status: RecruitingBoardSession["status"]): boolean {
  return status === "pending" || status === "running";
}

function isExternalEngineSession(session: RecruitingBoardSession): boolean {
  if (session.engineMode === "external") return true;
  if (session.sourceType === "external_engine") return true;
  // Interrupted createJob may leave engineMode unset while runtime is external.
  return resolveRecruitingEngineMode() === "external";
}

function shouldPollExternalSession(
  session: RecruitingBoardSession,
  nowMs: number,
): boolean {
  if (!isBuildingStatus(session.status)) return false;
  if (!isExternalEngineSession(session)) return false;
  if (!session.nextPollAfter) return true;
  return Date.parse(session.nextPollAfter) <= nowMs;
}

function stageForEngineStatus(
  engineStatus: RecruitingEngineStatusStored,
): RecruitingJobStage {
  switch (engineStatus) {
    case "queued":
      return "queued";
    case "running":
      return "building_map";
    case "completed":
      return "parsing_outputs";
    case "failed":
      return "building_map";
  }
}

function scheduleNextPoll(now: Date, intervalMs: number): string {
  return new Date(now.getTime() + intervalMs).toISOString();
}

async function failExternalSession(
  sessionId: string,
  publicError: string,
  internalErrorCode: string,
): Promise<RecruitingBoardSession | null> {
  const failed = await markSessionFailed(sessionId, publicError);
  if (!failed) return null;

  failed.engineMode = "external";
  failed.engineStatus = "failed";
  failed.enginePublicError = publicError;
  failed.engineInternalErrorCode = internalErrorCode;
  failed.nextPollAfter = null;
  failed.error = publicError;
  await saveSession(failed);
  await appendJobLog(
    sessionId,
    sanitizeRecruitingJobLogLine(`ERROR: ${internalErrorCode}`),
  );
  return loadSession(sessionId);
}

/**
 * If an external-engine session is still building and the poll throttle allows,
 * check the upstream job once and persist progress / package / failure.
 *
 * Safe to call on every GET — never hammers the external service.
 */
export async function syncExternalEngineSessionIfNeeded(
  sessionId: string,
  options: {
    client?: ExternalRecruitingEngineClient;
    now?: Date;
    pollIntervalMs?: number;
  } = {},
): Promise<RecruitingBoardSession | null> {
  const session = await loadSession(sessionId);
  if (!session) return null;

  if (!isBuildingStatus(session.status) || !isExternalEngineSession(session)) {
    return session;
  }

  const now = options.now ?? new Date();
  const pollIntervalMs =
    options.pollIntervalMs ?? EXTERNAL_ENGINE_POLL_INTERVAL_MS;

  if (!shouldPollExternalSession(session, now.getTime())) {
    return session;
  }

  if (!session.externalJobId) {
    return failExternalSession(
      sessionId,
      SAFE_MISSING_JOB_ERROR,
      "RECRUITING_ENGINE_EXTERNAL_JOB_ID_MISSING",
    );
  }

  const client = options.client ?? createExternalRecruitingEngineClient();

  // Claim the next poll window before the upstream call so concurrent GETs
  // do not stampede the external service.
  session.lastPolledAt = now.toISOString();
  session.nextPollAfter = scheduleNextPoll(now, pollIntervalMs);
  session.updatedAt = now.toISOString();
  await saveSession(session);

  let statusOutcome;
  try {
    statusOutcome = await client.getJobStatus(session.externalJobId);
  } catch {
    return failExternalSession(
      sessionId,
      SAFE_UNEXPECTED_ERROR,
      "RECRUITING_ENGINE_EXTERNAL_POLL_UNEXPECTED",
    );
  }

  if (!statusOutcome.ok) {
    // Transient upstream errors: keep building and retry after throttle.
    if (statusOutcome.error.retryable) {
      await appendJobLog(
        sessionId,
        sanitizeRecruitingJobLogLine(
          statusOutcome.error.public_error || "Engine progress update.",
        ),
      );
      return loadSession(sessionId);
    }
    return failExternalSession(
      sessionId,
      statusOutcome.error.public_error,
      statusOutcome.error.internal_error_code,
    );
  }

  const jobStatus = statusOutcome.jobStatus;
  const engineStatus = jobStatus.status as RecruitingEngineStatusStored;

  if (engineStatus === "failed") {
    const publicError =
      jobStatus.public_error ||
      "Your recruiting board build could not be completed.";
    return failExternalSession(
      sessionId,
      publicError,
      "RECRUITING_ENGINE_EXTERNAL_JOB_FAILED",
    );
  }

  if (engineStatus === "completed") {
    let resultOutcome;
    try {
      resultOutcome = await client.getJobResult(session.externalJobId);
    } catch {
      return failExternalSession(
        sessionId,
        SAFE_UNEXPECTED_ERROR,
        "RECRUITING_ENGINE_EXTERNAL_RESULT_UNEXPECTED",
      );
    }

    if (!resultOutcome.ok) {
      return failExternalSession(
        sessionId,
        resultOutcome.error.public_error,
        resultOutcome.error.internal_error_code,
      );
    }

    const clientSafe = sanitizePackageForClient(resultOutcome.package);
    if (!clientSafe) {
      return failExternalSession(
        sessionId,
        SAFE_UNEXPECTED_ERROR,
        "RECRUITING_ENGINE_EXTERNAL_RESULT_UNEXPECTED",
      );
    }
    const safePackage = toStoredWeeklyPackage(clientSafe);
    const enforced = await enforceVerifiedRecommendationPackage(safePackage);
    if (!enforced.ok) {
      return failExternalSession(sessionId, enforced.publicError, enforced.code);
    }

    await updateSessionStage(sessionId, "parsing_outputs", "running");
    const completed = await markSessionCompleted(sessionId, enforced.package);
    if (completed) {
      completed.engineMode = "external";
      completed.engineStatus = "completed";
      completed.externalJobId = session.externalJobId;
      completed.nextPollAfter = null;
      completed.enginePublicError = null;
      completed.engineInternalErrorCode = null;
      await saveSession(completed);
    }
    await appendJobLog(
      sessionId,
      sanitizeRecruitingJobLogLine(
        enforced.package.best25Targets.length === 0
          ? "Done. No verified football programs matched this profile yet."
          : `Done. ${enforced.package.best25Targets.length} verified targets ready for review.`,
      ),
    );
    return loadSession(sessionId);
  }

  // Still queued / running — persist safe progress only.
  const latest = await loadSession(sessionId);
  if (!latest || !isBuildingStatus(latest.status)) {
    return latest;
  }

  latest.engineStatus = engineStatus === "queued" ? "queued" : "running";
  latest.stage = stageForEngineStatus(latest.engineStatus);
  latest.status = "running";
  latest.enginePublicError = null;
  latest.engineInternalErrorCode = null;
  if (jobStatus.progress_label) {
    latest.jobLog.push(
      `[${now.toISOString()}] ${sanitizeRecruitingJobLogLine(jobStatus.progress_label)}`,
    );
  }
  await saveSession(latest);
  return latest;
}

/** @internal Exported for unit tests. */
export const __externalEnginePollTestUtils = {
  shouldPollExternalSession,
  scheduleNextPoll,
  EXTERNAL_ENGINE_POLL_INTERVAL_MS,
};
