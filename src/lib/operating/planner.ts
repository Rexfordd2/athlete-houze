import { z } from "zod";
import type { AIProvider } from "@/lib/ai/types";
import { validateAndRetry } from "@/lib/ai/structured-output";
import { taskRequiresHumanReview } from "./policy";
import { redactErrorMessage } from "./redact";
import type { OperatingPlan } from "./types";

export const operatingPlanSchema = z.object({
  summary: z.string().min(1).max(500),
  steps: z.array(z.string().min(1).max(200)).min(1).max(8),
  proposedAction: z.string().min(1).max(500),
  nextAction: z.string().max(300).nullable(),
});

export type PlanOutcome = {
  plan: OperatingPlan;
  providerName: string;
  humanReviewRequired: boolean;
  executed: false;
  fallback: boolean;
  reviewReason?: string;
};

const DETERMINISTIC_PLAN: OperatingPlan = {
  summary: "Deterministic fallback plan. No external action was taken.",
  steps: ["Review the objective with the athlete before any external action."],
  proposedAction: "Prepare a proposal only.",
  nextAction: "Wait for authorization.",
};

/**
 * Planning is not execution. The returned object cannot commit a side effect.
 */
export async function planObjective(input: {
  provider: AIProvider;
  objective: string;
  taskType: string;
  maxTotalTokens?: number;
}): Promise<PlanOutcome> {
  const reviewForType = taskRequiresHumanReview(input.taskType);
  try {
    const result = await validateAndRetry(input.provider, {
      prompt: [
        `Objective: ${input.objective}`,
        `Task type: ${input.taskType}`,
        "Return a proposal only. Do not claim an action was sent or committed.",
      ].join("\n"),
      schema: operatingPlanSchema,
      contextSummary: "Planning only",
    });
    const tokens = result.usage?.totalTokens ?? 0;
    const overBudget =
      input.maxTotalTokens !== undefined && tokens > input.maxTotalTokens;
    const humanReviewRequired =
      reviewForType || result.humanReviewRequired || overBudget;
    return {
      plan: result.output,
      providerName: result.providerName,
      humanReviewRequired,
      executed: false,
      fallback: false,
      reviewReason: overBudget
        ? "Provider token budget exceeded"
        : result.reviewReason,
    };
  } catch (error) {
    return {
      plan: DETERMINISTIC_PLAN,
      providerName: "fallback",
      humanReviewRequired: true,
      executed: false,
      fallback: true,
      reviewReason: redactErrorMessage(error),
    };
  }
}
