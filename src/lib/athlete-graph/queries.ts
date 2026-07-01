import type { DbClient } from "@/db/client";
import { getAthleteGraph } from "./get-athlete-graph";

/** @deprecated Use getAthleteGraph instead */
export async function getDashboardData(db: DbClient, athleteId: string) {
  const graph = await getAthleteGraph(db, athleteId);
  const { context, momentum, todayPlan, planHistory } = graph;

  return {
    athlete: context.athlete,
    profile: context.profile,
    brand: context.brand,
    snapshot: graph.latestSnapshotAt
      ? { createdAt: graph.latestSnapshotAt }
      : null,
    momentum,
    latestPlan: todayPlan ?? undefined,
    planHistory,
    runs: context.agents.recentRuns,
    targets: context.recruiting.targets.map((t) => ({
      schoolName: t.schoolName,
      fitScore: t.fitScore,
      priority: t.priority,
      status: t.status,
    })),
    opportunities: context.brandOpportunity.opportunityScores.map((o) => ({
      categoryName: o.categoryName,
      readinessScore: o.readinessScore,
      unlockCondition: o.unlockCondition,
      status: o.status,
    })),
    social: context.content.metrics[0] ?? null,
    weeklyReport: context.reports.weeklyReports[0] ?? null,
    context,
  };
}

export async function getProfileData(db: DbClient, athleteId: string) {
  const dashboard = await getDashboardData(db, athleteId);
  const { context } = dashboard;

  return {
    ...dashboard,
    campaigns: context.brandOpportunity.campaigns,
    deliverables: context.brandOpportunity.deliverables,
    sessions: context.performance.trainingSessions,
    gamespeedScores: context.performance.gamespeedScores,
  };
}

export { getAthleteGraph } from "./get-athlete-graph";
