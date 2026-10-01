import "server-only";

import { runRecruitingBoardBuild } from "./build-package";
import { loadSession, saveSession } from "./session-store";
import type { RecruitingBoardSession } from "./types";
import {
  isRecruitingBuildActiveStatus,
  isRecruitingBuildSuccessStatus,
} from "./types";

export class RecruitingBoardRetryError extends Error {
  readonly code:
    | "not_found"
    | "not_retryable"
    | "already_complete"
    | "build_in_progress";

  constructor(
    code: RecruitingBoardRetryError["code"],
    message: string,
  ) {
    super(message);
    this.name = "RecruitingBoardRetryError";
    this.code = code;
  }
}

export type RetryOwnedBuildResult = {
  session: RecruitingBoardSession;
  /** True when this call started a new engine job; false when an in-flight build was reused. */
  started: boolean;
};

/** Per-isolate concurrent retry coalescing. */
const inflightRetries = new Map<string, Promise<RetryOwnedBuildResult>>();

/**
 * Clear prior failed metadata and re-queue an owned session for build.
 * Concurrent callers: only one starts createJob; others reuse the in-flight attempt.
 * Completed / completed_empty sessions are never rebuilt.
 */
export async function prepareOwnedSessionForRetry(
  sessionId: string,
): Promise<RetryOwnedBuildResult> {
  const session = await loadSession(sessionId);
  if (!session) {
    throw new RecruitingBoardRetryError("not_found", "Session not found.");
  }

  if (isRecruitingBuildSuccessStatus(session.status)) {
    throw new RecruitingBoardRetryError(
      "already_complete",
      "This board build is already finished.",
    );
  }

  // In-flight build with a durable external job — do not start a second job.
  if (
    isRecruitingBuildActiveStatus(session.status) &&
    Boolean(session.externalJobId?.trim())
  ) {
    return { session, started: false };
  }

  if (session.status !== "failed" && !isRecruitingBuildActiveStatus(session.status)) {
    throw new RecruitingBoardRetryError(
      "not_retryable",
      "This board cannot be rebuilt from its current state.",
    );
  }

  // Claim the retry: clear failed metadata so a second concurrent caller sees running.
  session.status = "running";
  session.stage = "queued";
  session.error = undefined;
  session.enginePublicError = null;
  session.engineInternalErrorCode = null;
  session.externalJobId = null;
  session.engineStatus = null;
  session.lastPolledAt = null;
  session.nextPollAfter = null;
  session.updatedAt = new Date().toISOString();
  await saveSession(session);

  return { session, started: true };
}

async function runOwnedRetry(sessionId: string): Promise<RetryOwnedBuildResult> {
  const prepared = await prepareOwnedSessionForRetry(sessionId);
  if (!prepared.started) {
    return prepared;
  }

  await runRecruitingBoardBuild(sessionId);
  const latest = await loadSession(sessionId);
  if (!latest) {
    throw new RecruitingBoardRetryError("not_found", "Session not found.");
  }
  return { session: latest, started: true };
}

/**
 * Authenticated owned-session retry: clear failed metadata, start (or reuse) build.
 * Does not invent targets. Board GET must remain read-only — callers poll build-status.
 */
export async function retryOwnedRecruitingBoardBuild(
  sessionId: string,
): Promise<RetryOwnedBuildResult> {
  const existing = inflightRetries.get(sessionId);
  if (existing) {
    const result = await existing;
    return { session: result.session, started: false };
  }

  const pending = runOwnedRetry(sessionId).finally(() => {
    inflightRetries.delete(sessionId);
  });
  inflightRetries.set(sessionId, pending);
  return pending;
}

/** @internal */
export function __resetOwnedRetryInflightForTests(): void {
  inflightRetries.clear();
}
