import { getAIProviderConfig } from "./provider";
import {
  isWorkersAiBindingPresent,
  resolveWorkersAiBinding,
} from "./cloudflare-ai-binding";
import {
  AI_ASSISTS_PER_DAY,
  AI_ASSISTS_PER_HOUR,
} from "@/lib/recruiting-board/message-studio/types";

/**
 * Safe, non-secret provider integrity snapshot for internal verification.
 * Never includes keys, tokens, headers, or environment dumps.
 */
export type ProviderIntegrityProof = {
  configuredProvider: string;
  actualImplementation:
    | "native_cloudflare_binding"
    | "openai_responses_api"
    | "mock"
    | "unavailable"
    | "misconfigured";
  invocationTransport: "env.AI.run" | "HTTPS" | "none" | "unknown";
  nativeBindingPresent: boolean;
  externalApiKeyRequired: boolean;
  model: string;
  primaryModel: string;
  fastModel: string;
  strictMode: boolean;
  mockFallbackEnabled: boolean;
  rateLimits: {
    assistsPerAthletePerHour: number;
    assistsPerAthletePerDay: number;
    oneActiveRequestPerMessage: true;
  };
};

function isStrictMode(): boolean {
  return process.env.STRICT_AI_PROVIDER === "true";
}

/**
 * Build a truthful provider integrity proof from runtime state.
 * Resolves the Workers AI binding when configured — does not invent env.AI.
 */
export async function buildProviderIntegrityProof(): Promise<ProviderIntegrityProof> {
  const config = getAIProviderConfig();
  const strictMode = isStrictMode();
  const requested = config.requestedProvider;

  let nativeBindingPresent = false;
  if (requested === "workers_ai" || config.activeProvider === "workers_ai") {
    const binding = await resolveWorkersAiBinding();
    nativeBindingPresent = isWorkersAiBindingPresent(binding);
  }

  if (requested === "workers_ai") {
    if (config.activeProvider === "workers_ai" && nativeBindingPresent) {
      return {
        configuredProvider: "workers_ai",
        actualImplementation: "native_cloudflare_binding",
        invocationTransport: "env.AI.run",
        nativeBindingPresent: true,
        externalApiKeyRequired: false,
        model: config.model,
        primaryModel: config.primaryModel,
        fastModel: config.fastModel,
        strictMode,
        mockFallbackEnabled: false,
        rateLimits: {
          assistsPerAthletePerHour: AI_ASSISTS_PER_HOUR,
          assistsPerAthletePerDay: AI_ASSISTS_PER_DAY,
          oneActiveRequestPerMessage: true,
        },
      };
    }

    return {
      configuredProvider: "workers_ai",
      actualImplementation: nativeBindingPresent
        ? "misconfigured"
        : "unavailable",
      invocationTransport: nativeBindingPresent ? "env.AI.run" : "none",
      nativeBindingPresent,
      externalApiKeyRequired: false,
      model: config.model,
      primaryModel: config.primaryModel,
      fastModel: config.fastModel,
      strictMode,
      mockFallbackEnabled: false,
      rateLimits: {
        assistsPerAthletePerHour: AI_ASSISTS_PER_HOUR,
        assistsPerAthletePerDay: AI_ASSISTS_PER_DAY,
        oneActiveRequestPerMessage: true,
      },
    };
  }

  if (requested === "openai") {
    const live =
      config.activeProvider === "openai" && config.openaiConfigured;
    return {
      configuredProvider: "openai",
      actualImplementation: live ? "openai_responses_api" : "unavailable",
      invocationTransport: live ? "HTTPS" : "none",
      nativeBindingPresent: false,
      externalApiKeyRequired: true,
      model: config.model,
      primaryModel: config.primaryModel,
      fastModel: config.fastModel,
      strictMode,
      mockFallbackEnabled: !strictMode && !live,
      rateLimits: {
        assistsPerAthletePerHour: AI_ASSISTS_PER_HOUR,
        assistsPerAthletePerDay: AI_ASSISTS_PER_DAY,
        oneActiveRequestPerMessage: true,
      },
    };
  }

  return {
    configuredProvider: "mock",
    actualImplementation: "mock",
    invocationTransport: "none",
    nativeBindingPresent: false,
    externalApiKeyRequired: false,
    model: config.model,
    primaryModel: config.primaryModel,
    fastModel: config.fastModel,
    strictMode,
    mockFallbackEnabled: true,
    rateLimits: {
      assistsPerAthletePerHour: AI_ASSISTS_PER_HOUR,
      assistsPerAthletePerDay: AI_ASSISTS_PER_DAY,
      oneActiveRequestPerMessage: true,
    },
  };
}
