import { afterEach, describe, expect, it, vi } from "vitest";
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

  it("reports config", () => {
    vi.stubEnv("AI_PROVIDER", "mock");
    resetAIProviderCache();
    const config = getAIProviderConfig();
    expect(config.requestedProvider).toBe("mock");
    expect(config.activeProvider).toBe("mock");
  });
});
