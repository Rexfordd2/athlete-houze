import type { z } from "zod";

export type AIProviderName = "mock" | "openai";

export interface GenerateStructuredParams<T> {
  prompt: string;
  schema: z.ZodType<T>;
  /** Deterministic stub used by mock provider and as OpenAI fallback context */
  fallback?: () => Promise<T>;
  contextSummary?: string;
  /** Base confidence from upstream (e.g. stub agent) */
  baseConfidence?: number;
}

export interface RawProviderResult<T> {
  output: T;
  confidenceScore: number;
  modelName?: string;
  reasoning?: string;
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
}

export interface AIProvider {
  providerName: AIProviderName;
  supportsStructuredOutput: boolean;
  maxRetries: number;
  generateStructured<T>(params: GenerateStructuredParams<T>): Promise<RawProviderResult<T>>;
}
