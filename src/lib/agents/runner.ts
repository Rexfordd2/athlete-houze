import { getAIProvider } from "@/lib/ai/provider";
import { validateAndRetry } from "@/lib/ai/structured-output";
import { computeMomentumScores } from "@/lib/athlete-graph/compute-momentum-scores";
import { agentRuns } from "@/db/schema";
import { getAgent } from "./registry";
import { loadAthleteGraphContext } from "./context";
import type { AgentContext, AgentId, AgentResult } from "./types";
import type { DbClient } from "@/db/client";

export interface RunAgentOptions {
  db: DbClient;
  athleteId: string;
  agentId: AgentId;
  input?: Record<string, unknown>;
  skipLogging?: boolean;
}

export interface RunAgentResponse<T = Record<string, unknown>> {
  runId?: string;
  agentId: AgentId;
  result: AgentResult<T>;
  requiresHumanReview: boolean;
}

export class AgentRunnerError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "invalid_agent"
      | "missing_athlete"
      | "provider_failure"
      | "validation_failure",
  ) {
    super(message);
    this.name = "AgentRunnerError";
  }
}

function buildInputContextSummary(
  graph: Awaited<ReturnType<typeof loadAthleteGraphContext>>,
): string {
  const momentum = computeMomentumScores(graph);
  return [
    graph.displayName,
    graph.archetype,
    `weaknesses: ${graph.weaknesses.slice(0, 2).join(", ")}`,
    `momentum P${momentum.performance.score} C${momentum.content.score} R${momentum.recruiting.score}`,
  ].join(" · ");
}

async function persistFailedRun(
  db: DbClient,
  values: {
    athleteId: string;
    agentId: string;
    inputJson: Record<string, unknown>;
    inputContextSummary?: string;
    errorMessage: string;
    providerName?: string;
    modelName?: string;
  },
): Promise<string | undefined> {
  const [row] = await db
    .insert(agentRuns)
    .values({
      athleteId: values.athleteId,
      agentId: values.agentId,
      inputJson: values.inputJson,
      outputJson: {},
      confidenceScore: 0,
      inputContextSummary: values.inputContextSummary,
      providerName: values.providerName,
      modelName: values.modelName,
      status: "failed",
      errorMessage: values.errorMessage,
      approvalStatus: "draft",
    })
    .returning({ id: agentRuns.id });
  return row?.id;
}

export async function runAgent<T = Record<string, unknown>>({
  db,
  athleteId,
  agentId,
  input = {},
  skipLogging = false,
}: RunAgentOptions): Promise<RunAgentResponse<T>> {
  let agent;
  try {
    agent = getAgent(agentId);
  } catch {
    throw new AgentRunnerError(`Unknown agent: ${agentId}`, "invalid_agent");
  }

  let graph: Awaited<ReturnType<typeof loadAthleteGraphContext>>;
  try {
    graph = await loadAthleteGraphContext(db, athleteId);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Athlete not found";
    if (!skipLogging) {
      await persistFailedRun(db, {
        athleteId,
        agentId,
        inputJson: { athleteId, ...input },
        errorMessage: message,
      });
    }
    throw new AgentRunnerError(message, "missing_athlete");
  }

  const ctx: AgentContext = { db, graph };
  const parsedInput = agent.inputSchema.parse({ athleteId, ...input });
  const inputContextSummary = buildInputContextSummary(graph);
  const provider = getAIProvider();

  let generation;
  try {
    const stubRun = await agent.run(parsedInput, ctx);
    generation = await validateAndRetry(provider, {
      prompt: agent.promptTemplate(parsedInput, graph),
      schema: agent.outputSchema,
      contextSummary: inputContextSummary,
      baseConfidence: stubRun.confidenceScore,
      fallback: async () => stubRun.output,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Provider failure";
    if (!skipLogging) {
      await persistFailedRun(db, {
        athleteId,
        agentId,
        inputJson: parsedInput as Record<string, unknown>,
        inputContextSummary,
        errorMessage: message,
        providerName: provider.providerName,
      });
    }
    const code = message.includes("validation") ? "validation_failure" : "provider_failure";
    throw new AgentRunnerError(message, code);
  }

  const validated = generation.output as T;
  const needsReview = agent.requiresHumanReview || generation.humanReviewRequired;
  const reviewReason = [
    agent.requiresHumanReview ? `${agent.name} output requires human review` : null,
    generation.reviewReason,
  ]
    .filter(Boolean)
    .join("; ");

  let runId: string | undefined;

  if (!skipLogging) {
    const [row] = await db
      .insert(agentRuns)
      .values({
        athleteId,
        agentId,
        inputJson: parsedInput as Record<string, unknown>,
        inputContextSummary,
        outputJson: validated as Record<string, unknown>,
        confidenceScore: generation.confidenceScore,
        requiresHumanReview: needsReview,
        humanReviewRequired: needsReview,
        reviewReason: needsReview ? reviewReason : undefined,
        approvalStatus: needsReview ? "needs_review" : "draft",
        providerName: generation.providerName,
        modelName: generation.modelName,
        status: "completed",
      })
      .returning({ id: agentRuns.id });
    runId = row?.id;
  }

  return {
    runId,
    agentId,
    result: {
      output: validated,
      confidenceScore: generation.confidenceScore,
      reasoning: generation.reviewReason,
    },
    requiresHumanReview: needsReview,
  };
}
