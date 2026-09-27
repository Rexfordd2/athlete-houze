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
  type EcosystemHandoff,
  type HandoffCompletionEvidence,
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
