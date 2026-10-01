import { afterEach, describe, expect, it, vi } from "vitest";
import { resetAIProviderCache } from "./provider";
import {
  resetWorkersAiBindingForTests,
  setWorkersAiBindingForTests,
} from "./cloudflare-ai-binding";
import { buildProviderIntegrityProof } from "./provider-integrity";

describe("buildProviderIntegrityProof", () => {
  afterEach(() => {
    resetAIProviderCache();
    resetWorkersAiBindingForTests();
    vi.unstubAllEnvs();
  });

  it("reports native Workers AI when binding is present", async () => {
    vi.stubEnv("AI_PROVIDER", "workers_ai");
    vi.stubEnv("STRICT_AI_PROVIDER", "true");
    vi.stubEnv("OPENAI_API_KEY", "");
    setWorkersAiBindingForTests({
      run: async () => ({ response: {} }),
    });
    resetAIProviderCache();

    const proof = await buildProviderIntegrityProof();
    expect(proof.configuredProvider).toBe("workers_ai");
    expect(proof.actualImplementation).toBe("native_cloudflare_binding");
    expect(proof.invocationTransport).toBe("env.AI.run");
    expect(proof.nativeBindingPresent).toBe(true);
    expect(proof.externalApiKeyRequired).toBe(false);
    expect(proof.mockFallbackEnabled).toBe(false);
    expect(proof.rateLimits.assistsPerAthletePerHour).toBe(8);
    expect(proof.rateLimits.assistsPerAthletePerDay).toBe(20);
  });

  it("does not claim native binding when Workers AI is configured without binding", async () => {
    vi.stubEnv("AI_PROVIDER", "workers_ai");
    vi.stubEnv("STRICT_AI_PROVIDER", "true");
    setWorkersAiBindingForTests(null);
    resetAIProviderCache();

    const proof = await buildProviderIntegrityProof();
    expect(proof.configuredProvider).toBe("workers_ai");
    expect(proof.nativeBindingPresent).toBe(false);
    expect(proof.actualImplementation).toBe("unavailable");
    expect(proof.invocationTransport).toBe("none");
    expect(proof.externalApiKeyRequired).toBe(false);
  });

  it("reports OpenAI HTTPS when openai is active", async () => {
    vi.stubEnv("AI_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "sk-test-key-not-real");
    vi.stubEnv("STRICT_AI_PROVIDER", "true");
    resetAIProviderCache();

    const proof = await buildProviderIntegrityProof();
    expect(proof.configuredProvider).toBe("openai");
    expect(proof.actualImplementation).toBe("openai_responses_api");
    expect(proof.invocationTransport).toBe("HTTPS");
    expect(proof.nativeBindingPresent).toBe(false);
    expect(proof.externalApiKeyRequired).toBe(true);
    expect(proof.mockFallbackEnabled).toBe(false);
  });

  it("never mixes Workers AI labels with OpenAI transport", async () => {
    vi.stubEnv("AI_PROVIDER", "workers_ai");
    setWorkersAiBindingForTests({
      run: async () => ({ response: {} }),
    });
    resetAIProviderCache();
    const proof = await buildProviderIntegrityProof();
    expect(proof.invocationTransport).not.toBe("HTTPS");
    expect(proof.externalApiKeyRequired).toBe(false);
  });
});
