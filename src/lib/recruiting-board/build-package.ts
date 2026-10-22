import { enforceVerifiedRecommendationPackage } from "./recommendation-eligibility";
import {
  assertRecruitingEngineReady,
  getRecruitingEngineAdapter,
  intakeToEngineBuildRequest,
  resolveRecruitingEngineMode,
} from "./recruiting-engine-adapter";
import {
  createExternalRecruitingEngineClient,
  EXTERNAL_ENGINE_POLL_INTERVAL_MS,
} from "./recruiting-engine-external-adapter";
import { sanitizeRecruitingJobLogLine } from "./safety-gates";
import {
  isClaimLimitedBoardSession,
  buildLimitedClaimBoardPackage,
} from "./limited-claim-board";
import {
  appendJobLog,
  loadSession,
  markSessionCompleted,
  markSessionFailed,
  saveSession,
  updateSessionStage,
} from "./session-store";

function scheduleNextPoll(now: Date, intervalMs: number): string {
  return new Date(now.getTime() + intervalMs).toISOString();
}

async function failBuild(
  sessionId: string,
  publicError: string,
  internalErrorCode?: string,
): Promise<void> {
  await markSessionFailed(sessionId, publicError);
  const session = await loadSession(sessionId);
  if (session) {
    session.enginePublicError = publicError;
    if (internalErrorCode) {
      session.engineInternalErrorCode = internalErrorCode;
    }
    session.engineStatus = "failed";
    await saveSession(session);
  }
  await appendJobLog(
    sessionId,
    sanitizeRecruitingJobLogLine(
      internalErrorCode
        ? `ERROR: ${internalErrorCode}`
        : `ERROR: ${publicError}`,
    ),
  );
}

/**
 * External mode: create the upstream job, persist durable poll fields, return.
 * Long-running completion is driven by GET session polls (see sync-external-engine-session).
 */
async function startExternalRecruitingBoardBuild(
  sessionId: string,
): Promise<void> {
  const session = await loadSession(sessionId);
  if (!session) {
    throw new Error("Session not found.");
  }

  const modeError = assertRecruitingEngineReady("external");
  if (modeError) {
    await failBuild(
      sessionId,
      modeError.public_error,
      modeError.internal_error_code,
    );
    return;
  }

  await updateSessionStage(sessionId, "queued", "running");

  // Re-load under active build: a concurrent retry may have already created a job.
  const beforeCreate = await loadSession(sessionId);
  if (!beforeCreate) return;
  if (beforeCreate.externalJobId?.trim()) {
    return;
  }

  // Mark external mode before createJob so a timed-out/interrupted request can
  // be recovered by build-status (missing job id → honest failed + retry).
  beforeCreate.engineMode = "external";
  beforeCreate.engineStatus = "queued";
  beforeCreate.nextPollAfter = scheduleNextPoll(
    new Date(),
    EXTERNAL_ENGINE_POLL_INTERVAL_MS,
  );
  await saveSession(beforeCreate);

  const request = intakeToEngineBuildRequest(beforeCreate.intake);
  const client = createExternalRecruitingEngineClient();
  const created = await client.createJob(request, {
    idempotencyKey: `recruiting-board-build:${sessionId}`,
    onLog: async (line) => {
      await appendJobLog(sessionId, sanitizeRecruitingJobLogLine(line));
    },
  });

  if (!created.ok) {
    await failBuild(
      sessionId,
      created.error.public_error,
      created.error.internal_error_code,
    );
    return;
  }

  const now = new Date();
  const latest = await loadSession(sessionId);
  if (!latest) return;

  // Prefer the first durable job id if two creates raced.
  if (latest.externalJobId?.trim()) {
    return;
  }

  latest.externalJobId = created.externalJobId;
  latest.engineMode = "external";
  latest.engineStatus =
    created.status === "running" ? "running" : "queued";
  latest.status = "running";
  latest.stage =
    latest.engineStatus === "running" ? "building_map" : "queued";
  latest.lastPolledAt = null;
  latest.nextPollAfter = scheduleNextPoll(now, EXTERNAL_ENGINE_POLL_INTERVAL_MS);
  latest.enginePublicError = null;
  latest.engineInternalErrorCode = null;
  latest.error = undefined;
  await saveSession(latest);
}

