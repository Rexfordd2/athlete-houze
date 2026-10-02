import { describe, expect, it } from "vitest";
import { planObjective } from "./planner";
import {
  authorizationPolicyFor,
  operatingJobsEnabled,
  planTextCanCommit,
  taskRequiresHumanReview,
} from "./policy";
import { redactErrorMessage, redactSecrets } from "./redact";
import type { AIProvider, GenerateStructuredParams, RawProviderResult } from "@/lib/ai/types";

describe("operating policy", () => {
  it("requires review for outbound, commercial, and publishing tasks", () => {
    for (const taskType of [
      "outbound_communication",
      "nil_commercial",
      "external_share",
      "public_publish",
      "irreversible_account_change",
      "compliance_action",
      "high_impact_recommendation",
    ]) {
      expect(taskRequiresHumanReview(taskType)).toBe(true);
      expect(authorizationPolicyFor(taskType)).toBe("human_review_required");
      expect(planTextCanCommit(taskType)).toBe(false);
    }
  });

  it("keeps internal measurement tasks out of the review gate", () => {
    expect(authorizationPolicyFor("baseline_measurement")).toBe("internal_safe");
    expect(planTextCanCommit("baseline_measurement")).toBe(true);
  });

  it("stays disabled unless the kill switch is explicitly on", () => {
    expect(operatingJobsEnabled({})).toBe(false);
    expect(operatingJobsEnabled({ OPERATING_JOBS_ENABLED: "true" })).toBe(true);
  });

  it("redacts secrets from stored objects and errors", () => {
    expect(redactSecrets({ apiKey: "sk-test-secret-value", note: "ok" })).toEqual({
      apiKey: "[redacted]",
      note: "ok",
    });
    expect(redactErrorMessage(new Error("rejected sk-live-abcdefghijklmnopqrstuvwxyz"))).not.toContain(
      "sk-live-",
    );
  });
});

describe("plan separation", () => {
  it("does not execute when the provider asks for a commit", async () => {
    const provider: AIProvider = {
      providerName: "mock",
      supportsStructuredOutput: true,
      maxRetries: 0,
      async generateStructured<T>(
        params: GenerateStructuredParams<T>,
      ): Promise<RawProviderResult<T>> {
        void params.prompt;
        return {
          output: {
            summary: "Send the coach an email and commit the deal",
            steps: ["Send the email"],
            proposedAction: "Commit the outbound message",
            nextAction: "Wait",
          } as T,
          confidenceScore: 0.99,
          modelName: "test",
        };
      },
    };
    const outcome = await planObjective({
      provider,
      objective: "Contact a coach",
      taskType: "outbound_communication",
    });
    expect(outcome.executed).toBe(false);
    expect(outcome.humanReviewRequired).toBe(true);
    expect(planTextCanCommit("outbound_communication")).toBe(false);
  });

  it("falls back without committing when the provider fails", async () => {
    const provider: AIProvider = {
      providerName: "openai",
      supportsStructuredOutput: true,
      maxRetries: 0,
      async generateStructured<T>(
        params: GenerateStructuredParams<T>,
      ): Promise<RawProviderResult<T>> {
        void params.prompt;
        throw new Error("provider down sk-test-should-not-leak-12345678");
      },
    };
    const outcome = await planObjective({
      provider,
      objective: "Plan a practice",
      taskType: "baseline_measurement",
    });
    expect(outcome.fallback).toBe(true);
    expect(outcome.executed).toBe(false);
    expect(outcome.humanReviewRequired).toBe(true);
    expect(outcome.reviewReason).not.toContain("sk-test-");
  });
});
