import { describe, expect, it } from "vitest";
import { z } from "zod";
import { mockProvider } from "./mock-provider";
import { validateAndRetry } from "./structured-output";

const testSchema = z.object({
  title: z.string(),
  score: z.number(),
});

describe("validateAndRetry", () => {
  it("validates mock structured generation via fallback", async () => {
    const result = await validateAndRetry(mockProvider, {
      prompt: "test",
      schema: testSchema,
      fallback: async () => ({ title: "Training drill", score: 88 }),
      baseConfidence: 0.9,
    });

    expect(result.output).toEqual({ title: "Training drill", score: 88 });
    expect(result.providerName).toBe("mock");
    expect(result.confidenceScore).toBeGreaterThan(0.7);
    expect(result.humanReviewRequired).toBe(false);
  });

  it("retries and flags human review on invalid output", async () => {
    let attempts = 0;
    const flakyProvider = {
      providerName: "mock" as const,
      supportsStructuredOutput: true,
      maxRetries: 2,
      async generateStructured<T>(): Promise<import("./types").RawProviderResult<T>> {
        attempts++;
        if (attempts < 2) {
          return {
            output: { title: 123, score: "bad" } as T,
            confidenceScore: 0.8,
          };
        }
        return {
          output: { title: "Fixed", score: 70 } as T,
          confidenceScore: 0.8,
        };
      },
    } satisfies import("./types").AIProvider;

    const result = await validateAndRetry(flakyProvider, {
      prompt: "test",
      schema: testSchema,
      fallback: async () => ({ title: "Fallback", score: 50 }),
    });

    expect(result.output.title).toBe("Fixed");
    expect(result.retryCount).toBeGreaterThan(0);
    expect(result.humanReviewRequired).toBe(true);
  });
});
