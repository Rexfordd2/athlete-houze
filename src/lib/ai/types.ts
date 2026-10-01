import type { z } from "zod";

export type AIProviderName = "mock" | "openai" | "workers_ai";

export type AiModelTierHint = "primary" | "fast" | "reasoning";

export interface GenerateStructuredParams<T> {
  prompt: string;
  schema: z.ZodType<T>;
  /** Deterministic stub used by mock provider and as OpenAI fallback context */
  fallback?: () => Promise<T>;
  contextSummary?: string;
  /** Base confidence from upstream (e.g. stub agent) */
  baseConfidence?: number;
  /** Message Studio / Recruit Fit operation — used for Workers AI model routing */
  operation?: string;
  /** Optional explicit model tier override */
  modelTier?: AiModelTierHint;
}

export interface ProviderUsageMetadata {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  latencyMs?: number;
  /** Approximate Cloudflare Workers AI neuron usage when reported */
  neurons?: number;
}

export interface RawProviderResult<T> {
  output: T;
  confidenceScore: number;
  modelName?: string;
  reasoning?: string;
  usage?: ProviderUsageMetadata;
}

export interface StructuredGenerationResult<T> {
  output: T;
  confidenceScore: number;
  humanReviewRequired: boolean;
  reviewReason?: string;
  providerName: AIProviderName;
  modelName?: string;
  repaired: boolean;
  retryCount: number;
  usage?: ProviderUsageMetadata;
}

export interface AIProvider {
  providerName: AIProviderName;
  supportsStructuredOutput: boolean;
  maxRetries: number;
  generateStructured<T>(params: GenerateStructuredParams<T>): Promise<RawProviderResult<T>>;
}
