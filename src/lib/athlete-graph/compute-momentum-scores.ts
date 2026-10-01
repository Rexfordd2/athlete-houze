import type {
  AthleteGraphContext,
  MomentumScore,
  MomentumScores,
  MomentumStatus,
} from "./types";

function clamp(n: number, min = 0, max = 100) {
  return Math.min(max, Math.max(min, Math.round(n)));
}

function statusFromScore(score: number): MomentumStatus {
  if (score >= 80) return "elite";
  if (score >= 60) return "strong";
  if (score >= 40) return "building";
  return "weak";
}

function buildScore(
  score: number,
  explanation: string,
  topSignals: string[],
  nextBestAction: string,
): MomentumScore {
  const clamped = clamp(score);
  return {
    score: clamped,
    status: statusFromScore(clamped),
    explanation,
    topSignals,
    nextBestAction,
  };
}

function daysSince(date: Date | string | null | undefined): number {
  if (!date) return 999;
  const d = typeof date === "string" ? new Date(date) : date;
  return (Date.now() - d.getTime()) / (1000 * 60 * 60 * 24);
}

function computePerformanceMomentum(ctx: AthleteGraphContext): MomentumScore {
  const { performance } = ctx;
  const scores = performance.gamespeedScores;
  const sessions = performance.trainingSessions;
  const recovery = performance.recoveryLogs;
  const assessment = performance.assessments[0];

  const trend =
    scores.length >= 2 ? scores[0]!.overallScore - scores[1]!.overallScore : 0;
  const sessionCompletion =
    sessions.length > 0
      ? (sessions.filter((s) => s.completed).length / sessions.length) * 100
      : 40;
  const recentSessions = sessions.filter((s) => daysSince(s.scheduledAt) <= 14);
  const recoveryConsistency =
    recovery.filter((r) => daysSince(r.loggedAt) <= 14).length >= 2 ? 15 : 0;
  const assessmentRecency =
    assessment && daysSince(assessment.assessedAt) <= 7 ? 10 : 0;
  const separationTrend =
    scores.length >= 2 && scores[0]!.separationScore != null
      ? (scores[0]!.separationScore! - (scores[1]!.separationScore ?? 0)) * 2
      : 0;

  const base = scores[0]?.overallScore ?? 65;
  const score =
    base * 0.55 +
    sessionCompletion * 0.25 +
    trend * 4 +
    recoveryConsistency +
    assessmentRecency +
    separationTrend;

  const signals: string[] = [];
  if (scores[0]) signals.push(`GameSpeed overall ${scores[0].overallScore}`);
  if (recentSessions.length > 0) {
    signals.push(
      `${recentSessions.filter((s) => s.completed).length}/${recentSessions.length} sessions completed (14d)`,
    );
  }
  if (recovery.length > 0) signals.push(`${recovery.length} recovery logs on file`);
  if (assessment) signals.push(`Latest assessment ${Math.round(assessment.score ?? 0)}/100`);

  return buildScore(
    score,
    "Blends GameSpeed trend, training completion, assessment recency, and recovery consistency.",
    signals.slice(0, 4),
    sessions.find((s) => !s.completed)
      ? `Complete today's session: ${sessions.find((s) => !s.completed)!.focus}`
      : "Schedule a separation-focused route session this week",
  );
}

function computeContentMomentum(ctx: AthleteGraphContext): MomentumScore {
  const { content } = ctx;
  const posted = content.posts.filter((p) => p.status === "posted");
  const readyAssets = content.assets.filter(
    (a) => a.status === "ready" || a.status === "published",
  );
  const drafts = content.posts.filter((p) => p.status === "draft");
  const recentPosts = posted.filter((p) => daysSince(p.postedAt) <= 14);
  const posts30 = content.metrics[0]?.postsLast30Days ?? posted.length;

  const score =
    posted.length * 8 +
    readyAssets.length * 6 +
    recentPosts.length * 10 +
    posts30 * 3 -
    drafts.length * 2;

  const signals: string[] = [];
  if (posted.length > 0) signals.push(`${posted.length} posts published`);
  if (readyAssets.length > 0) signals.push(`${readyAssets.length} assets ready to ship`);
  if (drafts.length > 0) signals.push(`${drafts.length} drafts waiting`);
  if (content.metrics[0]) signals.push(`${posts30} posts in last 30 days`);

  return buildScore(
    score,
    "Weights published posts, ready assets, posting recency, and 30-day volume.",
    signals.slice(0, 4),
    drafts[0]
      ? `Publish draft: "${drafts[0].hook ?? drafts[0].caption?.slice(0, 40) ?? "untitled"}"`
      : "Capture one training reel tied to today's workout",
  );
}

