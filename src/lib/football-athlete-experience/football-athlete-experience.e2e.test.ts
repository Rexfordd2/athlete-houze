import { describe, expect, it, beforeEach } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { ATHLETE_NAV_PRESERVED, ATHLETE_PRODUCT_NAV } from "@/lib/athlete-houze/athlete-nav";
import { buildFootballGamePlan } from "@/lib/football-lead-magnet/build-game-plan";
import { canSaveFootballBoard } from "@/lib/football-lead-magnet/anonymous-store";
import { createEmptyProfileState } from "@/lib/progressive-profile/profile-state";
import { decideProgressiveProfile } from "@/lib/progressive-profile/decide-enrichment-requests";
import {
  decideRecruitingNextAction,
  buildReadyToActChecklist,
} from "@/lib/recruiting-board/decide-recruiting-next-action";
import {
  buildSchoolPipelineSummary,
  mapWorkflowStatusToPipelineStage,
} from "@/lib/recruiting-board/pipeline-stages";
import {
  buildWeeklyPlanActions,
  MAX_WEEKLY_PRIMARY_ACTIONS,
} from "@/lib/recruiting-board/build-weekly-plan-actions";
import { buildAthleteOverviewModel } from "@/lib/athlete-experience/build-athlete-overview";
import {
  buildAthleteProgressSummary,
  progressEventsFromSignals,
} from "@/lib/athlete-experience/build-progress-summary";
import { buildJourneyOverview } from "@/lib/athlete-journey/build-overview";
import {
  acceptInvitation,
  createEmptySupportTeamState,
  createInvitation,
  useSupportTeamMemoryStoreForTests,
} from "@/lib/support-team";
import { computePassportReadiness } from "@/lib/passport/compute-passport-readiness";
import {
  DRAFT_COPY_ONLY_WARNING,
  canCopyPersonalizedDraft,
  createEmptyPersonalizationChecks,
  isPersonalizationChecklistComplete,
} from "@/lib/recruiting-board/draft-personalization";
import {
  OUTREACH_NO_AUTO_SEND,
  OUTREACH_NO_BULK,
  OUTREACH_OUTCOME_OPTIONS,
} from "@/lib/recruiting-board/outreach-outcomes";
import type {
  AthleteFacingWeeklyPackage,
  RecruitingIntakeInput,
  RecruitingTarget,
  TargetStatusMap,
  UrlVerification,
} from "@/lib/recruiting-board/types";
import type { PassportContext } from "@/lib/passport/types";

const rootDir = process.cwd();

function makeIntake(
  overrides: Partial<RecruitingIntakeInput> = {},
): RecruitingIntakeInput {
  return {
    athleteId: "athlete-e2e",
    position: "WR",
    gradYear: "2027",
    currentLevel: "high_school",
    desiredLevels: ["college_fcs"],
    statesRegions: ["TX"],
    countryPreference: "US",
    footballType: "tackle",
    urgency: "medium",
    filmLinkOptional: "https://example.com/film",
    profileLinkOptional: "https://example.com/profile",
    ...overrides,
  };
}

function makeTarget(overrides: Partial<RecruitingTarget> = {}): RecruitingTarget {
  return {
    id: "org-e2e-1",
    athleteId: "athlete-e2e",
    organizationId: "org-e2e",
    organizationName: "E2E Test University",
    opportunityLevel: "college_fcs",
    bestContactPathType: "staff_directory",
    bestContactUrl: "https://example.edu/football",
    verificationStatus: "verified_current",
    contactPriority: "primary",
    recheckAfter: "",
    nextAction: "Confirm the staff directory page.",
    warnings: "",
    missingProof: "",
    targetTier: "best_25",
    targetRank: 1,
    pathwayType: "tackle",
    isFallback: false,
    whyThisTarget: "Nearby FCS pathway",
    expansionTier: "nearby_fit",
    fitReason: "Strong fit in TX region",
    whyRecommended: "Matches FCS level near your region",
    riskWarning: "",
    reviewFlags: [],
    ...overrides,
  };
}

function makePackage(
  overrides: Partial<AthleteFacingWeeklyPackage> = {},
): AthleteFacingWeeklyPackage {
  return {
    parsedAt: new Date().toISOString(),
    best25Targets: [makeTarget()],
    additional75Targets: [],
    outreachDrafts: [
      {
        id: "draft-e2e-1",
        athleteId: "athlete-e2e",
        organizationName: "E2E Test University",
        draftSubject: "Introduction",
        draftBody: "Hello coach — here is my film.",
        followUpDays: 7,
        warnings: "",
        draftOnly: true,
      },
    ],
    missingProof: [],
    pathwaySummary: null,
    ...overrides,
  };
}

