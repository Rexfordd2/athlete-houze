import { SOURCE_ENVIRONMENTS } from "@/lib/intelligence-spine/contract";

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

export type TerminalJobState = (typeof TERMINAL_JOB_STATES)[number];

/**
 * Named task types that must pass a human review gate after authorization.
 * This is an allowlist, not "everything except the safe set."
 */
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

/**
 * The only operating task type currently proven non-sensitive.
 * GameSpeed baseline measurement is a first measurement for later comparison.
 * It is not a send, publish, share, or account change.
 */
export const INTERNAL_SAFE_TASK_TYPES = ["baseline_measurement"] as const;

export type InternalSafeTaskType = (typeof INTERNAL_SAFE_TASK_TYPES)[number];

export const DELIVERY_KINDS = [
  "next_action",
  "verified_result",
  "approved_recommendation",
  "task_completion",
  "intelligence_summary",
] as const;

export type DeliveryKind = (typeof DELIVERY_KINDS)[number];

export type AuthorizationPolicy = "internal_safe" | "human_review_required";

/** A model proposal. It is not an authorization record. */
export type OperatingPlan = {
  summary: string;
  steps: string[];
  proposedAction: string;
  nextAction: string | null;
};

/**
 * Result shape a later evidence receipt can be built from.
 * `payload` is structured measurement or event data. It must not carry
 * credentials, tokens, or secrets.
 */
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

/**
 * Input a leased dispatch passes to an adapter.
 * Database credentials, operating consent rows, reviewer internals,
 * raw inputRef, API keys, and authorization headers are intentionally
 * absent. Adapter credentials stay in the adapter's server-side closure.
 *
 * Every real future OperatingTool adapter MUST honor
 * executionIdempotencyKey as its external request idempotency key.
 * If the external system cannot provide idempotent dispatch semantics,
 * that adapter is not safe for autonomous execution and must fail closed
 * until a safe adapter strategy exists.
 */
export type OperatingToolInput = {
  jobId: string;
  athleteId: string;
  taskType: string;
  proposal: OperatingPlan;
  correlationId: string;
  attempt: number;
  executionIdempotencyKey: string;
};

export type OperatingTool = (input: OperatingToolInput) => Promise<ExternalToolResult>;

/**
 * Trusted adapter configuration. This is not part of the tool payload.
 * Values are the Intelligence Spine environment allowlist.
 */
export type OperatingSourceEnvironment = (typeof SOURCE_ENVIRONMENTS)[number];

/**
 * Injected adapter. The declared sourceSystem is authoritative.
 * A returned result must name the same sourceSystem.
 * sourceEnvironment is trusted adapter configuration, not payload authority.
 * Credentials stay in the adapter closure and are not adapter metadata.
 */
export type OperatingToolAdapter = {
  sourceSystem: string;
  sourceEnvironment: OperatingSourceEnvironment;
  invoke: OperatingTool;
};
