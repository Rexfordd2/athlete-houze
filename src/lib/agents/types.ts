import type { DbClient } from "@/db/client";
import type { AthleteGraphContext } from "@/lib/athlete-graph/types";

export type { AthleteGraphContext } from "@/lib/athlete-graph/types";

export const AGENT_IDS = [
  "houze-gm",
  "performance-diagnosis",
  "training-prescription",
  "play-style-identity",
  "school-fit-scout",
  "recruiting-outreach",
  "content-director",
  "editing-agent",
  "growth-agent",
  "sponsor-fit",
  "nil-deal-operator",
  "alumni-impact",
  "parent-confidence",
] as const;

export type AgentId = (typeof AGENT_IDS)[number];

export interface AgentContext {
  db: DbClient;
  graph: AthleteGraphContext;
}

export interface AgentResult<TOutput> {
  output: TOutput;
  confidenceScore: number;
  reasoning?: string;
}

export interface AgentDefinition<TInput = Record<string, unknown>, TOutput = Record<string, unknown>> {
  id: AgentId;
  name: string;
  purpose: string;
  requiredInputs: readonly string[];
  expectedOutputs: readonly string[];
  inputSchema: import("zod").ZodType<TInput>;
  outputSchema: import("zod").ZodType<TOutput>;
  promptTemplate: (input: TInput, graph: AthleteGraphContext) => string;
  run: (input: TInput, ctx: AgentContext) => Promise<AgentResult<TOutput>>;
  requiresHumanReview: boolean;
}
