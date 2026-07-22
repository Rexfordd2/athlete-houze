import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { zodToOpenAiJsonSchema } from "./json-schema";
import { getAIProvider, getAIProviderConfig, resetAIProviderCache } from "./provider";

describe("getAIProvider", () => {
  afterEach(() => {
    resetAIProviderCache();
    vi.unstubAllEnvs();
  });

  it("defaults to mock provider", () => {
    vi.stubEnv("AI_PROVIDER", "");
    resetAIProviderCache();
    const provider = getAIProvider();
    expect(provider.providerName).toBe("mock");
  });

  it("falls back to mock when openai requested without API key", () => {
    vi.stubEnv("AI_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("STRICT_AI_PROVIDER", "false");
    resetAIProviderCache();
    const provider = getAIProvider();
    expect(provider.providerName).toBe("mock");
  });

  it("fails closed in strict mode when openai key is missing", () => {
    vi.stubEnv("AI_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("STRICT_AI_PROVIDER", "true");
    resetAIProviderCache();
    expect(() => getAIProvider()).toThrow(/OPENAI_API_KEY is missing/i);
  });

  it("reports config", () => {
    vi.stubEnv("AI_PROVIDER", "mock");
    resetAIProviderCache();
    const config = getAIProviderConfig();
    expect(config.requestedProvider).toBe("mock");
    expect(config.activeProvider).toBe("mock");
  });
});

describe("zodToOpenAiJsonSchema", () => {
  it("produces strict-compatible object schema", () => {
    const schema = z.object({
      revisedSubject: z.string(),
      scores: z.array(z.number()),
    });
    const json = zodToOpenAiJsonSchema(schema);
    expect(json.$schema).toBeUndefined();
    expect(json.additionalProperties).toBe(false);
    expect(json.required).toEqual(["revisedSubject", "scores"]);
  });
});
