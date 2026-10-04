import {
  HUMAN_REVIEW_TASK_TYPES,
  type AuthorizationPolicy,
  type HumanReviewTaskType,
} from "./types";

const REVIEW_SET = new Set<string>(HUMAN_REVIEW_TASK_TYPES);

export function taskRequiresHumanReview(taskType: string): taskType is HumanReviewTaskType {
  return REVIEW_SET.has(taskType);
}

export function authorizationPolicyFor(taskType: string): AuthorizationPolicy {
  return taskRequiresHumanReview(taskType)
    ? "human_review_required"
    : "internal_safe";
}

/**
 * Model text is never an authorization. A plan that asks to send, publish,
 * or commit still waits for the task-type policy.
 */
export function planTextCanCommit(taskType: string): boolean {
  return !taskRequiresHumanReview(taskType);
}

export function operatingJobsEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.OPERATING_JOBS_ENABLED === "true";
}
