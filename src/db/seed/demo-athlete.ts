import { eq, sql } from "drizzle-orm";
import type { DbClient } from "../client";
import {
  agentRuns,
  alumniFunds,
  alumniImpactCredits,
  approvals,
  athleteGraphSnapshots,
  athleteProfiles,
  athletes,
  autopilotPlans,
  brandProfiles,
  campaigns,
  campaignDeliverables,
  coachOutreach,
  contentAssets,
  gamespeedScores,
  guardians,
  movementMetrics,
  opportunityScores,
  paymentsOrRewards,
  performanceAssessments,
  positions,
  recruitingTargets,
  recoveryLogs,
  schools,
  socialMetrics,
  socialPosts,
  sponsorCategories,
  sports,
  teams,
  trainingSessions,
  users,
  weeklyReports,
} from "../schema";

/** Fixed IDs for reproducible demo seed */
export const SEED_IDS = {
  athleteUser: "11111111-1111-4111-8111-111111111111",
  guardianUser: "22222222-2222-4222-8222-222222222222",
  athlete: "00000000-0000-4000-8000-000000000001",
  guardian: "33333333-3333-4333-8333-333333333333",
  sportFootball: "44444444-4444-4444-8444-444444444444",
  positionWr: "55555555-5555-4555-8555-555555555555",
  schoolHome: "66666666-6666-4666-8666-666666666666",
  teamVarsity: "77777777-7777-4777-8777-777777777777",
  profile: "88888888-8888-4888-8888-888888888888",
  brandProfile: "99999999-9999-4999-8999-999999999999",
  schoolOregon: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  schoolTCU: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  schoolSMU: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  schoolTexasTech: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  schoolBaylor: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
} as const;

