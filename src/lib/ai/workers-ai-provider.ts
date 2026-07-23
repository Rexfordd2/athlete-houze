import type { AIProvider, GenerateStructuredParams, RawProviderResult } from "./types";
import { zodToOpenAiJsonSchema } from "./json-schema";
import {
  isWorkersAiBindingPresent,
  resolveWorkersAiBinding,
  type WorkersAiBinding,
} from "./cloudflare-ai-binding";
import {
  getWorkersAiModelId,
  resolveWorkersAiModelForOperation,
  type WorkersAiModelTier,
} from "./model-routing";

const DEFAULT_TIMEOUT_MS = 45_000;
/** One bounded retry max (2 total attempts). Never loop on quota. */
const DEFAULT_MAX_RETRIES = 1;
const MAX_PROMPT_CHARS = 12_000;
const MAX_OUTPUT_CHARS = 8_000;

/** Athlete-facing exhaustion copy — never mention Cloudflare billing. */
export const WORKERS_AI_QUOTA_EXHAUSTED_PUBLIC =
  "AI coaching has reached today’s preview limit. Your message is saved and you can continue writing.";

export class WorkersAiProviderError extends Error {
  readonly code:
    | "binding_missing"
    | "timeout"
    | "quota_exhausted"
    | "json_mode_failed"
    | "invalid_json"
    | "empty_output"
    | "provider_error";
  readonly publicMessage: string;

  constructor(
    code: WorkersAiProviderError["code"],
    message: string,
    publicMessage?: string,
  ) {
    super(message);
    this.name = "WorkersAiProviderError";
    this.code = code;
    this.publicMessage =
      publicMessage ??
      (code === "quota_exhausted"
        ? WORKERS_AI_QUOTA_EXHAUSTED_PUBLIC
        : "AI coaching is temporarily unavailable. Your message is saved and you can continue writing.");
  }
}

function getTimeoutMs(): number {
  const raw = Number(process.env.WORKERS_AI_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_TIMEOUT_MS;
}

function getMaxRetries(): number {
  const raw = Number(process.env.WORKERS_AI_MAX_RETRIES ?? DEFAULT_MAX_RETRIES);
  return Number.isFinite(raw) && raw >= 0 ? Math.min(1, Math.floor(raw)) : DEFAULT_MAX_RETRIES;
}

function boundPrompt(prompt: string): string {
  if (prompt.length <= MAX_PROMPT_CHARS) return prompt;
  return `${prompt.slice(0, MAX_PROMPT_CHARS)}\n\n[truncated for length]`;
}

function isQuotaExhaustedError(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err ?? "");
  const lower = text.toLowerCase();
  return (
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("neurons") ||
    lower.includes("free allocation") ||
    lower.includes("429") ||
    lower.includes("capacity") ||
    lower.includes("budget")
  );
}

function isJsonModeFailure(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err ?? "");
  return /json mode couldn'?t be met/i.test(text) || /json.?schema/i.test(text);
}

type WorkersAiRunResult = {
  response?: unknown;
  result?: unknown;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    neurons?: number;
  };
};

function extractStructuredPayload(raw: unknown): unknown {
  if (raw == null) return null;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      return JSON.parse(trimmed);
    } catch {
      throw new WorkersAiProviderError(
        "invalid_json",
        "Workers AI returned non-JSON text",
      );
    }
  }
  if (typeof raw !== "object") return raw;

  const record = raw as WorkersAiRunResult & Record<string, unknown>;
  const candidate = record.response ?? record.result ?? raw;

  if (typeof candidate === "string") {
    const trimmed = candidate.trim();
    if (!trimmed) return null;
    if (trimmed.length > MAX_OUTPUT_CHARS) {
      throw new WorkersAiProviderError(
        "invalid_json",
        "Workers AI output exceeded bounded size",
      );
    }
    try {
      return JSON.parse(trimmed);
    } catch {
      throw new WorkersAiProviderError(
        "invalid_json",
        "Workers AI returned non-JSON text",
      );
    }
  }

  return candidate;
}