async function runLocalOrDevSeedBuild(sessionId: string): Promise<void> {
  const log = async (line: string) => {
    await appendJobLog(sessionId, sanitizeRecruitingJobLogLine(line));
  };

  const mode = resolveRecruitingEngineMode();

  const session = await loadSession(sessionId);
  if (!session) {
    throw new Error("Session not found.");
  }

  const modeError = assertRecruitingEngineReady(mode);
  if (modeError) {
    await failBuild(
      sessionId,
      modeError.public_error,
      modeError.internal_error_code,
    );
    return;
  }

  const request = intakeToEngineBuildRequest(session.intake);
  const adapter = await getRecruitingEngineAdapter(mode);

  if (mode === "local") {
    await updateSessionStage(sessionId, "writing_csv", "running");
    await updateSessionStage(sessionId, "backup_lake", "running");
    await updateSessionStage(sessionId, "building_map", "running");
  } else {
    await updateSessionStage(sessionId, "building_package", "running");
  }

  const building = await loadSession(sessionId);
  if (building) {
    building.engineMode = mode;
    building.engineStatus = "running";
    await saveSession(building);
  }

  const outcome = await adapter.buildPackage(request, {
    sessionId,
    onLog: log,
  });

  if (!outcome.ok) {
    await failBuild(
      sessionId,
      outcome.error.public_error,
      outcome.error.internal_error_code,
    );
    return;
  }

  await updateSessionStage(sessionId, "parsing_outputs", "running");

  const enforced =
    mode === "dev_seed"
      ? { ok: true as const, package: outcome.package }
      : await enforceVerifiedRecommendationPackage(outcome.package);
  if (!enforced.ok) {
    await failBuild(sessionId, enforced.publicError, enforced.code);
    return;
  }

  // Zero verified targets is a successful empty board — not a failure.
  await markSessionCompleted(sessionId, enforced.package);
  await log(
    enforced.package.best25Targets.length === 0
      ? "Done. No verified football programs matched this profile yet."
      : `Done. ${enforced.package.best25Targets.length} verified targets ready for review.`,
  );
}

async function runLimitedClaimBoardBuild(sessionId: string): Promise<void> {
  const session = await loadSession(sessionId);
  if (!session) {
    throw new Error("Session not found.");
  }

  await updateSessionStage(sessionId, "building_map", "running");
  let catalog = undefined as
    | import("@/lib/athlete-houze/football-opportunity-graph").FootballOpportunityPreview[]
    | undefined;
  try {
    const { getCollegeUniverseStore } = await import("@/lib/college-universe/get-store");
    const { resolveCollegeCandidateCatalog } = await import(
      "@/lib/college-universe/matcher-adapter"
    );
    const resolved = await resolveCollegeCandidateCatalog(getCollegeUniverseStore());
    catalog = [...resolved.catalog];
  } catch {
    catalog = undefined;
  }
  const outcome = buildLimitedClaimBoardPackage(session.intake, new Date(), catalog);
  if (!outcome.ok) {
    await failBuild(
      sessionId,
      outcome.error.public_error,
      outcome.error.internal_error_code,
    );
    return;
  }

  await updateSessionStage(sessionId, "parsing_outputs", "running");
  const enforced = await enforceVerifiedRecommendationPackage(outcome.package);
  if (!enforced.ok) {
    await failBuild(sessionId, enforced.publicError, enforced.code);
    return;
  }
  await markSessionCompleted(sessionId, enforced.package);
  await appendJobLog(
    sessionId,
    sanitizeRecruitingJobLogLine(
      outcome.empty || enforced.package.best25Targets.length === 0
        ? "Done. No verified public-registry targets for this limited board yet."
        : `Done. ${enforced.package.best25Targets.length} verified public-registry targets ready for review.`,
    ),
  );
}

export async function runRecruitingBoardBuild(sessionId: string): Promise<void> {
  try {
    const existing = await loadSession(sessionId);
    if (existing && isClaimLimitedBoardSession(existing)) {
      await runLimitedClaimBoardBuild(sessionId);
      return;
    }

    const mode = resolveRecruitingEngineMode();
    if (mode === "external") {
      await startExternalRecruitingBoardBuild(sessionId);
      return;
    }
    await runLocalOrDevSeedBuild(sessionId);
  } catch (error) {
    const message =
      error instanceof Error
        ? "We could not start your recruiting board build. Please try again."
        : "Build failed unexpectedly.";
    // Never persist raw exception messages / stacks to athlete-visible fields.
    await failBuild(sessionId, message, "RECRUITING_ENGINE_BUILD_UNEXPECTED");
  }
}

export function startRecruitingBoardBuild(sessionId: string): void {
  void runRecruitingBoardBuild(sessionId);
}