function daysAgo(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

export async function seedDemoAthlete(db: DbClient) {
  await db.execute(sql`
    TRUNCATE TABLE
      athlete_graph_audit_events, athlete_engagement_evidence,
      athlete_profile_enrichment_requests, athlete_stakeholder_links,
      athlete_domain_trends, athlete_domain_assessment_links,
      athlete_graph_action_bindings, athlete_domain_barriers, athlete_domain_goals,
      athlete_observations, athlete_graph_evidence,
      review_events, autopilot_actions, agent_runs, autopilot_plans, weekly_reports,
      alumni_impact_credits, alumni_funds,
      payments_or_rewards, approvals, campaign_deliverables, campaigns,
      opportunity_scores, coach_outreach, recruiting_targets, social_metrics,
      social_posts, content_assets, recovery_logs, training_sessions,
      gamespeed_scores, movement_metrics, performance_assessments,
      athlete_graph_snapshots, athlete_profiles, brand_profiles, guardians,
      athletes, teams, schools, positions, sports, users, sponsor_categories
    RESTART IDENTITY CASCADE
  `);

  await db.insert(sports).values({
    id: SEED_IDS.sportFootball,
    name: "Football",
    slug: "football",
  });

  await db.insert(positions).values({
    id: SEED_IDS.positionWr,
    sportId: SEED_IDS.sportFootball,
    name: "Wide Receiver",
    slug: "wide-receiver",
  });

  await db.insert(schools).values([
    {
      id: SEED_IDS.schoolHome,
      name: "Westlake High School",
      level: "high_school",
      city: "Austin",
      state: "TX",
      offenseStyle: "spread-rpo",
    },
    {
      id: SEED_IDS.schoolOregon,
      name: "University of Oregon",
      level: "college",
      city: "Eugene",
      state: "OR",
      offenseStyle: "spread-tempo",
    },
    {
      id: SEED_IDS.schoolTCU,
      name: "TCU",
      level: "college",
      city: "Fort Worth",
      state: "TX",
      offenseStyle: "spread-rpo",
    },
    {
      id: SEED_IDS.schoolSMU,
      name: "SMU",
      level: "college",
      city: "Dallas",
      state: "TX",
      offenseStyle: "tempo-pass",
    },
    {
      id: SEED_IDS.schoolTexasTech,
      name: "Texas Tech",
      level: "college",
      city: "Lubbock",
      state: "TX",
      offenseStyle: "air-raid",
    },
    {
      id: SEED_IDS.schoolBaylor,
      name: "Baylor",
      level: "college",
      city: "Waco",
      state: "TX",
      offenseStyle: "spread-rpo",
    },
  ]);

  await db.insert(teams).values({
    id: SEED_IDS.teamVarsity,
    schoolId: SEED_IDS.schoolHome,
    sportId: SEED_IDS.sportFootball,
    name: "Westlake Varsity Football",
    season: "2025-26",
  });

  await db.insert(users).values([
    {
      id: SEED_IDS.athleteUser,
      email: "jaylen.carter@demo.athletehouze.com",
      fullName: "Jaylen Carter",
      role: "athlete",
    },
    {
      id: SEED_IDS.guardianUser,
      email: "maria.carter@demo.athletehouze.com",
      fullName: "Maria Carter",
      role: "guardian",
    },
  ]);

  await db.insert(athletes).values({
    id: SEED_IDS.athlete,
    userId: SEED_IDS.athleteUser,
    teamId: SEED_IDS.teamVarsity,
    positionId: SEED_IDS.positionWr,
    gradYear: 2027,
    displayName: "Jaylen Carter",
    // The football demo names its sport. The column no longer defaults to football.
    primarySport: "football",
  });

  await db.insert(guardians).values({
    id: SEED_IDS.guardian,
    userId: SEED_IDS.guardianUser,
    athleteId: SEED_IDS.athlete,
    relationship: "mother",
  });

  await db.insert(athleteProfiles).values({
    id: SEED_IDS.profile,
    athleteId: SEED_IDS.athlete,
    archetype: "Slot Receiver / YAC Weapon",
    brandLane: "Detail-obsessed underdog technician",
    goals: [
      "Grow followers and engagement",
      "Earn recruiting attention from spread offenses",
      "Unlock NIL and sponsor opportunities",
    ],
    strengths: ["Short-area quickness", "Toughness after contact"],
    weaknesses: ["Top-of-route separation", "First-step angle"],
    playStyleNotes:
      "Thrives on quick breaks, contested catches, and yards after catch in tempo/spread systems.",
    targetOffenseStyles: ["spread", "RPO", "tempo"],
    sponsorFitCategories: [
      "recovery",
      "local-food",
      "training-gear",
      "sports-performance-facility",
    ],
  });

  await db.insert(brandProfiles).values({
    id: SEED_IDS.brandProfile,
    athleteId: SEED_IDS.athlete,
    headline: "The technician who outworks the highlight reel",
    narrative:
      "Jaylen builds trust through detail — crisp releases, angle discipline, and toughness that shows up on every rep, not just game night.",
    toneKeywords: ["gritty", "precise", "underdog", "technician"],
  });

  const sponsorCategoryRows = await db
    .insert(sponsorCategories)
    .values([
      {
        slug: "recovery",
        name: "Recovery",
        description: "Recovery tools, therapy, and wellness brands",
      },
      {
        slug: "local-food",
        name: "Local Food",
        description: "Local restaurants and nutrition partners",
      },
      {
        slug: "training-gear",
        name: "Training Gear",
        description: "Apparel and training equipment",
      },
      {
        slug: "sports-performance-facility",
        name: "Sports Performance Facility",
        description: "Training facilities and performance labs",
      },
    ])
    .returning();

  const categoryBySlug = Object.fromEntries(
    sponsorCategoryRows.map((c) => [c.slug, c.id]),
  );

  await db.insert(opportunityScores).values([
    {
      athleteId: SEED_IDS.athlete,
      sponsorCategoryId: categoryBySlug.recovery,
      readinessScore: 62,
      unlockCondition: "Log 2 recovery sessions this week",
      status: "in_progress",
    },
    {
      athleteId: SEED_IDS.athlete,
      sponsorCategoryId: categoryBySlug["local-food"],
      readinessScore: 45,
      unlockCondition: "Post 1 local community story",
      status: "locked",
    },
    {
      athleteId: SEED_IDS.athlete,
      sponsorCategoryId: categoryBySlug["training-gear"],
      readinessScore: 71,
      unlockCondition: "Publish 2 training-day reels",
      status: "in_progress",
    },
    {
      athleteId: SEED_IDS.athlete,
      sponsorCategoryId: categoryBySlug["sports-performance-facility"],
      readinessScore: 55,
      unlockCondition: "Complete facility tour content package",
      status: "locked",
    },
  ]);

  await db.insert(recruitingTargets).values([
    {
      athleteId: SEED_IDS.athlete,
      schoolId: SEED_IDS.schoolOregon,
      fitScore: 88,
      priority: "high",
      status: "prospect",
      notes: "Spread tempo fits YAC slot role",
    },
    {
      athleteId: SEED_IDS.athlete,
      schoolId: SEED_IDS.schoolTCU,
      fitScore: 84,
      priority: "high",
      status: "prospect",
      notes: "RPO-heavy system values quick separation",
    },
    {
      athleteId: SEED_IDS.athlete,
      schoolId: SEED_IDS.schoolSMU,
      fitScore: 79,
      priority: "medium",
      status: "prospect",
      notes: "Tempo pass game alignment",
    },
    {
      athleteId: SEED_IDS.athlete,
      schoolId: SEED_IDS.schoolTexasTech,
      fitScore: 76,
      priority: "medium",
      status: "prospect",
      notes: "Air raid slot usage and quick game",
    },
    {
      athleteId: SEED_IDS.athlete,
      schoolId: SEED_IDS.schoolBaylor,
      fitScore: 81,
      priority: "high",
      status: "prospect",
      notes: "Spread RPO fits release detail profile",
    },
  ]);

  await db.insert(gamespeedScores).values([
    {
      athleteId: SEED_IDS.athlete,
      overallScore: 81,
      accelerationScore: 84,
      agilityScore: 82,
      separationScore: 71,
      recordedAt: daysAgo(14),
    },
    {
      athleteId: SEED_IDS.athlete,
      overallScore: 83,
      accelerationScore: 85,
      agilityScore: 84,
      separationScore: 73,
      recordedAt: daysAgo(1),
    },
  ]);

  await db.insert(movementMetrics).values([
    {
      athleteId: SEED_IDS.athlete,
      metricName: "10-yard split",
      value: 1.62,
      unit: "seconds",
      recordedAt: daysAgo(7),
    },
    {
      athleteId: SEED_IDS.athlete,
      metricName: "route_release time",
      value: 0.48,
      unit: "seconds",
      recordedAt: daysAgo(3),
    },
  ]);

  await db.insert(performanceAssessments).values({
    athleteId: SEED_IDS.athlete,
    assessmentType: "weekly_diagnosis",
    summary:
      "Separation at top of route remains primary limiter; short-area quickness and contact balance are differentiators.",
    focusAreas: ["release technique", "first-step angle", "top-of-route separation"],
    score: 73,
    assessedAt: daysAgo(2),
  });

  await db.insert(trainingSessions).values([
    {
      athleteId: SEED_IDS.athlete,
      sessionType: "route_technique",
      focus: "Release drill + first-step angle",
      durationMinutes: 45,
      completed: true,
      scheduledAt: daysAgo(3),
    },
    {
      athleteId: SEED_IDS.athlete,
      sessionType: "speed_agility",
      focus: "Slot break acceleration",
      durationMinutes: 40,
      completed: true,
      scheduledAt: daysAgo(1),
    },
    {
      athleteId: SEED_IDS.athlete,
      sessionType: "route_technique",
      focus: "Release drill + first-step angle",
      durationMinutes: 45,
      completed: false,
      scheduledAt: new Date(),
    },
  ]);

  await db.insert(recoveryLogs).values([
    {
      athleteId: SEED_IDS.athlete,
      recoveryType: "cold_plunge",
      durationMinutes: 12,
      notes: "Post-practice recovery",
      loggedAt: daysAgo(2),
    },
    {
      athleteId: SEED_IDS.athlete,
      recoveryType: "stretch_mobility",
      durationMinutes: 20,
      notes: "Hip and ankle mobility after route session",
      loggedAt: daysAgo(5),
    },
  ]);

  await db.insert(socialMetrics).values([
    {
      athleteId: SEED_IDS.athlete,
      platform: "instagram",
      followers: 2840,
      engagementRate: 4.2,
      postsLast30Days: 6,
      recordedAt: daysAgo(30),
    },
    {
      athleteId: SEED_IDS.athlete,
      platform: "instagram",
      followers: 2980,
      engagementRate: 4.5,
      postsLast30Days: 7,
      recordedAt: daysAgo(14),
    },
    {
      athleteId: SEED_IDS.athlete,
      platform: "instagram",
      followers: 3120,
      engagementRate: 4.8,
      postsLast30Days: 8,
      recordedAt: daysAgo(1),
    },
  ]);

  const assets = await db
    .insert(contentAssets)
    .values([
      {
        athleteId: SEED_IDS.athlete,
        assetType: "video",
        title: "Slot release rep — angle drill",
        description: "15s vertical training clip",
        status: "ready",
      },
      {
        athleteId: SEED_IDS.athlete,
        assetType: "video",
        title: "Contested catch finish",
        description: "Slow-mo contact balance rep",
        status: "ready",
      },
      {
        athleteId: SEED_IDS.athlete,
        assetType: "photo",
        title: "Training day — Westlake facility",
        description: "Behind-the-scenes still for local sponsor story",
        status: "draft",
      },
    ])
    .returning();

  await db.insert(socialPosts).values([
    {
      athleteId: SEED_IDS.athlete,
      platform: "instagram",
      caption:
        "Detail beats hype. Slot reps that actually translate — release, angle, finish.",
      hook: "Detail beats hype — slot reps that actually translate",
      contentAssetId: assets[0]!.id,
      status: "posted",
      postedAt: daysAgo(5),
    },
    {
      athleteId: SEED_IDS.athlete,
      platform: "instagram",
      caption: "Underdog technician mode. One rep sharper than yesterday.",
      hook: "One rep sharper than yesterday",
      contentAssetId: assets[1]!.id,
      status: "posted",
      postedAt: daysAgo(2),
    },
    {
      athleteId: SEED_IDS.athlete,
      platform: "instagram",
      caption: "Draft: local food partner story — community grind.",
      hook: "Community grind > highlight reel",
      status: "draft",
    },
  ]);

  const [oregonTarget] = await db
    .select()
    .from(recruitingTargets)
    .where(eq(recruitingTargets.schoolId, SEED_IDS.schoolOregon))
    .limit(1);

  const [tcuTarget] = await db
    .select()
    .from(recruitingTargets)
    .where(eq(recruitingTargets.schoolId, SEED_IDS.schoolTCU))
    .limit(1);

  const [baylorTarget] = await db
    .select()
    .from(recruitingTargets)
    .where(eq(recruitingTargets.schoolId, SEED_IDS.schoolBaylor))
    .limit(1);

  await db.insert(coachOutreach).values([
    {
      athleteId: SEED_IDS.athlete,
      recruitingTargetId: oregonTarget?.id,
      coachName: "Coach Rivera",
      coachRole: "Wide Receivers GA",
      messageDraft:
        "Coach Rivera — I'm Jaylen Carter (2027 WR, Austin TX). I run a slot/YAC role in a spread/RPO system and I'm focused on release detail and contested catch toughness. Would love to share my latest training cut and spring schedule.",
      status: "draft",
    },
    {
      athleteId: SEED_IDS.athlete,
      recruitingTargetId: tcuTarget?.id,
      coachName: "Coach Mendez",
      coachRole: "Recruiting Coordinator",
      messageDraft:
        "Coach Mendez — Jaylen Carter, 2027 slot WR from Westlake. Separation work is my focus; YAC and toughness are my edge. Happy to send film and upcoming 7-on-7 dates.",
      status: "sent",
      sentAt: daysAgo(10),
    },
    {
      athleteId: SEED_IDS.athlete,
      recruitingTargetId: baylorTarget?.id,
      coachName: "Coach Walsh",
      coachRole: "Pass Game Analyst",
      messageDraft:
        "Coach Walsh — Following Baylor's spread RPO usage. I'm a 2027 WR building release consistency for slot roles. Would appreciate feedback on my latest training reel.",
      status: "replied",
      sentAt: daysAgo(21),
    },
  ]);

  const [campaign] = await db
    .insert(campaigns)
    .values({
      athleteId: SEED_IDS.athlete,
      sponsorCategoryId: categoryBySlug["training-gear"],
      title: "Spring training gear feature (demo)",
      status: "draft",
      valueUsd: 500,
    })
    .returning();

  await db.insert(campaignDeliverables).values({
    campaignId: campaign.id,
    title: "1x Instagram Reel — training day",
    deliverableType: "social_post",
    status: "pending",
  });

  await db.insert(approvals).values({
    athleteId: SEED_IDS.athlete,
    entityType: "coach_outreach",
    entityId: SEED_IDS.athlete,
    status: "pending",
  });

  await db.insert(paymentsOrRewards).values({
    athleteId: SEED_IDS.athlete,
    campaignId: campaign.id,
    amountUsd: 0,
    status: "pending",
  });

  const [fund] = await db
    .insert(alumniFunds)
    .values({
      athleteId: SEED_IDS.athlete,
      fundName: "Westlake WR Legacy Fund",
      description: "Alumni-backed training and exposure credits",
      totalCredits: 250,
      status: "active",
    })
    .returning();

  await db.insert(alumniImpactCredits).values({
    athleteId: SEED_IDS.athlete,
    alumniFundId: fund.id,
    creditAmount: 50,
    reason: "Completed 4 training sessions in 2 weeks",
    earnedAt: daysAgo(3),
  });

  const graphJson = {
    athleteId: SEED_IDS.athlete,
    displayName: "Jaylen Carter",
    gradYear: 2027,
    archetype: "Slot Receiver / YAC Weapon",
    brandLane: "Detail-obsessed underdog technician",
    strengths: ["Short-area quickness", "Toughness after contact"],
    weaknesses: ["Top-of-route separation", "First-step angle"],
    targetSchools: ["University of Oregon", "TCU", "SMU", "Texas Tech", "Baylor"],
    sponsorCategories: [
      "recovery",
      "local-food",
      "training-gear",
      "sports-performance-facility",
    ],
    latestFollowers: 3120,
    engagementRate: 4.8,
    topOpportunityUnlock: "Log 2 recovery sessions this week → unlock Recovery sponsors",
  };

  await db.insert(athleteGraphSnapshots).values({
    athleteId: SEED_IDS.athlete,
    graphJson,
    performanceMomentum: 78,
    contentMomentum: 65,
    audienceMomentum: 58,
    recruitingMomentum: 72,
    opportunityMomentum: 61,
    snapshotVersion: 1,
  });

  await db.insert(agentRuns).values([
    {
      athleteId: SEED_IDS.athlete,
      agentId: "performance-diagnosis",
      inputJson: { athleteId: SEED_IDS.athlete },
      outputJson: {
        primaryWeakness: "Top-of-route separation",
        primaryStrength: "Short-area quickness",
        focusAreas: ["release technique", "first-step angle"],
        diagnosisSummary:
          "Separation at top of route remains primary limiter; short-area quickness is the differentiator.",
      },
      confidenceScore: 0.86,
      requiresHumanReview: false,
      humanReviewRequired: false,
      approvalStatus: "approved",
      status: "completed",
    },
    {
      athleteId: SEED_IDS.athlete,
      agentId: "recruiting-outreach",
      inputJson: { athleteId: SEED_IDS.athlete },
      outputJson: {
        recruitingMessageDraft:
          "Coach Rivera — I'm Jaylen Carter (2027 WR). Slot/YAC role in spread/RPO. Sharing latest training cut.",
        targetSchool: "University of Oregon",
        coachRole: "Wide Receivers GA",
      },
      confidenceScore: 0.79,
      requiresHumanReview: true,
      humanReviewRequired: true,
      reviewReason: "Recruiting Outreach Agent output requires human review",
      approvalStatus: "needs_review",
      status: "completed",
    },
  ]);

  const weekStart = daysAgo(7);
  const weekEnd = daysAgo(1);
  weekStart.setHours(0, 0, 0, 0);
  weekEnd.setHours(23, 59, 59, 999);

  await db.insert(weeklyReports).values({
    athleteId: SEED_IDS.athlete,
    weekStart,
    weekEnd,
    reportJson: {
      trainingSummary:
        "3 training sessions completed; release and angle work trending up.",
      recruitingSummary:
        "Outreach sent to TCU; Oregon draft ready for review; 5 schools on active list.",
      contentSummary:
        "2 posts published; engagement rate holding above 4.5%. Follower growth +280 in 30 days.",
      safetyNote: "Recovery logged twice; no overload flags.",
      talkingPoints: [
        "Separation work is measurable week-over-week",
        "Recruiting outreach draft needs parent review before send",
        "Content supports brand without overexposure",
      ],
      generatedAt: daysAgo(1).toISOString(),
      humanReviewRequired: false,
      approvalStatus: "approved",
    },
    summary:
      "Jaylen had a strong week on training consistency and content. Recruiting outreach to Oregon is drafted and waiting for review. Separation at the top of routes remains the focus, but GameSpeed scores are trending up.",
  });

  const historicalPlan = {
    focus: "Recruiting outreach",
    trainingMission: {
      whatToTrain: "Slot break acceleration",
      whyItMatters: "Builds separation for spread tempo offenses",
      howToTrainIt: "3x10 slot breaks with cone angle emphasis (40 min)",
      playStyleConnection: "Tempo/spread slot usage",
      expectedOutcome: "Cleaner first five yards out of breaks",
    },
    contentMission: {
      whatToCapture: "Slot break acceleration drill — 15s vertical",
      cameraAngle: "Sideline low angle tracking break",
      hook: "Separation starts with the first step",
      caption: "First step wins the rep. Slot break work for spread systems.",
      repurposeUses: ["Instagram reel", "Recruiting film link"],
    },
    recruitingMission: {
      schoolFitReason: "TCU RPO system values quick separation and YAC",
      messageDraft:
        "Coach Mendez — Jaylen Carter, 2027 slot WR. Separation and YAC focus. Sending spring film.",
      followUpDate: daysAgo(3).toISOString().slice(0, 10),
    },
    opportunityMission: {
      currentUnlockCondition: "Post 1 local community story",
      sponsorOrAlumniFit: "Local food category · alumni credits for training consistency",
      nextStep: "Film community training story at local restaurant partner",
    },
    parentSummary:
      "Jaylen focused on recruiting outreach and slot break training last week. Content and engagement are growing steadily.",
    generatedAt: daysAgo(2).toISOString(),
    confidenceScore: 0.84,
    humanReviewRequired: true,
    reviewReason: "Recruiting message draft",
    approvalStatus: "needs_review",
  };

  await db.insert(autopilotPlans).values({
    athleteId: SEED_IDS.athlete,
    planDate: daysAgo(2),
    planJson: historicalPlan,
    confidenceScore: 0.84,
    humanReviewRequired: true,
    reviewReason: "Recruiting message draft",
    approvalStatus: "needs_review",
  });

  return { athleteId: SEED_IDS.athlete };
}