function extractUsage(
  raw: unknown,
  latencyMs: number,
): RawProviderResult<unknown>["usage"] {
  if (!raw || typeof raw !== "object") return { latencyMs };
  const usage = (raw as WorkersAiRunResult).usage;
  if (!usage || typeof usage !== "object") return { latencyMs };
  return {
    inputTokens: usage.prompt_tokens,
    outputTokens: usage.completion_tokens,
    totalTokens: usage.total_tokens,
    latencyMs,
    neurons:
      typeof usage.neurons === "number" && Number.isFinite(usage.neurons)
        ? usage.neurons
        : undefined,
  };
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new WorkersAiProviderError("timeout", `Workers AI timed out after ${ms}ms`),
            ),
          ms,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function runStructuredOnce<T>(args: {
  binding: WorkersAiBinding;
  model: string;
  params: GenerateStructuredParams<T>;
  timeoutMs: number;
}): Promise<RawProviderResult<T>> {
  const systemPrompt = [
    "You are an AI agent for Athlete Houze. Respond with valid JSON only.",
    "Match the JSON schema exactly. Do not invent athlete or school facts.",
    "Do not include chain-of-thought or explanations outside the JSON object.",
    args.params.contextSummary ? `Athlete context: ${args.params.contextSummary}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const jsonSchema = zodToOpenAiJsonSchema(args.params.schema);
  const started = Date.now();

  let raw: unknown;
  try {
    raw = await withTimeout(
      args.binding.run(args.model, {
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: boundPrompt(args.params.prompt) },
        ],
        temperature: 0.3,
        max_tokens: 2048,
        response_format: {
          type: "json_schema",
          json_schema: jsonSchema,
        },
      }),
      args.timeoutMs,
    );
  } catch (err) {
    if (err instanceof WorkersAiProviderError) throw err;
    if (isQuotaExhaustedError(err)) {
      throw new WorkersAiProviderError(
        "quota_exhausted",
        "Workers AI free allocation exhausted",
        WORKERS_AI_QUOTA_EXHAUSTED_PUBLIC,
      );
    }
    if (isJsonModeFailure(err)) {
      throw new WorkersAiProviderError(
        "json_mode_failed",
        "Workers AI JSON Mode could not be met",
      );
    }
    throw new WorkersAiProviderError(
      "provider_error",
      err instanceof Error ? err.message : "Workers AI request failed",
    );
  }

  const payload = extractStructuredPayload(raw);
  if (payload == null) {
    throw new WorkersAiProviderError("empty_output", "Workers AI returned empty output");
  }

  // Zod validation happens in validateAndRetry — return raw parsed object here.
  return {
    output: payload as T,
    confidenceScore: 0.8,
    modelName: args.model,
    reasoning: "Generated via Cloudflare Workers AI (JSON Schema mode)",
    usage: extractUsage(raw, Date.now() - started),
  };
}

export type CreateWorkersAiProviderOptions = {
  /** Optional injected binding (tests / scripts). */
  binding?: WorkersAiBinding | null;
  /** Force a model tier regardless of operation. */
  forceTier?: WorkersAiModelTier;
  /** Override model id (e.g. DeepSeek benchmark). */
  modelOverride?: string;
};

/**
 * Cloudflare Workers AI provider — native `env.AI.run` binding only.
 * Server-side. Strict JSON Schema. Bounded timeout/retries. Fail-closed.
 * Never silently returns mock content.
 */
export function createWorkersAiProvider(
  options: CreateWorkersAiProviderOptions = {},
): AIProvider {
  const timeout = getTimeoutMs();
  const maxRetries = getMaxRetries();

  return {
    providerName: "workers_ai",
    supportsStructuredOutput: true,
    maxRetries,

    async generateStructured<T>(
      params: GenerateStructuredParams<T>,
    ): Promise<RawProviderResult<T>> {
      const binding =
        options.binding !== undefined
          ? options.binding
          : await resolveWorkersAiBinding();

      if (!isWorkersAiBindingPresent(binding)) {
        throw new WorkersAiProviderError(
          "binding_missing",
          "Workers AI binding is not available in this runtime",
        );
      }

      const routed = resolveWorkersAiModelForOperation(params.operation);
      const tier = options.forceTier ?? params.modelTier ?? routed.tier;
      const model =
        options.modelOverride?.trim() ||
        (options.forceTier || params.modelTier
          ? getWorkersAiModelId(tier)
          : routed.model);

      let lastError: Error | undefined;
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          return await runStructuredOnce({
            binding,
            model,
            params,
            timeoutMs: timeout,
          });
        } catch (err) {
          lastError = err instanceof Error ? err : new Error(String(err));
          if (
            err instanceof WorkersAiProviderError &&
            (err.code === "quota_exhausted" ||
              err.code === "binding_missing" ||
              err.code === "json_mode_failed")
          ) {
            throw err;
          }
          if (attempt >= maxRetries) break;
        }
      }

      throw (
        lastError ??
        new WorkersAiProviderError("provider_error", "Workers AI failed after retries")
      );
    },
  };
}
