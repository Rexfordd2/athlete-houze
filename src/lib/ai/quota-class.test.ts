import { describe, expect, it } from "vitest";
import {
  AI_APPLICATION_LIMIT_PUBLIC,
  AI_PREVIEW_ALLOCATION_PUBLIC,
  AI_PROVIDER_UNAVAILABLE_PUBLIC,
  AI_QUOTA_CONSUMING_OUTCOMES,
  AI_QUOTA_NON_CONSUMING_OUTCOMES,
  classifyWorkersAiFailure,
  httpStatusForQuotaClass,
  isNonRetryableWorkersAiError,
  publicCopyForQuotaClass,
  safetyOutcomeForQuotaClass,
} from "./quota-class";
import { WorkersAiProviderError } from "./workers-ai-provider";
import {
  resolveWorkersAiModelForOperation,
  resolveWorkersAiModelTier,
} from "./model-routing";

describe("quota-class", () => {
  it("classifies Cloudflare free-allocation exhaustion", () => {
    const err = new Error(
      "AiError: you have used up your daily free allocation of 10,000 neurons, please upgrade",
    );
    expect(classifyWorkersAiFailure(err)).toBe(
      "cloudflare_workers_ai_allocation_exhausted",
    );
    expect(publicCopyForQuotaClass(classifyWorkersAiFailure(err))).toBe(
      AI_PREVIEW_ALLOCATION_PUBLIC,
    );
  });

  it("classifies WorkersAiProviderError quota_exhausted", () => {
    const err = new WorkersAiProviderError(
      "quota_exhausted",
      "Workers AI free allocation exhausted",
    );
    expect(classifyWorkersAiFailure(err)).toBe(
      "cloudflare_workers_ai_allocation_exhausted",
    );
    expect(isNonRetryableWorkersAiError(err)).toBe(true);
  });

  it("keeps application and preview copy distinct", () => {
    expect(publicCopyForQuotaClass("athlete_daily_limit")).toBe(
      AI_APPLICATION_LIMIT_PUBLIC,
    );
    expect(publicCopyForQuotaClass("athlete_hourly_limit")).toBe(
      AI_APPLICATION_LIMIT_PUBLIC,
    );
    expect(
      publicCopyForQuotaClass("cloudflare_workers_ai_allocation_exhausted"),
    ).toBe(AI_PREVIEW_ALLOCATION_PUBLIC);
    expect(publicCopyForQuotaClass("provider_unavailable")).toBe(
      AI_PROVIDER_UNAVAILABLE_PUBLIC,
    );
    expect(AI_APPLICATION_LIMIT_PUBLIC).not.toBe(AI_PREVIEW_ALLOCATION_PUBLIC);
  });

  it("maps safety outcomes and HTTP status", () => {
    expect(safetyOutcomeForQuotaClass("athlete_hourly_limit")).toBe("rate_limited");
    expect(safetyOutcomeForQuotaClass("athlete_daily_limit")).toBe("quota_exhausted");
    expect(
      safetyOutcomeForQuotaClass("cloudflare_workers_ai_allocation_exhausted"),
    ).toBe("cloudflare_allocation_exhausted");
    expect(httpStatusForQuotaClass("athlete_hourly_limit")).toBe(429);
    expect(
      httpStatusForQuotaClass("cloudflare_workers_ai_allocation_exhausted"),
    ).toBe(503);
  });

  it("does not treat provider failures as consuming outcomes", () => {
    expect(AI_QUOTA_CONSUMING_OUTCOMES.has("ok")).toBe(true);
    expect(AI_QUOTA_CONSUMING_OUTCOMES.has("invented_facts_blocked")).toBe(true);
    expect(AI_QUOTA_NON_CONSUMING_OUTCOMES.has("cloudflare_allocation_exhausted")).toBe(
      true,
    );
    expect(AI_QUOTA_NON_CONSUMING_OUTCOMES.has("quota_exhausted")).toBe(true);
    expect(AI_QUOTA_NON_CONSUMING_OUTCOMES.has("unavailable")).toBe(true);
    expect(AI_QUOTA_CONSUMING_OUTCOMES.has("cloudflare_allocation_exhausted")).toBe(
      false,
    );
  });
});

describe("model-routing", () => {
  it("routes subject improvement to the fast model", () => {
    expect(resolveWorkersAiModelTier("improve_subject")).toBe("fast");
    expect(resolveWorkersAiModelForOperation("improve_subject").tier).toBe("fast");
  });

  it("routes Fit Brief / initial school message to the primary model", () => {
    expect(resolveWorkersAiModelTier("explain_school_fit")).toBe("primary");
    expect(resolveWorkersAiModelTier("improve")).toBe("primary");
    expect(resolveWorkersAiModelTier("help_start")).toBe("primary");
    expect(resolveWorkersAiModelTier("strengthen_fit")).toBe("primary");
  });

  it("routes short tone/readability ops to fast", () => {
    for (const op of [
      "shorter",
      "more_natural",
      "check_missing",
      "check_risky_claims",
      "easier_scan",
    ] as const) {
      expect(resolveWorkersAiModelTier(op)).toBe("fast");
    }
  });
});
