import { runAgent } from "@/lib/agents/runner";
import { runTypedAgent } from "@/lib/agents/run-typed-agent";
import { houzeGmOutputSchema as houzeGmAgentSchema } from "@/lib/agents/definitions/index";
import type {
  HouzeGmOutput,
  OrchestrationContext,
  RecommendedAction,
  SpecialistAgentSelection,
} from "./types";
import { houzeGmOutputSchema, ORCHESTRATION_ACTION_KEYS as ACTION_KEYS } from "./types";

export type SpecialistOutputMap = Record<
  string,
  {
    output: Record<string, unknown>;
    confidenceScore: number;
    runId?: string;
  }
>;

export async function runSpecialistAgents(
  db: Parameters<typeof runAgent>[0]["db"],
  athleteId: string,
  selections: SpecialistAgentSelection[],
): Promise<SpecialistOutputMap> {
  const outputs: SpecialistOutputMap = {};

  for (const selection of selections) {
    if (selection.agentId === "houze-gm") continue;

    const response = await runAgent({
      db,
      athleteId,
      agentId: selection.agentId,
    });

    outputs[selection.agentId] = {
      output: response.result.output as Record<string, unknown>,
      confidenceScore: response.result.confidenceScore,
      runId: response.runId,
    };
  }

  return outputs;
}

function buildRecommendedActions(
  ctx: OrchestrationContext,
  specialistOutputs: SpecialistOutputMap,
): RecommendedAction[] {
  const actions: RecommendedAction[] = [];
  const { momentumScores, missingDataFlags } = ctx;

  if (
    momentumScores.performance.status === "weak" ||
    missingDataFlags.includes("no_recent_performance_assessment")
  ) {
    const training = specialistOutputs["training-prescription"];
    actions.push({
      actionKey: ACTION_KEYS.trainingFocus,
      category: "training",
      priority: "high",
      title: (training?.output.trainingMission as string) ?? "GM training focus — separation work",
      description:
        (training?.output.trainingWhy as string) ??
        "Complete prescribed training focus to rebuild performance momentum",
      sourceAgentId: "training-prescription",
      reason: "Performance momentum needs focused training",
      humanReviewRequired: false,
      approvalStatus: "draft",
    });
  }

  if (
    momentumScores.content.status === "weak" ||
    missingDataFlags.includes("no_recent_content_asset")
  ) {
    const content = specialistOutputs["content-director"];
    actions.push({
      actionKey: ACTION_KEYS.contentProof,
      category: "content",
      priority: "high",
      title: (content?.output.captureTask as string) ?? "GM content proof capture",
      description:
        (content?.output.suggestedHook as string) ??
        "Capture proof-of-work content aligned with training",
      sourceAgentId: "content-director",
      reason: "Content momentum needs fresh proof asset",
      humanReviewRequired: true,
      approvalStatus: "needs_review",
    });
  }

  if (
    momentumScores.recruiting.status === "weak" ||
    missingDataFlags.includes("no_recruiting_targets")
  ) {
    const recruiting = specialistOutputs["recruiting-outreach"];
    actions.push({
      actionKey: ACTION_KEYS.recruitingTouchpoint,
      category: "recruiting",
      priority: "medium",
      title: "GM recruiting touchpoint",
      description:
        (recruiting?.output.recruitingMessageDraft as string) ??
        "Send school-fit coach outreach touchpoint",
      sourceAgentId: "recruiting-outreach",
      reason: "Recruiting momentum needs active coach touchpoint",
      humanReviewRequired: true,
      approvalStatus: "needs_review",
    });
  }

  if (momentumScores.opportunity.status === "weak" || ctx.alumniImpactStatus.status !== "unlocked") {
    const sponsor = specialistOutputs["sponsor-fit"];
    actions.push({
      actionKey: ACTION_KEYS.opportunityUnlock,
      category: "opportunity",
      priority: "medium",
      title: (sponsor?.output.sponsorReadinessStep as string) ?? "GM opportunity unlock step",
      description: ctx.alumniImpactStatus.unlockCondition,
      sourceAgentId: "sponsor-fit",
      reason: "Opportunity momentum needs unlock progress",
      humanReviewRequired: false,
      approvalStatus: "draft",
    });
  }

  if (ctx.reviewQueue.length > 0) {
    const parent = specialistOutputs["parent-confidence"];
    actions.push({
      actionKey: ACTION_KEYS.parentReview,
      category: "parent",
      priority: "medium",
      title: "GM parent review checkpoint",
      description:
        (parent?.output.parentSummary as string) ??
        "Review pending items with parent/operator",
      sourceAgentId: "parent-confidence",
      reason: `${ctx.reviewQueue.length} items pending review`,
      humanReviewRequired: true,
      approvalStatus: "needs_review",
    });
  }

  if (missingDataFlags.includes("no_recent_recovery_log")) {
    actions.push({
      actionKey: ACTION_KEYS.recoveryPriority,
      category: "recovery",
      priority: "high",
      title: "GM recovery priority — log session",
      description: "Complete mobility flow and hydration check after training load",
      sourceAgentId: "training-prescription",
      reason: "No recent recovery log — protect performance momentum",
      humanReviewRequired: false,
      approvalStatus: "draft",
    });
  }

  const existingKeys = new Set(ctx.currentActions.map((a) => a.actionKey));
  return actions.filter((a) => !existingKeys.has(a.actionKey));
}