function minimalPassportContext(): PassportContext {
  return {
    athlete: {
      id: "athlete-e2e",
      displayName: "E2E Athlete",
      userId: "user-e2e",
      teamId: null,
      positionId: null,
      gradYear: 2027,
      createdAt: new Date(),
      updatedAt: new Date(),
      classification: "adult",
      primarySport: "football",
      positionCode: null,
      homeState: null,
    },
    athleteGraph: {
      athleteId: "athlete-e2e",
      displayName: "E2E Athlete",
      gradYear: 2027,
      archetype: "WR",
      brandLane: "Underdog",
      strengths: ["Routes"],
      weaknesses: ["Separation"],
      goals: ["College offer"],
      targetSchoolNames: ["E2E Test University"],
      topRecruitingTarget: null,
      sponsorFitCategories: [],
      topOpportunityUnlock: null,
      profile: {
        archetype: "WR",
        brandLane: "Underdog",
        strengths: ["Routes"],
        weaknesses: ["Separation"],
        goals: ["College offer"],
      },
      performance: {
        assessments: [],
        trainingSessions: [],
        recoveryLogs: [],
        gamespeedScores: [],
        movementMetrics: [],
      },
      content: { assets: [], posts: [] },
      recruiting: { targets: [] },
      brandOpportunity: {
        opportunityScores: [],
        alumniCredits: [],
        deliverables: [],
        campaigns: [],
        alumniFunds: [],
      },
      reports: { weeklyReports: [] },
      agents: { recentRuns: [] },
    },
    latestGraphSnapshot: null,
    momentumScores: {
      performance: {
        score: 40,
        status: "building",
        explanation: "",
        nextBestAction: "",
        topSignals: [],
      },
      content: {
        score: 30,
        status: "building",
        explanation: "",
        nextBestAction: "",
        topSignals: [],
      },
      audience: {
        score: 20,
        status: "weak",
        explanation: "",
        nextBestAction: "",
        topSignals: [],
      },
      recruiting: {
        score: 45,
        status: "building",
        explanation: "",
        nextBestAction: "",
        topSignals: [],
      },
      opportunity: {
        score: 25,
        status: "weak",
        explanation: "",
        nextBestAction: "",
        topSignals: [],
      },
    },
    scoreDeltas: {},
    currentActions: [],
    completedActions: [],
    recentWeeklyReview: null,
    recentOrchestrationRun: null,
    proofCards: [],
    alumniImpactStatus: {
      eligible: false,
      reasons: [],
      missingRequirements: [],
    },
    reviewQueue: [],
    contentAssets: [],
    trainingRecords: [],
    performanceAssessments: [],
    recruitingTargets: [],
    sponsorReadiness: [],
    missingDataFlags: ["no_recent_performance_assessment"],
  } as unknown as PassportContext;
}

