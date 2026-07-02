import type { z } from "zod";
import type { DbClient } from "@/db/client";
import type { AgentId } from "@/lib/agents/types";
import { runAgent } from "@/lib/agents/runner";

export interface RunTypedAgentResult<T> {
  output: T;
  runId?: string;
  confidenceScore: number;
  humanReviewRequired: boolean;
  parseFailed: boolean;
  reviewReason?: string;
}

/**
 * Typed agent runner with Zod validation and safe fallback.
 * TODO: OpenAI integration — provider output replaces stub fallback here.
 */
export async function runTypedAgent<T>(options: {
  db: DbClient;
  athleteId: string;
  agentId: AgentId;
  schema: z.ZodType<T>;
  input?: Record<string, unknown>;
  fallback: (raw: unknown) => T;
}): Promise<RunTypedAgentResult<T>> {
  const response = await runAgent({
    db: options.db,
    athleteId: options.athleteId,
    agentId: options.agentId,
    input: options.input,
  });

  const parsed = options.schema.safeParse(response.result.output);
  if (parsed.success) {
    return {
      output: parsed.data,
      runId: response.runId,
      confidenceScore: response.result.confidenceScore,
      humanReviewRequired: response.requiresHumanReview,
      parseFailed: false,
    };
  }

  return {
    output: options.fallback(response.result.output),
    runId: response.runId,
    confidenceScore: Math.min(response.result.confidenceScore, 0.5),
    humanReviewRequired: true,
    parseFailed: true,
    reviewReason: "Agent output failed schema validation",
  };
}
