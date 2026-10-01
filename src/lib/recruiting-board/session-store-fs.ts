import "server-only";

import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { RecruitingBoardSession } from "./types";
import { mapCoachTargetAction } from "./coach-review";
import {
  buildSessionResumeSummary,
  isSessionResumable,
} from "./session-resume";
import {
  autoAdvanceStatusAfterSourceVerification,
  buildInitialTargetStatuses,
  normalizeTargetStatuses,
  patchTargetStatus,
  validateTargetStatusChange,
} from "./target-status";
import { createDefaultWeeklyTracker, patchWeeklyTracker } from "./weekly-tracker";
import type {
  ListRecentSessionsOptions,
  RecruitingSessionStore,
  RecruitingSessionStoreCore,
} from "./session-store.types";
import {
  engineModeForSourceType,
  withSessionStoreAliases,
} from "./session-store.types";
import {
  resolveRecruitingBoardSessionDir,
  withFsLockRetry,
} from "./session-store-fs-path";

const sessionWriteChains = new Map<string, Promise<unknown>>();

function sessionDir(): string {
  return resolveRecruitingBoardSessionDir();
}

function sessionPath(sessionId: string): string {
  return path.join(sessionDir(), `${sessionId}.json`);
}

async function writeSessionFile(sessionId: string, session: RecruitingBoardSession): Promise<void> {
  const filePath = sessionPath(sessionId);
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tempPath, JSON.stringify(session, null, 2), "utf8");
  try {
    await withFsLockRetry(() => rename(tempPath, filePath));
  } catch (error) {
    await rm(tempPath, { force: true }).catch(() => undefined);
    throw error;
  }
}

async function withSessionWriteLock<T>(
  sessionId: string,
  operation: () => Promise<T>,
): Promise<T> {
  const previous = sessionWriteChains.get(sessionId) ?? Promise.resolve();
  const run = previous.then(operation, operation);
  sessionWriteChains.set(sessionId, run.then(
    () => undefined,
    () => undefined,
  ));
  return run;
}

export async function ensureSessionDir(): Promise<void> {
  await withFsLockRetry(() => mkdir(sessionDir(), { recursive: true }));
}

async function loadSessionFs(sessionId: string): Promise<RecruitingBoardSession | null> {
  try {
    const raw = await readFile(sessionPath(sessionId), "utf8");
    return JSON.parse(raw) as RecruitingBoardSession;
  } catch {
    return null;
  }
}

async function saveSessionFs(session: RecruitingBoardSession): Promise<void> {
  await ensureSessionDir();
  session.updatedAt = new Date().toISOString();
  await writeSessionFile(session.id, session);
}

async function listRecentSessionsFs(
  options: ListRecentSessionsOptions = {},
): Promise<RecruitingBoardSession[]> {
  const limit = Math.max(1, Math.min(options.limit ?? 20, 100));
  try {
    await ensureSessionDir();
    const files = await readdir(sessionDir());
    const sessions: RecruitingBoardSession[] = [];

    for (const file of files) {
      if (!file.endsWith(".json")) continue;
      const session = await loadSessionFs(file.replace(/\.json$/, ""));
      if (!session) continue;
      if (options.athleteId && session.intake.athleteId !== options.athleteId) {
        continue;
      }
      if (
        options.authenticatedOwnerUserId &&
        session.authenticatedOwnerUserId !== options.authenticatedOwnerUserId
      ) {
        continue;
      }
      if (!isSessionResumable(session)) continue;
      sessions.push(session);
    }

    return sessions
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
      .slice(0, limit);
  } catch {
    return [];
  }
}