function computeAudienceMomentum(ctx: AthleteGraphContext): MomentumScore {
  const metrics = ctx.content.metrics;
  const latest = metrics[0];
  const prior = metrics[1];

  const followerGrowth =
    latest && prior
      ? ((latest.followers - prior.followers) / Math.max(prior.followers, 1)) * 100
      : 0;
  const engagement = latest?.engagementRate ?? 0;
  const followerBase = Math.min((latest?.followers ?? 0) / 40, 40);

  const score = followerBase + followerGrowth * 3 + engagement * 8;

  const signals: string[] = [];
  if (latest) signals.push(`${latest.followers.toLocaleString()} followers`);
  if (followerGrowth > 0) signals.push(`+${followerGrowth.toFixed(1)}% follower growth`);
  if (engagement > 0) signals.push(`${engagement.toFixed(1)}% engagement rate`);
  if (metrics.length >= 3) signals.push(`${metrics.length} metric snapshots tracked`);

  return buildScore(
    score,
    "Combines follower base, growth rate, and engagement from social metrics.",
    signals.slice(0, 4),
    "Post a hook-first reel and reply to recruiting comments within 24h",
  );
}

function computeRecruitingMomentum(ctx: AthleteGraphContext): MomentumScore {
  const { recruiting } = ctx;
  const targets = recruiting.targets;
  const outreach = recruiting.outreach;

  const avgFit =
    targets.length > 0
      ? targets.reduce((sum, t) => sum + t.fitScore, 0) / targets.length
      : 0;
  const sent = outreach.filter((o) => o.status === "sent").length;
  const drafts = outreach.filter((o) => o.status === "draft").length;
  const replies = outreach.filter((o) => o.status === "replied").length;
  const highPriority = targets.filter((t) => t.priority === "high").length;

  const score =
    avgFit * 0.5 + targets.length * 4 + sent * 12 + replies * 15 + highPriority * 5;

  const signals: string[] = [];
  if (targets.length > 0) signals.push(`${targets.length} target schools`);
  if (avgFit > 0) signals.push(`Avg fit score ${Math.round(avgFit)}`);
  if (sent > 0) signals.push(`${sent} outreach messages sent`);
  if (drafts > 0) signals.push(`${drafts} drafts ready for review`);

  const topSchool = ctx.topRecruitingTarget?.schoolName ?? targets[0]?.schoolName;

  return buildScore(
    score,
    "Reflects target breadth, fit scores, outreach activity, and coach replies.",
    signals.slice(0, 4),
    drafts > 0
      ? `Review and send outreach draft to ${topSchool ?? "top target"}`
      : `Add film link and send follow-up to ${topSchool ?? "a spread-offense target"}`,
  );
}

function computeOpportunityMomentum(ctx: AthleteGraphContext): MomentumScore {
  const { brandOpportunity } = ctx;
  const opportunities = brandOpportunity.opportunityScores;
  const campaigns = brandOpportunity.campaigns;
  const deliverables = brandOpportunity.deliverables;
  const approvals = brandOpportunity.approvals;
  const credits = brandOpportunity.alumniCredits;

  const avgReadiness =
    opportunities.length > 0
      ? opportunities.reduce((sum, o) => sum + o.readinessScore, 0) / opportunities.length
      : 0;
  const inProgress = opportunities.filter((o) => o.status === "in_progress").length;
  const completedDeliverables = deliverables.filter((d) => d.status === "completed").length;
  const pendingApprovals = approvals.filter((a) => a.status === "pending").length;
  const activeCampaigns = campaigns.filter((c) => c.status !== "cancelled").length;

  const score =
    avgReadiness * 0.65 +
    inProgress * 8 +
    completedDeliverables * 10 +
    activeCampaigns * 5 +
    credits.length * 4 -
    pendingApprovals * 3;

  const signals: string[] = [];
  if (avgReadiness > 0) signals.push(`Avg sponsor readiness ${Math.round(avgReadiness)}`);
  if (inProgress > 0) signals.push(`${inProgress} categories in progress`);
  if (activeCampaigns > 0) signals.push(`${activeCampaigns} campaign(s) active`);
  if (credits.length > 0) signals.push(`${credits.length} alumni impact credit(s)`);

  const unlock = [...opportunities].sort(
    (a, b) => a.readinessScore - b.readinessScore,
  )[0]?.unlockCondition;

  return buildScore(
    score,
    "Tracks sponsor readiness, campaign progress, deliverables, and alumni credits.",
    signals.slice(0, 4),
    unlock ?? "Complete next sponsor unlock condition from opportunity scores",
  );
}

/** Pure calculator — pass normalized AthleteGraphContext for testability. */
export function computeMomentumScores(context: AthleteGraphContext): MomentumScores {
  return {
    performance: computePerformanceMomentum(context),
    content: computeContentMomentum(context),
    audience: computeAudienceMomentum(context),
    recruiting: computeRecruitingMomentum(context),
    opportunity: computeOpportunityMomentum(context),
  };
}
