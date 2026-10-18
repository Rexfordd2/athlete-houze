import type { AIProvider, GenerateStructuredParams, RawProviderResult } from "./types";

/**
 * Preview / Workers AI builds alias this module in place of openai-provider
 * so the OpenAI SDK is not bundled. Calling it is a programming error.
 */
export function createOpenAIProvider(apiKey: string): AIProvider {
  return {
    providerName: "openai",
    supportsStructuredOutput: true,
    maxRetries: 0,
    async generateStructured<T>(
      params: GenerateStructuredParams<T>,
    ): Promise<RawProviderResult<T>> {
      const keyConfigured = apiKey.trim().length > 0;
      const requestKind = params.operation ?? "structured";
      throw new Error(
        `OpenAI provider is not bundled in this Worker build (key configured: ${keyConfigured}, request: ${requestKind}). Set AI_PROVIDER=openai only on a build that includes the OpenAI adapter.`,
      );
    },
  };
}
