import {
  HUMAN_REVIEW_TASK_TYPES,
  INTERNAL_SAFE_TASK_TYPES,
  type AuthorizationPolicy,
  type HumanReviewTaskType,
  type InternalSafeTaskType,
} from "./types";

const REVIEW_SET = new Set<string>(HUMAN_REVIEW_TASK_TYPES);
const INTERNAL_SAFE_SET = new Set<string>(INTERNAL_SAFE_TASK_TYPES);

export function isHumanReviewTaskType(taskType: string): taskType is HumanReviewTaskType {
  return REVIEW_SET.has(taskType);
}

export function isInternalSafeTaskType(taskType: string): taskType is InternalSafeTaskType {
  return INTERNAL_SAFE_SET.has(taskType);
}

/**
 * True unless the task is on the explicit internal-safe allowlist.
 * Unknown task types fail closed.
 */
export function taskRequiresHumanReview(taskType: string): boolean {
  return !isInternalSafeTaskType(taskType);
}

/**
 * `internal_safe` is granted only to the explicit allowlist.
 * Every other string, including unknown task types, requires human review.
 * Internal-safe means no additional human review gate after a separate
 * authorization. It does not mean model output authorizes execution.
 */
export function authorizationPolicyFor(taskType: string): AuthorizationPolicy {
  return isInternalSafeTaskType(taskType) ? "internal_safe" : "human_review_required";
}

/**
 * Model-generated plan text can never itself authorize or commit an action.
 * The task type argument is accepted so callers can keep a stable signature.
 * It is intentionally ignored.
 */
export function planTextCanCommit(taskType: string): boolean {
  void taskType;
  return false;
}

/** Exact `true` only. Missing, empty, and lookalike values stay off. */
export function operatingJobsEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.OPERATING_JOBS_ENABLED === "true";
}
