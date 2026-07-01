import type { AIProvider, GenerateStructuredParams, RawProviderResult } from "./types";

/**
 * Mock provider — default for local/demo mode.
 * Delegates to agent stub fallbacks for deterministic, graph-aware output.
 *
 * TODO(Codex): Add scenario fixtures, latency simulation, and failure injection
 * for integration testing without live API calls.
 */
export const mockProvider: AIProvider = {
  providerName: "mock",
  supportsStructuredOutput: true,
  maxRetries: 2,

  async generateStructured<T>(
    params: GenerateStructuredParams<T>,
  ): Promise<RawProviderResult<T>> {
    if (params.fallback) {
      const output = await params.fallback();
      return {
        output,
        confidenceScore: params.baseConfidence ?? 0.85,
        reasoning: "Generated via deterministic agent stub (mock provider)",
      };
    }

    throw new Error(
      "Mock provider requires a fallback function — wire agent.run() as fallback in runner",
    );
  },
};
