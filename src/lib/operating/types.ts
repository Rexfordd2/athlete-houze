export const OPERATING_JOB_STATES = [
  "queued",
  "planning",
  "awaiting_authorization",
  "authorized",
  "running",
  "waiting_external",
  "awaiting_review",
  "completed",
  "failed",
  "retry_scheduled",
  "cancelled",
] as const;

export type OperatingJobState = (typeof OPERATING_JOB_STATES)[number];

export const TERMINAL_JOB_STATES = ["completed", "failed", "cancelled"] as const;

/** Actions that must not auto-commit. Policy is by task type, never by model text. */
export const HUMAN_REVIEW_TASK_TYPES = [
  "outbound_communication",
  "compliance_action",
  "nil_commercial",
  "external_share",
  "public_publish",
  "irreversible_account_change",
  "high_impact_recommendation",
] as const;

export type HumanReviewTaskType = (typeof HUMAN_REVIEW_TASK_TYPES)[number];

export const DELIVERY_KINDS = [
  "next_action",
  "verified_result",
  "approved_recommendation",
  "task_completion",
  "intelligence_summary",
] as const;

export type DeliveryKind = (typeof DELIVERY_KINDS)[number];

export type AuthorizationPolicy = "internal_safe" | "human_review_required";

export type OperatingPlan = {
  summary: string;
  steps: string[];
  proposedAction: string;
  nextAction: string | null;
};

export type ExternalToolResult = {
  status: "waiting" | "completed";
  sourceSystem: string;
  externalAthleteId: string;
  eventType: string;
  eventId: string;
  idempotencyKey: string;
  occurredAt: string;
  subject: string;
  payload: Record<string, unknown>;
  units?: Record<string, string>;
};

export type OperatingTool = (input: {
  jobId: string;
  athleteId: string;
  taskType: string;
  proposal: OperatingPlan;
}) => Promise<ExternalToolResult>;
