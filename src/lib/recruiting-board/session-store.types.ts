import type {
  CoachSessionNote,
  CoachTargetAction,
  ParsedWeeklyPackage,
  RecruitingBoardSession,
  RecruitingIntakeInput,
  RecruitingJobStage,
  RecruitingJobStatus,
  SessionResumeSummary,
  TargetWorkflowStatus,
  UrlVerification,
  WeeklyTrackerDayId,
  WeeklyTrackerDayState,
} from "./types";
import type { RecruitingBoardSessionStoreMode } from "./session-store-mode";

export type RecruitingBoardSourceType = "dev_seed" | "local_engine" | "external_engine";

export type { RecruitingBoardSessionStoreMode };
export type RecruitingBoardStorageBackend = RecruitingBoardSessionStoreMode;

export interface CreateSessionOptions {
  sourceType?: RecruitingBoardSourceType;
  authenticatedOwnerUserId?: string | null;
}

/**
 * Resolve durable source_type for DB upserts.
 * Prefer an explicit value or the session's remembered sourceType; otherwise
 * derive from engineMode / externalJobId / isDevDemo so external builds are
 * never rewritten to local_engine on later saveSession calls.
 */
export function deriveRecruitingBoardSourceType(
  session: {
    sourceType?: RecruitingBoardSourceType;
    isDevDemo?: boolean;
    engineMode?: string | null;
    externalJobId?: string | null;
  },
  explicit?: RecruitingBoardSourceType,
): RecruitingBoardSourceType {
  if (explicit) return explicit;
  if (session.sourceType) return session.sourceType;
  if (session.isDevDemo || session.engineMode === "dev_seed") return "dev_seed";
  if (
    session.engineMode === "external" ||
    Boolean(session.externalJobId?.trim())
  ) {
    return "external_engine";
  }
  return "local_engine";
}

export function engineModeForSourceType(
  sourceType: RecruitingBoardSourceType,
): "local" | "external" | "dev_seed" {
  switch (sourceType) {
    case "external_engine":
      return "external";
    case "dev_seed":
      return "dev_seed";
    case "local_engine":
      return "local";
  }
}

export interface ListRecentSessionsOptions {
  athleteId?: string;
  authenticatedOwnerUserId?: string;
  limit?: number;
}

/**
 * Durable session storage adapter.
 *
 * Semantic aliases (same operations):
 * - getSession → loadSession
 * - updateSessionStatus → updateSessionStage
 * - saveParsedPackage → markSessionCompleted
 * - updateTargetVerification → addUrlVerification
 * - updateTargetStatus → updateTargetWorkflowStatus
 * - updateWeeklyTask → updateWeeklyTrackerDay
 * - addCoachNote → addCoachSessionNote
 *
 * updateDraftState is not supported yet (no athlete draft-edit API).
 */
