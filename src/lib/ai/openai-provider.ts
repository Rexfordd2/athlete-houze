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

function getMaxOutputTokens(): number {
  const raw = Number(process.env.OPENAI_MAX_OUTPUT_TOKENS ?? 800);
  return Number.isFinite(raw) && raw > 0 ? Math.min(4000, Math.floor(raw)) : 800;
}

export function redactProviderErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message
    .replace(/\bsk-[A-Za-z0-9_\-]{6,}\b/g, "[redacted]")
    .replace(/\bBearer\s+[A-Za-z0-9._\-]+/g, "Bearer [redacted]")
    .slice(0, 500);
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

  const baseURL = process.env.OPENAI_BASE_URL?.trim();
  const client = new OpenAI({
    apiKey,
    timeout,
    maxRetries,
    ...(baseURL ? { baseURL } : {}),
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
      let response: OpenAI.Responses.Response;
      try {
        response = await client.responses.create({
          model: modelName,
          store: false,
          temperature: 0.4,
          max_output_tokens: getMaxOutputTokens(),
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
      } catch (error) {
        throw new Error(redactProviderErrorMessage(error));
      }

      if (response.error) {
        throw new Error(
          redactProviderErrorMessage(
            `OpenAI Responses error: ${response.error.message ?? "unknown error"}`,
          ),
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

      const tokenCap = Number(process.env.OPENAI_MAX_TOTAL_TOKENS ?? 4000);
      if (
        Number.isFinite(tokenCap) &&
        (usage.totalTokens ?? 0) > tokenCap
      ) {
        throw new Error("OpenAI token budget exceeded");
      }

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