describe("football athlete experience funnel e2e", () => {
  beforeEach(() => {
    useSupportTeamMemoryStoreForTests(true);
  });

  it("chains public intake → result → save → profile → board → action → Journey → parent invite → Passport → reviewed draft", () => {
    const intake = makeIntake();
    const targets = [
      {
        id: "org-e2e-1",
        organizationId: "org-e2e",
        organizationName: "E2E Test University",
        opportunityLevel: "college_fcs",
        bestContactPathType: "staff_directory",
        bestContactUrl: "https://example.edu/football",
        verificationStatus: "verified_current",
        contactPriority: "primary",
        targetRank: 1,
        pathwayType: "tackle",
        isFallback: false,
        reviewFlags: [],
      },
    ];
    const gamePlan = buildFootballGamePlan({
      sessionId: "sess-e2e-public",
      stage: "done",
      intake,
      targets,
      status: "completed",
      missingProof: [],
    });
    expect(gamePlan.mode).toBe("preview");
    expect(gamePlan.targetPreview.length).toBeGreaterThan(0);
    expect(gamePlan.targetPreview[0]?.organization).toBe("E2E Test University");
    expect(JSON.stringify(gamePlan.targetPreview)).not.toMatch(/example\.edu\/football/);

    expect(
      canSaveFootballBoard({
        unlockAcknowledged: false,
        youthPath: false,
        guardianAcknowledged: false,
        ageGate: "thirteen_plus",
      }).ok,
    ).toBe(false);
    expect(
      canSaveFootballBoard({
        unlockAcknowledged: true,
        youthPath: true,
        guardianAcknowledged: false,
        ageGate: "thirteen_plus",
      }).ok,
    ).toBe(false);
    expect(
      canSaveFootballBoard({
        unlockAcknowledged: true,
        youthPath: false,
        guardianAcknowledged: false,
        ageGate: "under_thirteen",
      }).ok,
    ).toBe(false);
    expect(
      canSaveFootballBoard({
        unlockAcknowledged: true,
        youthPath: false,
        guardianAcknowledged: false,
        ageGate: "thirteen_plus",
      }).ok,
    ).toBe(true);

    const now = new Date("2026-07-14T12:00:00.000Z");
    const profileState = createEmptyProfileState("sess-e2e", now);
    const progressive = decideProgressiveProfile(profileState, {
      now,
      intake: {
        currentLevel: intake.currentLevel,
        gradYear: intake.gradYear,
        position: intake.position,
        desiredLevels: intake.desiredLevels,
        statesRegions: intake.statesRegions,
        filmLinkOptional: intake.filmLinkOptional,
        profileLinkOptional: intake.profileLinkOptional,
      },
      hasShortlist: true,
      missingFilmProof: false,
      proofGapNextAction: false,
      schoolSelectedForOutreach: false,
      selectedSchoolId: null,
      sharePromotionRequested: false,
    });
    expect(progressive.primaryRequest).toBeTruthy();
    expect(progressive.showsAllModulesAtOnce).toBe(false);

    const pkg = makePackage();
    const verifications: UrlVerification[] = [
      {
        targetId: "org-e2e-1",
        sourceUrl: "https://example.edu/football",
        verifiedAt: now.toISOString(),
      },
    ];
    const statuses: TargetStatusMap = {
      "org-e2e-1": {
        targetId: "org-e2e-1",
        status: "source_verified",
        updatedAt: now.toISOString(),
      },
    };
    expect(mapWorkflowStatusToPipelineStage("source_verified")).toBe("ready_to_contact");
    const pipeline = buildSchoolPipelineSummary({
      targets: pkg.best25Targets,
      statuses,
    });
    expect(pipeline.lanes.find((l) => l.stage === "ready_to_contact")?.count).toBe(1);

    const primaryAction = decideRecruitingNextAction({
      sessionId: "sess-e2e",
      status: "completed",
      package: pkg,
      verifications,
      verificationProgress: { total: 1, verified: 1, allVerified: true },
      targetStatuses: statuses,
      intake,
    });
    expect(primaryAction.actionKey).toBeTruthy();
    expect(primaryAction.title.length).toBeGreaterThan(0);

    const checklist = buildReadyToActChecklist({
      sessionId: "sess-e2e",
      status: "completed",
      package: pkg,
      verifications,
      verificationProgress: { total: 1, verified: 1, allVerified: true },
      targetStatuses: statuses,
      intake,
    });
    expect(checklist.length).toBeGreaterThan(0);

    const weekly = buildWeeklyPlanActions({
      sessionId: "sess-e2e",
      primaryAction,
      package: pkg,
      now,
    });
    expect(weekly.primary.length).toBeLessThanOrEqual(MAX_WEEKLY_PRIMARY_ACTIONS);
    expect(weekly.primary.length).toBeGreaterThan(0);
    expect(weekly.primary[0]?.owner).toBeTruthy();
    expect(weekly.primary[0]?.evidenceRequired).toBeTruthy();

    const journey = buildJourneyOverview({
      athleteId: DEMO_ATHLETE_ID,
      filmStatus: "highlight",
      board: {
        proofGapNextAction: false,
        contactedManuallyCount: 0,
      },
    });
    expect(journey.posture).toBeTruthy();
    expect(journey.domainStates.length).toBe(8);

    const supportState = createEmptySupportTeamState({
      athleteId: DEMO_ATHLETE_ID,
      athleteDisplayName: "E2E Athlete",
    });
    const invite = createInvitation(supportState, {
      role: "guardian",
      actor: { kind: "athlete", athleteId: DEMO_ATHLETE_ID, label: "e2e" },
    });
    expect(invite.invitation.deliveryStatus).toBe("link_ready");
    expect(invite.invitePath).toContain("/invite/");
    const acceptedLink = acceptInvitation(supportState, {
      rawToken: invite.rawToken,
      acceptedUserId: "parent-user-1",
      now,
    });
    expect(acceptedLink.status).toBe("active");

    const readiness = computePassportReadiness(minimalPassportContext());
    expect(readiness.overallScore).toBeGreaterThanOrEqual(0);
    expect(readiness.overallScore).toBeLessThanOrEqual(100);
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "passport")?.status).toBe(
      "live_beta",
    );
    expect(existsSync(path.join(rootDir, "src/app/dashboard/passport/page.tsx"))).toBe(
      true,
    );

    const draft = pkg.outreachDrafts[0]!;
    expect(draft.draftOnly).toBe(true);
    expect(DRAFT_COPY_ONLY_WARNING.toLowerCase()).toContain("does not send");
    expect(OUTREACH_NO_AUTO_SEND.toLowerCase()).toContain("never auto-send");
    expect(OUTREACH_NO_BULK.toLowerCase()).toMatch(/bulk|spam/);
    expect(OUTREACH_OUTCOME_OPTIONS.length).toBeGreaterThan(0);

    const checks = createEmptyPersonalizationChecks();
    expect(isPersonalizationChecklistComplete(checks)).toBe(false);
    for (const key of Object.keys(checks) as (keyof typeof checks)[]) {
      checks[key] = true;
    }
    expect(isPersonalizationChecklistComplete(checks)).toBe(true);
    expect(
      canCopyPersonalizedDraft({
        outreachUnlocked: true,
        checks,
        editedText: draft.draftBody,
      }),
    ).toBe(true);
    expect(
      canCopyPersonalizedDraft({
        outreachUnlocked: false,
        checks,
        editedText: draft.draftBody,
      }),
    ).toBe(false);

    const overview = buildAthleteOverviewModel({
      athleteDisplayName: "E2E Athlete",
      primaryAction,
      readyChecklist: checklist,
      sessionId: "sess-e2e",
      package: pkg,
      targets: pkg.best25Targets,
      targetStatuses: statuses,
      journeyChanges: journey.primaryDecision
        ? [
            {
              id: journey.primaryDecision.decisionId,
              summary: journey.primaryDecision.whatChanged,
              domainLabel: journey.primaryDecision.domain,
              reviewAt: journey.primaryDecision.reviewDate,
            },
          ]
        : [],
      supportRequests: [],
    });
    expect(overview.primaryActions.length).toBeLessThanOrEqual(3);
    expect(overview.recruitingStage).toBeTruthy();
    expect(overview.pipeline?.total).toBe(1);

    const progress = buildAthleteProgressSummary({
      events: progressEventsFromSignals({
        trackerDoneDayIds: ["day1"],
        trackerUpdatedAt: now.toISOString(),
        verificationCount: 1,
        verificationAt: now.toISOString(),
        schoolStatusUpdates: [{ id: "org-e2e-1", updatedAt: now.toISOString() }],
        supportCheckInAts: [now.toISOString()],
        journeyDecisionAts: journey.primaryDecision
          ? [{ id: journey.primaryDecision.decisionId, at: now.toISOString() }]
          : [],
      }),
      now,
    });
    expect(progress.windows[0].windowDays).toBe(7);
    expect(progress.windows[1].windowDays).toBe(30);
    expect(progress.empty).toBe(false);

    const navIds = ATHLETE_PRODUCT_NAV.map((i) => i.id);
    expect(navIds).toContain("home");
    expect(navIds).toContain("recruiting-board");
    expect(navIds).toContain("fitmap");
    expect(navIds).toContain("athlete-graph");
    expect(navIds).toContain("intelligence");
    expect(navIds).toContain("passport");
    expect(navIds).toContain("autopilot");
    expect(navIds).toContain("support-team");
    expect(navIds).toContain("settings");
    const preservedIds = ATHLETE_NAV_PRESERVED.map((i) => i.id);
    expect(preservedIds).toContain("build-board");
    expect(preservedIds).toContain("weekly-plan");
    expect(preservedIds).toContain("progress");
    expect(preservedIds).toContain("athlete-journey");
    expect(preservedIds).toContain("profile");
    expect(preservedIds).toContain("parent-summary");
    expect(existsSync(path.join(rootDir, "src/app/dashboard/progress/page.tsx"))).toBe(
      true,
    );
    expect(existsSync(path.join(rootDir, "src/app/football/page.tsx"))).toBe(true);
  });
});
