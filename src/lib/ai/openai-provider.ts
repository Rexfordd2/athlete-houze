import OpenAI from "openai";
import type { AIProvider, GenerateStructuredParams, RawProviderResult } from "./types";
import { zodToOpenAiJsonSchema } from "./json-schema";

const DEFAULT_MODEL = "gpt-4o-mini";
const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_MAX_RETRIES = 2;

function getModel(): string {
  return process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
}

function getTimeoutMs(): number {
  const raw = Number(process.env.OPENAI_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_TIMEOUT_MS;
}

function getMaxRetries(): number {
  const raw = Number(process.env.OPENAI_MAX_RETRIES ?? DEFAULT_MAX_RETRIES);
  return Number.isFinite(raw) && raw >= 0 ? Math.min(3, Math.floor(raw)) : DEFAULT_MAX_RETRIES;
}

function extractOutputText(response: OpenAI.Responses.Response): string {
  if (typeof response.output_text === "string" && response.output_text.trim()) {
    return response.output_text;
  }

  const chunks: string[] = [];
  for (const item of response.output ?? []) {
    if (item.type !== "message") continue;
    for (const part of item.content ?? []) {
      if (part.type === "output_text" && typeof part.text === "string") {
        chunks.push(part.text);
      }
    }
  }
  return chunks.join("\n").trim();
}

/**
 * OpenAI provider — Responses API + strict JSON Schema Structured Outputs.
 * Server-side only. store: false. Bounded timeout and retries.
 */
export function createOpenAIProvider(apiKey: string): AIProvider {
  const modelName = getModel();
  const timeout = getTimeoutMs();
  const maxRetries = getMaxRetries();

  const client = new OpenAI({
    apiKey,
    timeout,
    maxRetries,
  });

  return {
    providerName: "openai",
    supportsStructuredOutput: true,
    maxRetries,

    async generateStructured<T>(
      params: GenerateStructuredParams<T>,
    ): Promise<RawProviderResult<T>> {
      const systemPrompt = [
        "You are an AI agent for Athlete Houze. Respond with valid JSON only.",
        "Match the JSON schema exactly. Do not invent athlete or school facts.",
        params.contextSummary ? `Athlete context: ${params.contextSummary}` : "",
      ]
        .filter(Boolean)
        .join("\n");

      const jsonSchema = zodToOpenAiJsonSchema(params.schema);

      const started = Date.now();
      const response = await client.responses.create({
        model: modelName,
        store: false,
        temperature: 0.4,
        input: [
          { role: "system", content: systemPrompt },
          { role: "user", content: params.prompt },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "athlete_houze_structured",
            strict: true,
            schema: jsonSchema,
          },
        },
      });

      if (response.error) {
        throw new Error(
          `OpenAI Responses error: ${response.error.message ?? "unknown error"}`,
        );
      }

      if (response.status === "incomplete" || response.status === "failed") {
        throw new Error(`OpenAI Responses incomplete status: ${response.status}`);
      }

      const content = extractOutputText(response);
      if (!content) {
        throw new Error("OpenAI returned empty structured output");
      }

      let parsed: T;
      try {
        parsed = JSON.parse(content) as T;
      } catch {
        throw new Error("OpenAI returned non-JSON content");
      }

      const usage = response.usage
        ? {
            inputTokens: response.usage.input_tokens,
            outputTokens: response.usage.output_tokens,
            totalTokens: response.usage.total_tokens,
            latencyMs: Date.now() - started,
          }
        : { latencyMs: Date.now() - started };

      return {
        output: parsed,
        confidenceScore: 0.82,
        modelName: response.model || modelName,
        reasoning: "Generated via OpenAI Responses API (strict Structured Outputs)",
        usage,
      };
    },
  };
}
