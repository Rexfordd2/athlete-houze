import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import {
  agentRuns,
  alumniFunds,
  alumniImpactCredits,
  approvals,
  athleteProfiles,
  athletes,
  autopilotPlans,
  brandProfiles,
  campaignDeliverables,
  campaigns,
  coachOutreach,
  contentAssets,
  gamespeedScores,
  movementMetrics,
  opportunityScores,
  paymentsOrRewards,
  performanceAssessments,
  recoveryLogs,
  recruitingBoardSessions,
  recruitingBoardTargets,
  recruitingTargets,
  schools,
  socialMetrics,
  socialPosts,
  sponsorCategories,
  trainingSessions,
  weeklyReports,
} from "@/db/schema";
import {
  athleteGraphAttributeDefinitions,
  athleteObservations,
} from "@/db/schema/athlete-graph";
import {
  boardTargetsToRecruitingRows,
  canonicalArchetype,
  filmObservationsToContentAssets,
  mergeNewestFirst,
  PASSPORT_GRAPH_OBSERVATION_KEYS,
  testingObservationsToAssessments,
  uniqueNonEmpty,
  voiceValuesFromObservations,
} from "./supported-passport-inputs";
import type { AthleteGraphContext } from "./types";

export async function buildAthleteContext(
  db: DbExecutor,
  athleteId: string,
): Promise<AthleteGraphContext> {
  const [athlete] = await db
    .select()
    .from(athletes)
    .where(eq(athletes.id, athleteId))
    .limit(1);

  if (!athlete) {
    throw new Error(`Athlete not found: ${athleteId}`);
  }

  const [
    profile,
    brand,
    assessments,
    movement,
    gamespeed,
    sessions,
    recovery,
    assets,
    posts,
    metrics,
    targets,
    outreach,
    categories,
    opportunities,
    athleteCampaigns,
    deliverables,
    athleteApprovals,
    payments,
    funds,
    credits,
    reports,
    runs,
    plans,
  ] = await Promise.all([
    db
      .select()
      .from(athleteProfiles)
      .where(eq(athleteProfiles.athleteId, athleteId))
      .limit(1)
      .then((r) => r[0] ?? null),
    db
      .select()
      .from(brandProfiles)
      .where(eq(brandProfiles.athleteId, athleteId))
      .limit(1)
      .then((r) => r[0] ?? null),
    db
      .select()
      .from(performanceAssessments)
      .where(eq(performanceAssessments.athleteId, athleteId))
      .orderBy(desc(performanceAssessments.assessedAt)),
    db
      .select()
      .from(movementMetrics)
      .where(eq(movementMetrics.athleteId, athleteId))
      .orderBy(desc(movementMetrics.recordedAt)),
    db
      .select()
      .from(gamespeedScores)
      .where(eq(gamespeedScores.athleteId, athleteId))
      .orderBy(desc(gamespeedScores.recordedAt)),
    db
      .select()
      .from(trainingSessions)
      .where(eq(trainingSessions.athleteId, athleteId))
      .orderBy(desc(trainingSessions.scheduledAt)),
    db
      .select()
      .from(recoveryLogs)
      .where(eq(recoveryLogs.athleteId, athleteId))
      .orderBy(desc(recoveryLogs.loggedAt)),
    db
      .select()
      .from(contentAssets)
      .where(eq(contentAssets.athleteId, athleteId))
      .orderBy(desc(contentAssets.createdAt)),
    db
      .select()
      .from(socialPosts)
      .where(eq(socialPosts.athleteId, athleteId))
      .orderBy(desc(socialPosts.createdAt)),
    db
      .select()
      .from(socialMetrics)
      .where(eq(socialMetrics.athleteId, athleteId))
      .orderBy(desc(socialMetrics.recordedAt)),
    db
      .select({
        id: recruitingTargets.id,
        athleteId: recruitingTargets.athleteId,
        schoolId: recruitingTargets.schoolId,
        fitScore: recruitingTargets.fitScore,
        priority: recruitingTargets.priority,
        status: recruitingTargets.status,
        notes: recruitingTargets.notes,
        createdAt: recruitingTargets.createdAt,
        schoolName: schools.name,
        offenseStyle: schools.offenseStyle,
      })
      .from(recruitingTargets)
      .innerJoin(schools, eq(recruitingTargets.schoolId, schools.id))
      .where(eq(recruitingTargets.athleteId, athleteId))
      .orderBy(desc(recruitingTargets.fitScore)),
    db
      .select()
      .from(coachOutreach)
      .where(eq(coachOutreach.athleteId, athleteId))
      .orderBy(desc(coachOutreach.createdAt)),
    db.select().from(sponsorCategories),
    db
      .select({
        id: opportunityScores.id,
        athleteId: opportunityScores.athleteId,
        sponsorCategoryId: opportunityScores.sponsorCategoryId,
        readinessScore: opportunityScores.readinessScore,
        unlockCondition: opportunityScores.unlockCondition,
        status: opportunityScores.status,
        createdAt: opportunityScores.createdAt,
        updatedAt: opportunityScores.updatedAt,
        categoryName: sponsorCategories.name,
        categorySlug: sponsorCategories.slug,
      })
      .from(opportunityScores)
      .innerJoin(
        sponsorCategories,
        eq(opportunityScores.sponsorCategoryId, sponsorCategories.id),
      )
      .where(eq(opportunityScores.athleteId, athleteId))
      .orderBy(desc(opportunityScores.readinessScore)),
    db
      .select()
      .from(campaigns)
      .where(eq(campaigns.athleteId, athleteId))
      .orderBy(desc(campaigns.createdAt)),
    db
      .select({
        id: campaignDeliverables.id,
        campaignId: campaignDeliverables.campaignId,
        title: campaignDeliverables.title,
        deliverableType: campaignDeliverables.deliverableType,
        dueDate: campaignDeliverables.dueDate,
        status: campaignDeliverables.status,
        createdAt: campaignDeliverables.createdAt,
        updatedAt: campaignDeliverables.updatedAt,
      })
      .from(campaignDeliverables)
      .innerJoin(campaigns, eq(campaignDeliverables.campaignId, campaigns.id))
      .where(eq(campaigns.athleteId, athleteId))
      .orderBy(desc(campaignDeliverables.createdAt)),
    db
      .select()
      .from(approvals)
      .where(eq(approvals.athleteId, athleteId))
      .orderBy(desc(approvals.createdAt)),
    db
      .select()
      .from(paymentsOrRewards)
      .where(eq(paymentsOrRewards.athleteId, athleteId))
      .orderBy(desc(paymentsOrRewards.createdAt)),
    db
      .select()
      .from(alumniFunds)
      .where(eq(alumniFunds.athleteId, athleteId)),
    db
      .select()
      .from(alumniImpactCredits)
      .where(eq(alumniImpactCredits.athleteId, athleteId))
      .orderBy(desc(alumniImpactCredits.earnedAt)),
    db
      .select()
      .from(weeklyReports)
      .where(eq(weeklyReports.athleteId, athleteId))
      .orderBy(desc(weeklyReports.createdAt)),
    db
      .select()
      .from(agentRuns)
      .where(eq(agentRuns.athleteId, athleteId))
      .orderBy(desc(agentRuns.createdAt))
      .limit(10),
    db
      .select()
      .from(autopilotPlans)
      .where(eq(autopilotPlans.athleteId, athleteId))
      .orderBy(desc(autopilotPlans.planDate))
      .limit(10),
  ]);

  const [latestBoardSession] = await db
    .select({ id: recruitingBoardSessions.id })
    .from(recruitingBoardSessions)
    .where(
      and(
        eq(recruitingBoardSessions.athleteId, athleteId),
        inArray(recruitingBoardSessions.status, ["completed", "completed_empty"]),
      ),
    )
    .orderBy(desc(recruitingBoardSessions.updatedAt))
    .limit(1);

  const boardTargetRows = latestBoardSession
    ? await db
        .select({
          id: recruitingBoardTargets.id,
          organizationName: recruitingBoardTargets.organizationName,
          rank: recruitingBoardTargets.rank,
          fitReason: recruitingBoardTargets.fitReason,
          doNotUseAt: recruitingBoardTargets.doNotUseAt,
          rawSafeJson: recruitingBoardTargets.rawSafeJson,
        })
        .from(recruitingBoardTargets)
        .where(eq(recruitingBoardTargets.sessionId, latestBoardSession.id))
        .orderBy(asc(recruitingBoardTargets.rank))
    : [];

  const voiceAndFilm = await db
    .select({
      id: athleteObservations.id,
      attributeKey: athleteGraphAttributeDefinitions.attributeKey,
      valueText: athleteObservations.valueText,
      observedAt: athleteObservations.observedAt,
    })
    .from(athleteObservations)
    .innerJoin(
      athleteGraphAttributeDefinitions,
      eq(
        athleteObservations.attributeDefinitionId,
        athleteGraphAttributeDefinitions.id,
      ),
    )
    .where(
      and(
        eq(athleteObservations.athleteId, athleteId),
        isNull(athleteObservations.archivedAt),
        inArray(
          athleteGraphAttributeDefinitions.attributeKey,
          [...PASSPORT_GRAPH_OBSERVATION_KEYS],
        ),
      ),
    )
    .orderBy(desc(athleteObservations.observedAt));

  const boardTargets = boardTargetsToRecruitingRows(
    athleteId,
    boardTargetRows,
    targets.map((row) => row.schoolName),
  );
  const mergedTargets = [...targets, ...boardTargets];
  const voice = voiceValuesFromObservations(voiceAndFilm);
  const filmAssets = filmObservationsToContentAssets(athleteId, voiceAndFilm);
  const testingAssessments = testingObservationsToAssessments(
    athleteId,
    voiceAndFilm,
  );
  const existingAssetUrls = new Set(
    assets.map((asset) => asset.url?.trim()).filter(Boolean),
  );
  const mergedAssets = mergeNewestFirst(
    assets,
    filmAssets.filter((asset) => !asset.url || !existingAssetUrls.has(asset.url)),
    (asset) => asset.createdAt,
  );
  const mergedAssessments = mergeNewestFirst(
    assessments,
    testingAssessments,
    (row) => row.assessedAt,
  );

  const topTarget = mergedTargets[0];
  const topTargetOutreach = topTarget
    ? outreach.find((o) => o.recruitingTargetId === topTarget.id)
    : outreach[0];

  const lowestUnlock = [...opportunities].sort(
    (a, b) => a.readinessScore - b.readinessScore,
  )[0];

  const latestMetric = metrics[0];

  return {
    athleteId,
    displayName: athlete.displayName,
    gradYear: athlete.gradYear,
    archetype: canonicalArchetype(profile?.archetype, athlete.positionCode),
    brandLane: profile?.brandLane ?? "",
    goals: uniqueNonEmpty([...(profile?.goals ?? []), ...voice.goals]),
    strengths: uniqueNonEmpty([...(profile?.strengths ?? []), ...voice.strengths]),
    weaknesses: uniqueNonEmpty([
      ...(profile?.weaknesses ?? []),
      ...voice.weaknesses,
    ]),
    playStyleNotes: profile?.playStyleNotes,
    targetOffenseStyles: profile?.targetOffenseStyles ?? [],
    sponsorFitCategories: profile?.sponsorFitCategories ?? [],
    targetSchoolNames: mergedTargets.map((t) => t.schoolName),
    topRecruitingTarget: topTarget
      ? {
          schoolName: topTarget.schoolName,
          fitScore: topTarget.fitScore,
          coachName: topTargetOutreach?.coachName,
          coachRole: topTargetOutreach?.coachRole,
          offenseStyle: topTarget.offenseStyle,
        }
      : undefined,
    topOpportunityUnlock: lowestUnlock
      ? `${lowestUnlock.unlockCondition} → unlock ${lowestUnlock.categoryName} sponsors`
      : null,
    latestFollowers: latestMetric?.followers,
    engagementRate: latestMetric?.engagementRate,

    athlete,
    profile,
    brand,

    performance: {
      assessments: mergedAssessments,
      movementMetrics: movement,
      gamespeedScores: gamespeed,
      trainingSessions: sessions,
      recoveryLogs: recovery,
    },

    content: {
      assets: mergedAssets,
      posts,
      metrics,
    },

    recruiting: {
      targets: mergedTargets,
      outreach,
    },

    brandOpportunity: {
      sponsorCategories: categories,
      opportunityScores: opportunities,
      campaigns: athleteCampaigns,
      deliverables,
      approvals: athleteApprovals,
      payments,
      alumniFunds: funds,
      alumniCredits: credits,
    },

    reports: {
      weeklyReports: reports,
    },

    agents: {
      recentRuns: runs,
    },

    plans: {
      recentPlans: plans,
    },

    builtAt: new Date().toISOString(),
  };
}
