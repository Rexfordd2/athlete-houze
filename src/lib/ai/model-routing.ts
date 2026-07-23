import type { AiAssistOperation } from "@/lib/recruiting-board/message-studio/types";

export type WorkersAiModelTier = "primary" | "fast" | "reasoning";

export const DEFAULT_WORKERS_AI_PRIMARY_MODEL =
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
export const DEFAULT_WORKERS_AI_FAST_MODEL =
  "@cf/meta/llama-3.1-8b-instruct-fast";
export const DEFAULT_WORKERS_AI_REASONING_MODEL =
  "@cf/deepseek-ai/deepseek-r1-distill-qwen-32b";

/**
 * Fast-tier operations: short rewrites, tone, missing-field checks,
 * and simple safety prechecks. Everything else uses the primary model.
 */
const FAST_OPERATIONS = new Set<AiAssistOperation>([
  "shorter",
  "improve_subject",
  "more_confident",
  "more_natural",
  "parent_friendly",
  "sound_like_me",
  "check_missing",
  "check_risky_claims",
  "easier_scan",
]);

export function resolveWorkersAiModelTier(
  operation?: string | null,
): WorkersAiModelTier {
  if (operation && FAST_OPERATIONS.has(operation as AiAssistOperation)) {
    return "fast";
  }
  return "primary";
}

export function getWorkersAiModelId(tier: WorkersAiModelTier = "primary"): string {
  if (tier === "fast") {
    return (
      process.env.WORKERS_AI_FAST_MODEL?.trim() || DEFAULT_WORKERS_AI_FAST_MODEL
    );
  }
  if (tier === "reasoning") {
    return (
      process.env.WORKERS_AI_REASONING_MODEL?.trim() ||
      DEFAULT_WORKERS_AI_REASONING_MODEL
    );
  }
  return (
    process.env.WORKERS_AI_PRIMARY_MODEL?.trim() ||
    DEFAULT_WORKERS_AI_PRIMARY_MODEL
  );
}

export function resolveWorkersAiModelForOperation(
  operation?: string | null,
): { tier: WorkersAiModelTier; model: string } {
  const tier = resolveWorkersAiModelTier(operation);
  return { tier, model: getWorkersAiModelId(tier) };
}
