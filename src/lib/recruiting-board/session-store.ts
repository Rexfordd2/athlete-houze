import "server-only";

export type {
  CreateSessionOptions,
  ListRecentSessionsOptions,
  RecruitingBoardSessionStoreMode,
  RecruitingBoardSourceType,
  RecruitingBoardStorageBackend,
  RecruitingSessionStore,
} from "./session-store.types";

export {
  RecruitingBoardStorageConfigError,
  resolveRecruitingBoardSessionStoreMode,
  resolveRecruitingBoardStorage,
} from "./session-store-mode";

export {
  getRecruitingSessionStore,
  resetRecruitingSessionStoreForTests,
} from "./get-session-store";

export { ensureSessionDir, filesystemRecruitingSessionStore } from "./session-store-fs";

import { getRecruitingSessionStore } from "./get-session-store";

const store = {
  createSession: (...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["createSession"]>) =>
    getRecruitingSessionStore().createSession(...args),
  loadSession: (...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["loadSession"]>) =>
    getRecruitingSessionStore().loadSession(...args),
  getSession: (...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["getSession"]>) =>
    getRecruitingSessionStore().getSession(...args),
  saveSession: (...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["saveSession"]>) =>
    getRecruitingSessionStore().saveSession(...args),
  appendJobLog: (...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["appendJobLog"]>) =>
    getRecruitingSessionStore().appendJobLog(...args),
  updateSessionStage: (
    ...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["updateSessionStage"]>
  ) => getRecruitingSessionStore().updateSessionStage(...args),
  updateSessionStatus: (
    ...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["updateSessionStatus"]>
  ) => getRecruitingSessionStore().updateSessionStatus(...args),
  markSessionFailed: (
    ...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["markSessionFailed"]>
  ) => getRecruitingSessionStore().markSessionFailed(...args),
  markSessionCompleted: (
    ...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["markSessionCompleted"]>
  ) => getRecruitingSessionStore().markSessionCompleted(...args),
  saveParsedPackage: (
    ...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["saveParsedPackage"]>
  ) => getRecruitingSessionStore().saveParsedPackage(...args),
  addUrlVerification: (
    ...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["addUrlVerification"]>
  ) => getRecruitingSessionStore().addUrlVerification(...args),
  updateTargetVerification: (
    ...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["updateTargetVerification"]>
  ) => getRecruitingSessionStore().updateTargetVerification(...args),
  updateTargetWorkflowStatus: (
    ...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["updateTargetWorkflowStatus"]>
  ) => getRecruitingSessionStore().updateTargetWorkflowStatus(...args),
  updateTargetStatus: (
    ...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["updateTargetStatus"]>
  ) => getRecruitingSessionStore().updateTargetStatus(...args),
  updateWeeklyTrackerDay: (
    ...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["updateWeeklyTrackerDay"]>
  ) => getRecruitingSessionStore().updateWeeklyTrackerDay(...args),
  updateWeeklyTask: (
    ...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["updateWeeklyTask"]>
  ) => getRecruitingSessionStore().updateWeeklyTask(...args),
  addCoachSessionNote: (
    ...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["addCoachSessionNote"]>
  ) => getRecruitingSessionStore().addCoachSessionNote(...args),
  addCoachNote: (...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["addCoachNote"]>) =>
    getRecruitingSessionStore().addCoachNote(...args),
  applyCoachTargetAction: (
    ...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["applyCoachTargetAction"]>
  ) => getRecruitingSessionStore().applyCoachTargetAction(...args),
  listRecentSessions: (
    ...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["listRecentSessions"]>
  ) => getRecruitingSessionStore().listRecentSessions(...args),
  getResumeSummary: (
    ...args: Parameters<ReturnType<typeof getRecruitingSessionStore>["getResumeSummary"]>
  ) => getRecruitingSessionStore().getResumeSummary(...args),
};

export const createSession = store.createSession;
export const loadSession = store.loadSession;
export const getSession = store.getSession;
export const saveSession = store.saveSession;
export const appendJobLog = store.appendJobLog;
export const updateSessionStage = store.updateSessionStage;
export const updateSessionStatus = store.updateSessionStatus;
export const markSessionFailed = store.markSessionFailed;
export const markSessionCompleted = store.markSessionCompleted;
export const saveParsedPackage = store.saveParsedPackage;
export const addUrlVerification = store.addUrlVerification;
export const updateTargetVerification = store.updateTargetVerification;
export const updateTargetWorkflowStatus = store.updateTargetWorkflowStatus;
export const updateTargetStatus = store.updateTargetStatus;
export const updateWeeklyTrackerDay = store.updateWeeklyTrackerDay;
export const updateWeeklyTask = store.updateWeeklyTask;
export const addCoachSessionNote = store.addCoachSessionNote;
export const addCoachNote = store.addCoachNote;
export const applyCoachTargetAction = store.applyCoachTargetAction;
export const listRecentSessions = store.listRecentSessions;
export const getResumeSummary = store.getResumeSummary;
