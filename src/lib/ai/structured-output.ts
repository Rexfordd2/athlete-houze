import type { z } from "zod";
import type {
  AIProvider,
  GenerateStructuredParams,
  StructuredGenerationResult,
} from "./types";
import { isNonRetryableWorkersAiError } from "./quota-class";
import { WorkersAiProviderError } from "./workers-ai-provider";

const LOW_CONFIDENCE_THRESHOLD = 0.75;
const RETRY_CONFIDENCE_PENALTY = 0.08;
const REPAIR_CONFIDENCE_PENALTY = 0.12;

function tryRepairJson<T>(raw: unknown, schema: z.ZodType<T>): T | null {
  try {
    return schema.parse(raw);
  } catch {
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      const obj = raw as Record<string, unknown>;
      if ("output" in obj) {
        try {
          return schema.parse(obj.output);
        } catch {
          return null;
        }
      }
    }
    return null;
  }
}

/**
 * Validates provider output against a Zod schema with retries.
 *
 * Never retries Cloudflare free-allocation / capacity exhaustion —
 * those must fail closed on the first attempt.
 */
export async function validateAndRetry<T>(
  provider: AIProvider,
  params: GenerateStructuredParams<T>,
): Promise<StructuredGenerationResult<T>> {
  let lastError: Error | undefined;
  let retryCount = 0;

  for (let attempt = 0; attempt <= provider.maxRetries; attempt++) {
    try {
      const raw = await provider.generateStructured(params);
      let output: T;
      let wasRepaired = false;

      try {
        output = params.schema.parse(raw.output);
      } catch {
        const fixed = tryRepairJson(raw.output, params.schema);
        if (!fixed) throw new Error("Schema validation failed");
        output = fixed;
        wasRepaired = true;
      }

      const penalty =
        retryCount * RETRY_CONFIDENCE_PENALTY +
        (wasRepaired ? REPAIR_CONFIDENCE_PENALTY : 0);
      const confidenceScore = Math.max(0, Math.min(1, raw.confidenceScore - penalty));
      const humanReviewRequired =
        confidenceScore < LOW_CONFIDENCE_THRESHOLD || wasRepaired || retryCount > 0;

      const reviewReasons: string[] = [];
      if (wasRepaired) reviewReasons.push("Output required schema repair");
      if (retryCount > 0) reviewReasons.push(`Required ${retryCount} validation retries`);
      if (confidenceScore < LOW_CONFIDENCE_THRESHOLD) {
        reviewReasons.push("Low confidence score");
      }

      return {
        output,
        confidenceScore,
        humanReviewRequired,
        reviewReason: reviewReasons.length > 0 ? reviewReasons.join("; ") : undefined,
        providerName: provider.providerName,
        modelName: raw.modelName,
        repaired: wasRepaired,
        retryCount,
        usage: raw.usage,
      };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (
        (err instanceof WorkersAiProviderError &&
          (err.code === "quota_exhausted" ||
            err.code === "binding_missing" ||
            err.code === "json_mode_failed")) ||
        isNonRetryableWorkersAiError(err)
      ) {
        throw err;
      }
      retryCount = attempt + 1;
      if (attempt < provider.maxRetries) {
        continue;
      }
    }
  }

  throw lastError ?? new Error("Structured output validation failed after retries");
}