export interface RecruitingSessionStore {
  createSession(
    intake: RecruitingIntakeInput,
    options?: CreateSessionOptions,
  ): Promise<RecruitingBoardSession>;
  loadSession(sessionId: string): Promise<RecruitingBoardSession | null>;
  /** Alias for loadSession. */
  getSession(sessionId: string): Promise<RecruitingBoardSession | null>;
  saveSession(session: RecruitingBoardSession): Promise<void>;
  appendJobLog(sessionId: string, line: string): Promise<RecruitingBoardSession | null>;
  updateSessionStage(
    sessionId: string,
    stage: RecruitingJobStage,
    status?: RecruitingJobStatus,
  ): Promise<RecruitingBoardSession | null>;
  /** Alias for updateSessionStage. */
  updateSessionStatus(
    sessionId: string,
    stage: RecruitingJobStage,
    status?: RecruitingJobStatus,
  ): Promise<RecruitingBoardSession | null>;
  markSessionFailed(sessionId: string, error: string): Promise<RecruitingBoardSession | null>;
  markSessionCompleted(
    sessionId: string,
    pkg: NonNullable<RecruitingBoardSession["package"]>,
  ): Promise<RecruitingBoardSession | null>;
  /** Alias for markSessionCompleted. */
  saveParsedPackage(
    sessionId: string,
    pkg: NonNullable<RecruitingBoardSession["package"]>,
  ): Promise<RecruitingBoardSession | null>;
  addUrlVerification(
    sessionId: string,
    verification: UrlVerification,
  ): Promise<RecruitingBoardSession | null>;
  /** Alias for addUrlVerification. */
  updateTargetVerification(
    sessionId: string,
    verification: UrlVerification,
  ): Promise<RecruitingBoardSession | null>;
  updateTargetWorkflowStatus(
    sessionId: string,
    targetId: string,
    status: TargetWorkflowStatus,
  ): Promise<RecruitingBoardSession | null>;
  /** Alias for updateTargetWorkflowStatus. */
  updateTargetStatus(
    sessionId: string,
    targetId: string,
    status: TargetWorkflowStatus,
  ): Promise<RecruitingBoardSession | null>;
  updateWeeklyTrackerDay(
    sessionId: string,
    dayId: WeeklyTrackerDayId,
    patch: Partial<WeeklyTrackerDayState>,
  ): Promise<RecruitingBoardSession | null>;
  /** Alias for updateWeeklyTrackerDay. */
  updateWeeklyTask(
    sessionId: string,
    dayId: WeeklyTrackerDayId,
    patch: Partial<WeeklyTrackerDayState>,
  ): Promise<RecruitingBoardSession | null>;
  addCoachSessionNote(
    sessionId: string,
    note: CoachSessionNote,
  ): Promise<RecruitingBoardSession | null>;
  /** Alias for addCoachSessionNote. */
  addCoachNote(
    sessionId: string,
    note: CoachSessionNote,
  ): Promise<RecruitingBoardSession | null>;
  applyCoachTargetAction(
    sessionId: string,
    targetId: string,
    action: CoachTargetAction,
  ): Promise<RecruitingBoardSession | null>;
  listRecentSessions(
    options?: ListRecentSessionsOptions,
  ): Promise<RecruitingBoardSession[]>;
  getResumeSummary(sessionId: string): Promise<SessionResumeSummary | null>;
}

export interface PackageSummaryJson {
  stage: RecruitingJobStage;
  jobLog: string[];
  parsedAt?: string;
  pathwaySummary?: ParsedWeeklyPackage["pathwaySummary"];
  targetExpansionReportMd?: string;
  readmeWeeklyUseMd?: string;
  authenticatedOwnerUserId?: string | null;
}

export interface OutputCountsJson {
  best25: number;
  additional75: number;
  drafts: number;
  missingProof: number;
}

/**
 * Attach semantic aliases that mirror the primary store methods.
 * Keeps JSON and DB adapters in sync without duplicating write logic.
 */
export function withSessionStoreAliases<T extends RecruitingSessionStoreCore>(
  store: T,
): RecruitingSessionStore {
  return {
    ...store,
    getSession: (sessionId) => store.loadSession(sessionId),
    updateSessionStatus: (sessionId, stage, status) =>
      store.updateSessionStage(sessionId, stage, status),
    saveParsedPackage: (sessionId, pkg) => store.markSessionCompleted(sessionId, pkg),
    updateTargetVerification: (sessionId, verification) =>
      store.addUrlVerification(sessionId, verification),
    updateTargetStatus: (sessionId, targetId, status) =>
      store.updateTargetWorkflowStatus(sessionId, targetId, status),
    updateWeeklyTask: (sessionId, dayId, patch) =>
      store.updateWeeklyTrackerDay(sessionId, dayId, patch),
    addCoachNote: (sessionId, note) => store.addCoachSessionNote(sessionId, note),
  };
}

/** Core methods every backend must implement before aliases are attached. */
export type RecruitingSessionStoreCore = Omit<
  RecruitingSessionStore,
  | "getSession"
  | "updateSessionStatus"
  | "saveParsedPackage"
  | "updateTargetVerification"
  | "updateTargetStatus"
  | "updateWeeklyTask"
  | "addCoachNote"
>;

export interface PackageSummaryJson {
  stage: RecruitingJobStage;
  jobLog: string[];
  parsedAt?: string;
  pathwaySummary?: ParsedWeeklyPackage["pathwaySummary"];
  targetExpansionReportMd?: string;
  readmeWeeklyUseMd?: string;
  authenticatedOwnerUserId?: string | null;
}

export interface OutputCountsJson {
  best25: number;
  additional75: number;
  drafts: number;
  missingProof: number;
}
