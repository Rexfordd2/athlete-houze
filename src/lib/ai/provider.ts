import { createOpenAIProvider } from "./openai-provider";
import { mockProvider } from "./mock-provider";
import { createWorkersAiProvider } from "./workers-ai-provider";
import {
  DEFAULT_WORKERS_AI_FAST_MODEL,
  DEFAULT_WORKERS_AI_PRIMARY_MODEL,
  DEFAULT_WORKERS_AI_REASONING_MODEL,
  getWorkersAiModelId,
} from "./model-routing";
import type { AIProvider, AIProviderName } from "./types";

function isStrictMode(): boolean {
  return process.env.STRICT_AI_PROVIDER === "true";
}

function requestedProvider(): AIProviderName {
  const value = process.env.AI_PROVIDER?.trim().toLowerCase();
  if (value === "openai") return "openai";
  if (value === "workers_ai") return "workers_ai";
  return "mock";
}

let cachedProvider: AIProvider | null = null;

/**
 * Resolves the active AI provider from environment.
 *
 * Preview order: workers_ai (primary) → no silent mock fallback when strict.
 * OpenAI remains an explicit operator option (AI_PROVIDER=openai + key).
 * Never silently falls back to mock when a live provider is requested in strict mode.
 */
export function getAIProvider(): AIProvider {
  if (cachedProvider) return cachedProvider;

  const requested = requestedProvider();

  if (requested === "workers_ai") {
    // Binding is resolved at call time inside the provider — do not require
    // process.env keys. Failures surface as provider errors, not mock output.
    cachedProvider = createWorkersAiProvider();
    return cachedProvider;
  }

  if (requested === "openai") {
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      const message =
        "AI_PROVIDER=openai but OPENAI_API_KEY is missing — falling back to mock provider";
      if (isStrictMode()) {
        throw new Error(message.replace(" — falling back to mock provider", ""));
      }
      console.warn(`[ai] ${message}`);
      cachedProvider = mockProvider;
      return cachedProvider;
    }
    cachedProvider = createOpenAIProvider(apiKey);
    return cachedProvider;
  }

  cachedProvider = mockProvider;
  return cachedProvider;
}

/** Reset cached provider — for tests only */
export function resetAIProviderCache(): void {
  cachedProvider = null;
}

export function getAIProviderConfig(): {
  requestedProvider: string;
  activeProvider: string;
  openaiConfigured: boolean;
  workersAiConfigured: boolean;
  model: string;
  primaryModel: string;
  fastModel: string;
  reasoningModel: string;
} {
  const requested = requestedProvider();
  const apiKey = Boolean(process.env.OPENAI_API_KEY?.trim());
  let active = "mock";
  try {
    active = getAIProvider().providerName;
  } catch {
    active = "error";
  }

  const primaryModel = getWorkersAiModelId("primary");
  const fastModel = getWorkersAiModelId("fast");
  const reasoningModel = getWorkersAiModelId("reasoning");

  let model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
  if (requested === "workers_ai" || active === "workers_ai") {
    model = primaryModel;
  }

  return {
    requestedProvider: requested,
    activeProvider: active,
    openaiConfigured: apiKey,
    workersAiConfigured: requested === "workers_ai",
    model,
    primaryModel: primaryModel || DEFAULT_WORKERS_AI_PRIMARY_MODEL,
    fastModel: fastModel || DEFAULT_WORKERS_AI_FAST_MODEL,
    reasoningModel: reasoningModel || DEFAULT_WORKERS_AI_REASONING_MODEL,
  };
}
