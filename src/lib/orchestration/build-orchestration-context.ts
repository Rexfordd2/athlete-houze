import { desc, eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  athleteGraphSnapshots,
  athletes,
  autopilotActions,
  orchestrationRuns,
  weeklyAutopilotReviews,
} from "@/db/schema";
import { checkAlumniImpactEligibility } from "@/lib/alumni/check-alumni-impact-eligibility";
import { buildAthleteContext } from "@/lib/athlete-graph/build-athlete-context";
import { computeMomentumScores } from "@/lib/athlete-graph/compute-momentum-scores";
import { getAthleteGraph } from "@/lib/athlete-graph/get-athlete-graph";
import { getReviewQueue } from "@/lib/reviews/get-review-queue";
import type { MissingDataFlag, OrchestrationContext } from "./types";

function startOfWeek(): Date {
  const d = new Date();
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function daysSince(date: Date | string | null | undefined): number {
  if (!date) return 999;
  const d = typeof date === "string" ? new Date(date) : date;
  return (Date.now() - d.getTime()) / (1000 * 60 * 60 * 24);
}

function buildMissingDataFlags(
  graph: Awaited<ReturnType<typeof buildAthleteContext>>,
  completedThisWeek: number,
): MissingDataFlag[] {
  const flags: MissingDataFlag[] = [];

  const latestAssessment = graph.performance.assessments[0];
  if (!latestAssessment || daysSince(latestAssessment.assessedAt) > 14) {
    flags.push("no_recent_performance_assessment");
  }

  const latestAsset = graph.content.assets[0];
  if (!latestAsset || daysSince(latestAsset.createdAt) > 7) {
    flags.push("no_recent_content_asset");
  }

  if (graph.recruiting.targets.length === 0) {
    flags.push("no_recruiting_targets");
  }

  if (graph.brandOpportunity.opportunityScores.length === 0) {
    flags.push("no_sponsor_readiness_data");
  }

  const latestRecovery = graph.performance.recoveryLogs[0];
  if (!latestRecovery || daysSince(latestRecovery.loggedAt) > 7) {
    flags.push("no_recent_recovery_log");
  }

  if (completedThisWeek === 0) {
    flags.push("no_completed_actions_this_week");
  }

  return flags;
}

function buildRiskFlags(
  reviewQueueLength: number,
  missingFlags: MissingDataFlag[],
  momentum: ReturnType<typeof computeMomentumScores>,
): string[] {
  const risks: string[] = [];

  if (reviewQueueLength > 0) {
    risks.push(`${reviewQueueLength} items pending parent/operator review`);
  }

  if (momentum.performance.status === "weak") {
    risks.push("Performance momentum is weak — training consistency at risk");
  }

  if (momentum.recruiting.status === "weak") {
    risks.push("Recruiting momentum is weak — outreach cadence may stall");
  }

  if (missingFlags.includes("no_recent_recovery_log")) {
    risks.push("No recent recovery log — injury/overload risk");
  }

  return risks;
}

function computeScoreDeltas(
  snapshots: Array<{
    performanceMomentum: number | null;
    contentMomentum: number | null;
    audienceMomentum: number | null;
    recruitingMomentum: number | null;
    opportunityMomentum: number | null;
  }>,
): Record<string, number> {
  if (snapshots.length < 2) {
    return {
      performance: 0,
      content: 0,
      audience: 0,
      recruiting: 0,
      opportunity: 0,
    };
  }

  const latest = snapshots[0]!;
  const previous = snapshots[1]!;

  return {
    performance: Math.round((latest.performanceMomentum ?? 0) - (previous.performanceMomentum ?? 0)),
    content: Math.round((latest.contentMomentum ?? 0) - (previous.contentMomentum ?? 0)),
    audience: Math.round((latest.audienceMomentum ?? 0) - (previous.audienceMomentum ?? 0)),
    recruiting: Math.round((latest.recruitingMomentum ?? 0) - (previous.recruitingMomentum ?? 0)),
    opportunity: Math.round((latest.opportunityMomentum ?? 0) - (previous.opportunityMomentum ?? 0)),
  };
}

export async function buildOrchestrationContext(
  db: DbClient,
  athleteId: string,
): Promise<OrchestrationContext> {
  const [athlete] = await db
    .select()
    .from(athletes)
    .where(eq(athletes.id, athleteId))
    .limit(1);

  if (!athlete) {
    throw new Error(`Athlete not found: ${athleteId}`);
  }

  const graphView = await getAthleteGraph(db, athleteId);
  const athleteGraph = graphView.context;
  const momentumScores = graphView.momentum;

  const [latestSnapshot] = await db
    .select({
      id: athleteGraphSnapshots.id,
      createdAt: athleteGraphSnapshots.createdAt,
      graphJson: athleteGraphSnapshots.graphJson,
    })
    .from(athleteGraphSnapshots)
    .where(eq(athleteGraphSnapshots.athleteId, athleteId))
    .orderBy(desc(athleteGraphSnapshots.createdAt))
    .limit(1);

  const recentSnapshots = await db
    .select({
      graphJson: athleteGraphSnapshots.graphJson,
      performanceMomentum: athleteGraphSnapshots.performanceMomentum,
      contentMomentum: athleteGraphSnapshots.contentMomentum,
      audienceMomentum: athleteGraphSnapshots.audienceMomentum,
      recruitingMomentum: athleteGraphSnapshots.recruitingMomentum,
      opportunityMomentum: athleteGraphSnapshots.opportunityMomentum,
      createdAt: athleteGraphSnapshots.createdAt,
    })
    .from(athleteGraphSnapshots)
    .where(eq(athleteGraphSnapshots.athleteId, athleteId))
    .orderBy(desc(athleteGraphSnapshots.createdAt))
    .limit(2);

  const scoreDeltas = computeScoreDeltas(recentSnapshots);

  const weekStart = startOfWeek();
  const allActions = await db
    .select()
    .from(autopilotActions)
    .where(eq(autopilotActions.athleteId, athleteId))
    .orderBy(desc(autopilotActions.createdAt));

  const currentActions = allActions.filter((a) => a.status !== "completed");
  const completedActions = allActions.filter((a) => a.status === "completed");
  const completedThisWeek = completedActions.filter(
    (a) => a.completedAt && a.completedAt >= weekStart,
  ).length;

  const reviewQueue = await getReviewQueue(db, athleteId);
  const missingDataFlags = buildMissingDataFlags(athleteGraph, completedThisWeek);
  const riskFlags = buildRiskFlags(
    reviewQueue.length,
    missingDataFlags,
    momentumScores,
  );

  const recentOrchestrationRuns = await db
    .select()
    .from(orchestrationRuns)
    .where(eq(orchestrationRuns.athleteId, athleteId))
    .orderBy(desc(orchestrationRuns.createdAt))
    .limit(5);

  const [recentWeeklyReview] = await db
    .select()
    .from(weeklyAutopilotReviews)
    .where(eq(weeklyAutopilotReviews.athleteId, athleteId))
    .orderBy(desc(weeklyAutopilotReviews.weekStart))
    .limit(1);

  const alumniImpactStatus = checkAlumniImpactEligibility(athleteGraph);

  return {
    athlete,
    athleteGraph,
    latestGraphSnapshot: latestSnapshot
      ? { id: latestSnapshot.id, createdAt: latestSnapshot.createdAt }
      : null,
    momentumScores,
    scoreDeltas,
    todayPlan: graphView.todayPlan,
    currentActions,
    completedActions,
    reviewQueue,
    recentAgentRuns: athleteGraph.agents.recentRuns.map((run) => ({
      id: run.id,
      agentId: run.agentId,
      createdAt: run.createdAt,
      approvalStatus: run.approvalStatus,
    })),
    recentOrchestrationRuns,
    recentWeeklyReview: recentWeeklyReview ?? null,
    alumniImpactStatus,
    riskFlags,
    missingDataFlags,
  };
}
