import { describe, expect, it } from "vitest";
import {
  authorizationPolicyFor,
  operatingJobsEnabled,
  planTextCanCommit,
  taskRequiresHumanReview,
} from "./policy";
import {
  DELIVERY_KINDS,
  HUMAN_REVIEW_TASK_TYPES,
  INTERNAL_SAFE_TASK_TYPES,
  OPERATING_JOB_STATES,
  TERMINAL_JOB_STATES,
} from "./types";

describe("operating policy", () => {
  it("requires review for every named human-review task", () => {
    expect(new Set(HUMAN_REVIEW_TASK_TYPES).size).toBe(HUMAN_REVIEW_TASK_TYPES.length);
    for (const taskType of HUMAN_REVIEW_TASK_TYPES) {
      expect(taskRequiresHumanReview(taskType)).toBe(true);
      expect(authorizationPolicyFor(taskType)).toBe("human_review_required");
      expect(planTextCanCommit(taskType)).toBe(false);
    }
  });

  it("keeps only the explicit internal-safe allowlist out of the review gate", () => {
    expect(INTERNAL_SAFE_TASK_TYPES).toEqual(["baseline_measurement"]);
    for (const taskType of INTERNAL_SAFE_TASK_TYPES) {
      expect(taskRequiresHumanReview(taskType)).toBe(false);
      expect(authorizationPolicyFor(taskType)).toBe("internal_safe");
      expect(planTextCanCommit(taskType)).toBe(false);
    }
  });

  it("fails closed for an unknown task type", () => {
    const taskType = "totally_unknown_future_action";
    expect(taskRequiresHumanReview(taskType)).toBe(true);
    expect(authorizationPolicyFor(taskType)).toBe("human_review_required");
    expect(planTextCanCommit(taskType)).toBe(false);
  });

  it("does not treat handoff task types outside the safe allowlist as internal-safe", () => {
    for (const taskType of [
      "assessment_activity",
      "profile_update",
      "opportunity_update",
      "account_pairing",
      "lesson_flow",
      "portal_task",
    ]) {
      expect(authorizationPolicyFor(taskType)).toBe("human_review_required");
      expect(planTextCanCommit(taskType)).toBe(false);
    }
  });

  it("enables operating jobs only for the exact string true", () => {
    expect(operatingJobsEnabled({})).toBe(false);
    expect(operatingJobsEnabled({ OPERATING_JOBS_ENABLED: "false" })).toBe(false);
    expect(operatingJobsEnabled({ OPERATING_JOBS_ENABLED: "true" })).toBe(true);
    expect(operatingJobsEnabled({ OPERATING_JOBS_ENABLED: "1" })).toBe(false);
    expect(operatingJobsEnabled({ OPERATING_JOBS_ENABLED: "TRUE" })).toBe(false);
    expect(operatingJobsEnabled({ OPERATING_JOBS_ENABLED: "yes" })).toBe(false);
    expect(operatingJobsEnabled({ OPERATING_JOBS_ENABLED: "on" })).toBe(false);
    expect(operatingJobsEnabled({ OPERATING_JOBS_ENABLED: "" })).toBe(false);
  });
});

describe("operating state and delivery contracts", () => {
  it("lists each job state once and keeps terminal states inside that list", () => {
    expect(new Set(OPERATING_JOB_STATES).size).toBe(OPERATING_JOB_STATES.length);
    for (const state of TERMINAL_JOB_STATES) {
      expect(OPERATING_JOB_STATES).toContain(state);
    }
    expect(TERMINAL_JOB_STATES).not.toContain("queued");
    expect(TERMINAL_JOB_STATES).toContain("completed");
    expect(TERMINAL_JOB_STATES).toContain("failed");
    expect(TERMINAL_JOB_STATES).toContain("cancelled");
  });

  it("permits only the approved athlete delivery kinds", () => {
    expect(new Set(DELIVERY_KINDS).size).toBe(DELIVERY_KINDS.length);
    expect([...DELIVERY_KINDS]).toEqual([
      "next_action",
      "verified_result",
      "approved_recommendation",
      "task_completion",
      "intelligence_summary",
    ]);
  });
});
