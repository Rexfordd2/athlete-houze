import { desc, eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  athleteGraphSnapshots,
  athletes,
  autopilotActions,
  orchestrationRuns,
  passportProofCards,
  weeklyAutopilotReviews,
} from "@/db/schema";
import { checkAlumniImpactEligibility } from "@/lib/alumni/check-alumni-impact-eligibility";
import { getAthleteGraph } from "@/lib/athlete-graph/get-athlete-graph";
import { getReviewQueue } from "@/lib/reviews/get-review-queue";
import { resolveCurrentSchoolName } from "./resolve-current-school";
import type { MissingDataFlag, PassportContext } from "./types";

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
    performance: Math.round(
      (latest.performanceMomentum ?? 0) - (previous.performanceMomentum ?? 0),
    ),
    content: Math.round(
      (latest.contentMomentum ?? 0) - (previous.contentMomentum ?? 0),
    ),
    audience: Math.round(
      (latest.audienceMomentum ?? 0) - (previous.audienceMomentum ?? 0),
    ),
    recruiting: Math.round(
      (latest.recruitingMomentum ?? 0) - (previous.recruitingMomentum ?? 0),
    ),
    opportunity: Math.round(
      (latest.opportunityMomentum ?? 0) - (previous.opportunityMomentum ?? 0),
    ),
  };
}

function buildMissingDataFlags(
  graph: Awaited<ReturnType<typeof getAthleteGraph>>["context"],
  completedThisWeek: number,
  hasWeeklyReview: boolean,
  hasSnapshot: boolean,
): MissingDataFlag[] {
  const flags: MissingDataFlag[] = [];

  const latestAssessment = graph.performance.assessments[0];
  if (
    !latestAssessment ||
    (Date.now() - new Date(latestAssessment.assessedAt).getTime()) /
      (1000 * 60 * 60 * 24) >
      14
  ) {
    flags.push("no_recent_performance_assessment");
  }

  const latestAsset = graph.content.assets[0];
  if (
    !latestAsset ||
    (Date.now() - new Date(latestAsset.createdAt).getTime()) /
      (1000 * 60 * 60 * 24) >
      7
  ) {
    flags.push("no_recent_content_asset");
  }

  if (graph.recruiting.targets.length === 0) {
    flags.push("no_recruiting_targets");
  }

  if (graph.brandOpportunity.opportunityScores.length === 0) {
    flags.push("no_sponsor_readiness_data");
  }

  const latestRecovery = graph.performance.recoveryLogs[0];
  if (
    !latestRecovery ||
    (Date.now() - new Date(latestRecovery.loggedAt).getTime()) /
      (1000 * 60 * 60 * 24) >
      7
  ) {
    flags.push("no_recent_recovery_log");
  }

  if (completedThisWeek === 0) {
    flags.push("no_completed_actions_this_week");
  }

  if (!hasWeeklyReview) {
    flags.push("no_weekly_review");
  }

  if (!hasSnapshot) {
    flags.push("no_graph_snapshot");
  }

  if (!graph.profile?.brandLane) {
    flags.push("no_brand_profile");
  }

  return flags;
}

/**
 * Read-only passport context builder — no mutations.
 */
export async function buildPassportContext(
  db: DbClient,
  athleteId: string,
): Promise<PassportContext> {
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
    })
    .from(athleteGraphSnapshots)
    .where(eq(athleteGraphSnapshots.athleteId, athleteId))
    .orderBy(desc(athleteGraphSnapshots.createdAt))
    .limit(1);

  const recentSnapshots = await db
    .select({
      performanceMomentum: athleteGraphSnapshots.performanceMomentum,
      contentMomentum: athleteGraphSnapshots.contentMomentum,
      audienceMomentum: athleteGraphSnapshots.audienceMomentum,
      recruitingMomentum: athleteGraphSnapshots.recruitingMomentum,
      opportunityMomentum: athleteGraphSnapshots.opportunityMomentum,
    })
    .from(athleteGraphSnapshots)
    .where(eq(athleteGraphSnapshots.athleteId, athleteId))
    .orderBy(desc(athleteGraphSnapshots.createdAt))
    .limit(2);

  const scoreDeltas = computeScoreDeltas(recentSnapshots);

  const weekStart = new Date();
  const day = weekStart.getDay();
  const diff = weekStart.getDate() - day + (day === 0 ? -6 : 1);
  weekStart.setDate(diff);
  weekStart.setHours(0, 0, 0, 0);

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

  const [recentWeeklyReview] = await db
    .select()
    .from(weeklyAutopilotReviews)
    .where(eq(weeklyAutopilotReviews.athleteId, athleteId))
    .orderBy(desc(weeklyAutopilotReviews.weekStart))
    .limit(1);

  const [recentOrchestrationRun] = await db
    .select()
    .from(orchestrationRuns)
    .where(eq(orchestrationRuns.athleteId, athleteId))
    .orderBy(desc(orchestrationRuns.createdAt))
    .limit(1);

  const proofCards = await db
    .select()
    .from(passportProofCards)
    .where(eq(passportProofCards.athleteId, athleteId))
    .orderBy(desc(passportProofCards.createdAt));

  const currentSchoolName = await resolveCurrentSchoolName(db, athlete.teamId);

  const reviewQueue = await getReviewQueue(db, athleteId);
  const alumniImpactStatus = checkAlumniImpactEligibility(athleteGraph);
  const hasWeeklyReview =
    !!recentWeeklyReview ||
    athleteGraph.reports.weeklyReports.length > 0 ||
    athleteGraph.plans.recentPlans.some((plan) => {
      const planDate =
        plan.planDate instanceof Date ? plan.planDate : new Date(plan.planDate);
      return Number.isFinite(planDate.getTime()) && planDate >= weekStart;
    });
  const missingDataFlags = buildMissingDataFlags(
    athleteGraph,
    completedThisWeek,
    hasWeeklyReview,
    !!latestSnapshot,
  );

  return {
    athlete,
    currentSchoolName,
    athleteGraph,
    latestGraphSnapshot: latestSnapshot ?? null,
    momentumScores,
    scoreDeltas,
    currentActions,
    completedActions,
    recentWeeklyReview: recentWeeklyReview ?? null,
    recentOrchestrationRun: recentOrchestrationRun ?? null,
    proofCards,
    alumniImpactStatus,
    reviewQueue,
    contentAssets: athleteGraph.content.assets,
    trainingRecords: athleteGraph.performance.trainingSessions,
    performanceAssessments: athleteGraph.performance.assessments,
    recruitingTargets: athleteGraph.recruiting.targets,
    sponsorReadiness: athleteGraph.brandOpportunity.opportunityScores,
    missingDataFlags,
  };
}
