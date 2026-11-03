/**
 * External Task Handoff Contract.
 *
 * See `types.ts` for the five questions every outbound card must answer before
 * an athlete leaves Athlete Houze.
 */

export {
  HANDOFF_CONNECTION_LABELS,
  HANDOFF_PROVIDER_LABELS,
  HANDOFF_PROVIDERS,
  HANDOFF_TASK_TYPES,
  isLaunchable,
  missingHandoffAnswers,
  selfReportCompletesHouzeWork,
  type DevelopmentHistoryEntry,
  type EcosystemHandoff,
  type HandoffActor,
  type HandoffCompletionEvidence,
  type HandoffEvidence,
  type HandoffEvidenceFreshness,
  type HandoffConnectionStatus,
  type HandoffProvider,
  type HandoffReturnBehavior,
  type HandoffTaskType,
  type RegisteredHandoffProvider,
} from "./types";

export {
  buildEcosystemHandoffs,
  primaryEligibleHandoff,
  type ConcreteActivity,
  type EcosystemHandoffContext,
  type EcosystemHandoffPlan,
  type HandoffSuppression,
  type HandoffSuppressionReason,
  type NilRosterPairing,
} from "./build-handoffs";

export {
  constraintsFromSavedRows,
  constraintsVisibleToRole,
  developmentFactsFromReports,
  FIRST_STEP_MOVEMENT_ID,
  GAMESPEED_NOT_GAME_PERFORMANCE,
  safeGoalLabel,
  selectDevelopmentTask,
  timingNoteForScheduleBarrier,
  type DevelopmentConstraints,
  type DevelopmentReportFact,
  type DevelopmentTaskDecision,
  type ProjectedDevelopmentSource,
} from "./development-task";

export {
  HANDOFF_LAUNCH_URL_ENV_VARS,
  parseHandoffLaunchUrl,
  resolveHandoffLaunchUrls,
  type LaunchUrlRejection,
  type ParsedLaunchUrl,
  type ResolvedLaunchUrls,
} from "./launch-url";

export {
  clearEcosystemHandoffEvents,
  ECOSYSTEM_HANDOFF_ANALYTICS_EVENT,
  listEcosystemHandoffEvents,
  trackEcosystemHandoffEvent,
  type EcosystemHandoffAnalyticsPayload,
  type EcosystemHandoffEventName,
} from "./analytics";