function buildWins(ctx: OrchestrationContext): string[] {
  const wins: string[] = [];
  const { momentumScores, completedActions } = ctx;

  if (momentumScores.performance.status === "strong" || momentumScores.performance.status === "elite") {
    wins.push(`Performance momentum at ${momentumScores.performance.score}/100`);
  }
  if (momentumScores.content.status === "strong" || momentumScores.content.status === "elite") {
    wins.push(`Content momentum at ${momentumScores.content.score}/100`);
  }
  if (completedActions.length > 0) {
    wins.push(`${completedActions.length} autopilot actions completed`);
  }
  if (ctx.alumniImpactStatus.status === "eligible" || ctx.alumniImpactStatus.status === "unlocked") {
    wins.push(`Alumni impact status: ${ctx.alumniImpactStatus.status}`);
  }

  return wins.length > 0 ? wins : ["Consistent engagement with autopilot system"];
}

export async function synthesizeHouzeGmOutput(
  db: Parameters<typeof runAgent>[0]["db"],
  athleteId: string,
  ctx: OrchestrationContext,
  selections: SpecialistAgentSelection[],
  specialistOutputs: SpecialistOutputMap,
): Promise<HouzeGmOutput> {
  const gmRun = await runTypedAgent({
    db,
    athleteId,
    agentId: "houze-gm",
    schema: houzeGmAgentSchema,
    fallback: () => ({
      orchestrationSummary: `Weekly orchestration for ${ctx.athleteGraph.displayName}`,
      priorityOrder: selections
        .filter((s) => s.agentId !== "houze-gm")
        .map((s) => s.agentId),
    }),
  });

  const topPriorities =
    gmRun.output.priorityOrder.length > 0
      ? gmRun.output.priorityOrder
      : selections.filter((s) => s.agentId !== "houze-gm").map((s) => s.agentId);

  const recommendedActions = buildRecommendedActions(ctx, specialistOutputs);
  const wins = buildWins(ctx);
  const risks = ctx.riskFlags.length > 0 ? ctx.riskFlags : ["No critical risks flagged"];

  const parentOutput = specialistOutputs["parent-confidence"];
  const parentSummary =
    (parentOutput?.output.parentSummary as string) ??
    ctx.todayPlan?.parentSummary ??
    `${ctx.athleteGraph.displayName} is progressing across training, content, and recruiting. Review weekly summary for details.`;

  const output: HouzeGmOutput = {
    headline: `AI Growth Staff — ${ctx.athleteGraph.displayName}`,
    executiveSummary: gmRun.output.orchestrationSummary,
    topPriorities,
    selectedSpecialists: selections.map((s) => ({
      agentId: s.agentId,
      reason: s.reason,
    })),
    recommendedActions,
    risks,
    wins,
    parentSummary,
    operatorNotes: [
      `Orchestration run selected ${selections.length - 1} specialists.`,
      ctx.reviewQueue.length > 0
        ? `${ctx.reviewQueue.length} review queue items need attention.`
        : "Review queue clear.",
      ctx.missingDataFlags.length > 0
        ? `Missing data: ${ctx.missingDataFlags.join(", ")}`
        : "All core data signals present.",
    ].join(" "),
    opportunityUnlocks: [
      ctx.alumniImpactStatus.unlockCondition,
      ctx.athleteGraph.topOpportunityUnlock ?? "Evaluate sponsor readiness categories",
    ].filter(Boolean),
    humanReviewRequired:
      ctx.reviewQueue.length > 0 ||
      recommendedActions.some((a) => a.humanReviewRequired),
  };

  return houzeGmOutputSchema.parse(output);
}

export {
  runSpecialistAgents as runSelectedSpecialists,
  synthesizeHouzeGmOutput as buildHouzeGmOutput,
};