const filesystemCore: RecruitingSessionStoreCore = {
  async createSession(intake, options) {
    await ensureSessionDir();
    const now = new Date().toISOString();
    const sourceType = options?.sourceType ?? "local_engine";
    const session: RecruitingBoardSession = {
      id: randomUUID(),
      status: "pending",
      stage: "queued",
      createdAt: now,
      updatedAt: now,
      intake,
      jobLog: [],
      package: null,
      verifications: [],
      weeklyTracker: createDefaultWeeklyTracker(),
      sourceType,
      isDevDemo: sourceType === "dev_seed" ? true : undefined,
        engineMode: engineModeForSourceType(sourceType),
      externalJobId: null,
      engineStatus: null,
      authenticatedOwnerUserId: options?.authenticatedOwnerUserId ?? null,
    };
    await writeSessionFile(session.id, session);
    return session;
  },

  loadSession: loadSessionFs,

  saveSession: saveSessionFs,

  async appendJobLog(sessionId: string, line: string) {
    return withSessionWriteLock(sessionId, async () => {
      const session = await loadSessionFs(sessionId);
      if (!session) return null;
      session.jobLog.push(`[${new Date().toISOString()}] ${line}`);
      await saveSessionFs(session);
      return session;
    });
  },

  async updateSessionStage(sessionId, stage, status = "running") {
    return withSessionWriteLock(sessionId, async () => {
      const session = await loadSessionFs(sessionId);
      if (!session) return null;
      session.stage = stage;
      session.status = status;
      await saveSessionFs(session);
      return session;
    });
  },

  async markSessionFailed(sessionId, error) {
    return withSessionWriteLock(sessionId, async () => {
      const session = await loadSessionFs(sessionId);
      if (!session) return null;
      session.status = "failed";
      session.error = error;
      session.enginePublicError = error;
      session.engineStatus = "failed";
      await saveSessionFs(session);
      return session;
    });
  },

  async markSessionCompleted(sessionId, pkg) {
    return withSessionWriteLock(sessionId, async () => {
      const session = await loadSessionFs(sessionId);
      if (!session) return null;
      const hasTargets = pkg.best25Targets.length > 0;
      session.status = hasTargets ? "completed" : "completed_empty";
      session.stage = "done";
      session.package = pkg;
      session.error = undefined;
      session.enginePublicError = null;
      session.engineInternalErrorCode = null;
      session.engineStatus = "completed";
      session.nextPollAfter = null;
      session.targetStatuses = buildInitialTargetStatuses(pkg.best25Targets);
      await saveSessionFs(session);
      return session;
    });
  },

  async addUrlVerification(sessionId, verification) {
    const session = await loadSessionFs(sessionId);
    if (!session) return null;
    session.verifications = session.verifications.filter(
      (v) => v.targetId !== verification.targetId,
    );
    session.verifications.push(verification);
    const target = session.package?.best25Targets.find((item) => item.id === verification.targetId);
    if (target) {
      const statuses = normalizeTargetStatuses(
        session.package?.best25Targets ?? [],
        session.targetStatuses,
        session.verifications,
      );
      const current = statuses[verification.targetId]?.status ?? "new";
      session.targetStatuses = patchTargetStatus(
        statuses,
        verification.targetId,
        autoAdvanceStatusAfterSourceVerification(current),
      );
    }
    await saveSessionFs(session);
    return session;
  },

  async updateTargetWorkflowStatus(sessionId, targetId, status) {
    const session = await loadSessionFs(sessionId);
    if (!session) return null;

    const target = session.package?.best25Targets.find((item) => item.id === targetId);
    if (!target) return null;

    const sourceVerified = session.verifications.some(
      (verification) => verification.targetId === targetId,
    );
    const validation = validateTargetStatusChange(status, sourceVerified);
    if (!validation.ok) {
      throw new Error(validation.reason ?? "Invalid target status.");
    }

    const statuses = normalizeTargetStatuses(
      session.package?.best25Targets ?? [],
      session.targetStatuses,
      session.verifications,
    );
    session.targetStatuses = patchTargetStatus(statuses, targetId, status);
    await saveSessionFs(session);
    return session;
  },

  async updateWeeklyTrackerDay(sessionId, dayId, patch) {
    const session = await loadSessionFs(sessionId);
    if (!session) return null;

    session.weeklyTracker = patchWeeklyTracker(session.weeklyTracker, dayId, patch);
    await saveSessionFs(session);
    return session;
  },

  async addCoachSessionNote(sessionId, note) {
    const session = await loadSessionFs(sessionId);
    if (!session) return null;

    session.coachNotes = [...(session.coachNotes ?? []), note];
    await saveSessionFs(session);
    return session;
  },

  async applyCoachTargetAction(sessionId, targetId, action) {
    const session = await loadSessionFs(sessionId);
    if (!session) return null;

    const target = session.package?.best25Targets.find((item) => item.id === targetId);
    if (!target) return null;

    const statuses = normalizeTargetStatuses(
      session.package?.best25Targets ?? [],
      session.targetStatuses,
      session.verifications,
    );
    session.targetStatuses = patchTargetStatus(
      statuses,
      targetId,
      mapCoachTargetAction(action),
    );
    await saveSessionFs(session);
    return session;
  },

  listRecentSessions: listRecentSessionsFs,

  async getResumeSummary(sessionId) {
    const session = await loadSessionFs(sessionId);
    if (!session || !isSessionResumable(session)) return null;
    return buildSessionResumeSummary(session);
  },
};

export const filesystemRecruitingSessionStore: RecruitingSessionStore =
  withSessionStoreAliases(filesystemCore);

/** @deprecated Prefer filesystemRecruitingSessionStore; json is the public mode name. */
export const jsonRecruitingSessionStore = filesystemRecruitingSessionStore;
