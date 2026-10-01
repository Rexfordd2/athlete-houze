import { and, eq } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import { weeklyAutopilotReviews } from "@/db/schema";
import type { OrchestrationContext, WeeklyReviewOutput } from "./types";

function startOfWeek(): Date {
  const d = new Date();
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfWeek(): Date {
  const start = startOfWeek();
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return end;
}

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function buildWeeklyReviewOutput(
  ctx: OrchestrationContext,
  gmOutput: {
    headline: string;
    executiveSummary: string;
    wins: string[];
    risks: string[];
    parentSummary: string;
    operatorNotes: string;
    topPriorities: string[];
    recommendedActions: WeeklyReviewOutput["recommendedActions"];
    opportunityUnlocks: string[];
  },
): WeeklyReviewOutput {
  const { momentumScores, athleteGraph, alumniImpactStatus } = ctx;

  return {
    headline: gmOutput.headline,
    summary: gmOutput.executiveSummary,
    performanceSummary: {
      score: momentumScores.performance.score,
      status: momentumScores.performance.status,
      explanation: momentumScores.performance.explanation,
      nextBestAction: momentumScores.performance.nextBestAction,
      improved: momentumScores.performance.score >= 60,
      stalled: momentumScores.performance.status === "weak",
    },
    contentSummary: {
      score: momentumScores.content.score,
      status: momentumScores.content.status,
      assetCount: athleteGraph.content.assets.length,
      postCount: athleteGraph.content.posts.length,
      improved: momentumScores.content.score >= 60,
      stalled: momentumScores.content.status === "weak",
    },
    recruitingSummary: {
      score: momentumScores.recruiting.score,
      status: momentumScores.recruiting.status,
      targetCount: athleteGraph.recruiting.targets.length,
      outreachCount: athleteGraph.recruiting.outreach.length,
      improved: momentumScores.recruiting.score >= 60,
      stalled: momentumScores.recruiting.status === "weak",
    },
    opportunitySummary: {
      score: momentumScores.opportunity.score,
      status: momentumScores.opportunity.status,
      alumniStatus: alumniImpactStatus.status,
      unlockCondition: alumniImpactStatus.unlockCondition,
      opportunityUnlocks: gmOutput.opportunityUnlocks,
    },
    parentSummary: gmOutput.parentSummary,
    operatorNotes: gmOutput.operatorNotes,
    wins: gmOutput.wins,
    risks: gmOutput.risks,
    nextWeekPriorities: gmOutput.topPriorities.slice(0, 3),
    recommendedActions: gmOutput.recommendedActions,
    humanReviewRequired: true,
  };
}

export async function generateWeeklyAutopilotReview(
  db: DbExecutor,
  athleteId: string,
  orchestrationRunId: string | null,
  ctx: OrchestrationContext,
  gmOutput: Parameters<typeof buildWeeklyReviewOutput>[1],
): Promise<{ reviewId: string; created: boolean; skipped: boolean }> {
  const weekStart = startOfWeek();
  const weekEnd = endOfWeek();
  const reviewOutput = buildWeeklyReviewOutput(ctx, gmOutput);

  const [existing] = await db
    .select()
    .from(weeklyAutopilotReviews)
    .where(
      and(
        eq(weeklyAutopilotReviews.athleteId, athleteId),
        eq(weeklyAutopilotReviews.weekStart, formatDate(weekStart)),
      ),
    )
    .limit(1);

  if (existing?.approvalStatus === "approved") {
    return { reviewId: existing.id, created: false, skipped: true };
  }

  if (existing) {
    const [updated] = await db
      .update(weeklyAutopilotReviews)
      .set({
        orchestrationRunId,
        weekEnd: formatDate(weekEnd),
        headline: reviewOutput.headline,
        summary: reviewOutput.summary,
        performanceSummary: reviewOutput.performanceSummary,
        contentSummary: reviewOutput.contentSummary,
        recruitingSummary: reviewOutput.recruitingSummary,
        opportunitySummary: reviewOutput.opportunitySummary,
        parentSummary: reviewOutput.parentSummary,
        operatorNotes: reviewOutput.operatorNotes,
        risks: reviewOutput.risks,
        wins: reviewOutput.wins,
        nextWeekPriorities: reviewOutput.nextWeekPriorities,
        recommendedActions: reviewOutput.recommendedActions,
        humanReviewRequired: reviewOutput.humanReviewRequired,
        approvalStatus: "needs_review",
        updatedAt: new Date(),
      })
      .where(eq(weeklyAutopilotReviews.id, existing.id))
      .returning({ id: weeklyAutopilotReviews.id });

    return { reviewId: updated!.id, created: false, skipped: false };
  }

  const [created] = await db
    .insert(weeklyAutopilotReviews)
    .values({
      athleteId,
      orchestrationRunId,
      weekStart: formatDate(weekStart),
      weekEnd: formatDate(weekEnd),
      headline: reviewOutput.headline,
      summary: reviewOutput.summary,
      performanceSummary: reviewOutput.performanceSummary,
      contentSummary: reviewOutput.contentSummary,
      recruitingSummary: reviewOutput.recruitingSummary,
      opportunitySummary: reviewOutput.opportunitySummary,
      parentSummary: reviewOutput.parentSummary,
      operatorNotes: reviewOutput.operatorNotes,
      risks: reviewOutput.risks,
      wins: reviewOutput.wins,
      nextWeekPriorities: reviewOutput.nextWeekPriorities,
      recommendedActions: reviewOutput.recommendedActions,
      humanReviewRequired: reviewOutput.humanReviewRequired,
      approvalStatus: "needs_review",
    })
    .onConflictDoNothing({
      target: [weeklyAutopilotReviews.athleteId, weeklyAutopilotReviews.weekStart],
    })
    .returning({ id: weeklyAutopilotReviews.id });

  if (created) {
    return { reviewId: created.id, created: true, skipped: false };
  }

  const [conflict] = await db
    .select({ id: weeklyAutopilotReviews.id, approvalStatus: weeklyAutopilotReviews.approvalStatus })
    .from(weeklyAutopilotReviews)
    .where(
      and(
        eq(weeklyAutopilotReviews.athleteId, athleteId),
        eq(weeklyAutopilotReviews.weekStart, formatDate(weekStart)),
      ),
    )
    .limit(1);

  if (conflict?.approvalStatus === "approved") {
    return { reviewId: conflict.id, created: false, skipped: true };
  }

  return { reviewId: conflict!.id, created: false, skipped: false };
}
