import type { PassportContext, ReadinessBreakdown } from "./types";

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function scoreFromMomentum(status: string, score: number): number {
  const statusBonus: Record<string, number> = {
    weak: 0,
    building: 15,
    strong: 30,
    elite: 40,
  };
  return clampScore(score * 0.6 + (statusBonus[status] ?? 0));
}

export function computePassportReadiness(ctx: PassportContext): ReadinessBreakdown {
  const { athleteGraph, momentumScores, proofCards, missingDataFlags, reviewQueue } =
    ctx;

  const profileFields = [
    athleteGraph.displayName,
    athleteGraph.archetype,
    athleteGraph.brandLane,
    athleteGraph.strengths.length > 0,
    athleteGraph.weaknesses.length > 0,
    athleteGraph.goals.length > 0,
  ];
  const profileCompleteness = clampScore(
    (profileFields.filter(Boolean).length / profileFields.length) * 100 -
      missingDataFlags.length * 5,
  );

  const performanceProof = clampScore(
    scoreFromMomentum(
      momentumScores.performance.status,
      momentumScores.performance.score,
    ) +
      (ctx.performanceAssessments.length > 0 ? 15 : 0) +
      proofCards.filter((c) => c.proofType === "performance").length * 5,
  );

  const contentProof = clampScore(
    scoreFromMomentum(momentumScores.content.status, momentumScores.content.score) +
      (ctx.contentAssets.length > 0 ? 15 : 0) +
      proofCards.filter((c) => c.proofType === "content").length * 5,
  );

  const recruitingReadiness = clampScore(
    scoreFromMomentum(
      momentumScores.recruiting.status,
      momentumScores.recruiting.score,
    ) + (ctx.recruitingTargets.length > 0 ? 20 : 0),
  );

  const sponsorReadiness = clampScore(
    scoreFromMomentum(
      momentumScores.opportunity.status,
      momentumScores.opportunity.score,
    ) + (ctx.sponsorReadiness.length > 0 ? 20 : 0),
  );

  const pendingPublicationReviews = reviewQueue.filter(
    (item) => item.humanReviewRequired && item.type !== "agent_run",
  );

  const reviewReadiness = clampScore(
    100 -
      pendingPublicationReviews.length * 15 -
      (missingDataFlags.includes("no_weekly_review") ? 20 : 0),
  );

  const overallScore = clampScore(
    profileCompleteness * 0.2 +
      performanceProof * 0.2 +
      contentProof * 0.15 +
      recruitingReadiness * 0.15 +
      sponsorReadiness * 0.15 +
      reviewReadiness * 0.15,
  );

  const missingItems = missingDataFlags.map((flag) => {
    const labels: Record<string, string> = {
      no_recent_performance_assessment: "Recent performance assessment needed",
      no_recent_content_asset: "Recent content asset needed",
      no_recruiting_targets: "Recruiting targets not set",
      no_sponsor_readiness_data: "Sponsor readiness data missing",
      no_recent_recovery_log: "Recovery log needed",
      no_completed_actions_this_week: "No completed actions this week",
      no_weekly_review: "Weekly review not generated",
      no_graph_snapshot: "Athlete graph snapshot missing",
      no_brand_profile: "Brand profile incomplete",
    };
    return labels[flag] ?? flag;
  });

  const nextBestActions: string[] = [];
  if (missingDataFlags.includes("no_recent_performance_assessment")) {
    nextBestActions.push("Complete a performance assessment");
  }
  if (missingDataFlags.includes("no_recent_content_asset")) {
    nextBestActions.push("Capture and upload training content");
  }
  if (missingDataFlags.includes("no_recruiting_targets")) {
    nextBestActions.push("Add recruiting target schools");
  }
  if (ctx.completedActions.length === 0) {
    nextBestActions.push("Complete at least one autopilot action");
  }
  if (proofCards.length < 3) {
    nextBestActions.push("Generate momentum proof cards");
  }
  if (pendingPublicationReviews.length > 0) {
    nextBestActions.push("Clear pending parent/operator review items");
  }

  return {
    overallScore,
    profileCompleteness,
    performanceProof,
    contentProof,
    recruitingReadiness,
    sponsorReadiness,
    reviewReadiness,
    missingItems,
    nextBestActions: nextBestActions.slice(0, 5),
  };
}
