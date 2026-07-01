import { createOpenAIProvider } from "./openai-provider";
import { mockProvider } from "./mock-provider";
import type { AIProvider } from "./types";

function isStrictMode(): boolean {
  return process.env.STRICT_AI_PROVIDER === "true";
}

function requestedProvider(): "mock" | "openai" {
  const value = process.env.AI_PROVIDER?.trim().toLowerCase();
  return value === "openai" ? "openai" : "mock";
}

let cachedProvider: AIProvider | null = null;

/**
 * Resolves the active AI provider from environment.
 * Falls back to mock when OpenAI is requested but API key is missing.
 */
export function getAIProvider(): AIProvider {
  if (cachedProvider) return cachedProvider;

  const requested = requestedProvider();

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
  model: string;
} {
  const requested = requestedProvider();
  const apiKey = Boolean(process.env.OPENAI_API_KEY?.trim());
  let active = "mock";
  try {
    active = getAIProvider().providerName;
  } catch {
    active = "error";
  }
  return {
    requestedProvider: requested,
    activeProvider: active,
    openaiConfigured: apiKey,
    model: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
  };
}
