import type { AIProvider, GenerateStructuredParams, RawProviderResult } from "./types";

const DEFAULT_MODEL = "gpt-4o-mini";

function getModel(): string {
  return process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
}

/**
 * OpenAI provider scaffold — uses fetch, no npm dependency required.
 *
 * TODO(Codex): Migrate to OpenAI structured outputs / JSON schema mode,
 * add streaming with partial validation, token/cost observability,
 * and retry with exponential backoff on rate limits.
 */
export function createOpenAIProvider(apiKey: string): AIProvider {
  const modelName = getModel();

  return {
    providerName: "openai",
    supportsStructuredOutput: true,
    maxRetries: 3,

    async generateStructured<T>(
      params: GenerateStructuredParams<T>,
    ): Promise<RawProviderResult<T>> {
      const systemPrompt = [
        "You are an AI agent for Athlete Houze. Respond with valid JSON only.",
        "Match the expected output shape implied by the user prompt.",
        params.contextSummary ? `Athlete context: ${params.contextSummary}` : "",
      ]
        .filter(Boolean)
        .join("\n");

      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: modelName,
          temperature: 0.4,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: params.prompt },
          ],
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`OpenAI API error (${response.status}): ${errText}`);
      }

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error("OpenAI returned empty completion");
      }

      let parsed: T;
      try {
        parsed = JSON.parse(content) as T;
      } catch {
        throw new Error("OpenAI returned non-JSON content");
      }

      return {
        output: parsed,
        confidenceScore: 0.78,
        modelName,
        reasoning: "Generated via OpenAI chat completions (JSON mode)",
      };
    },
  };
}
