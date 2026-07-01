import type {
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
  recruitingTargets,
  socialMetrics,
  socialPosts,
  sponsorCategories,
  trainingSessions,
  weeklyReports,
} from "@/db/schema";

export type ApprovalStatus = "draft" | "needs_review" | "approved" | "rejected";

export type MomentumStatus = "weak" | "building" | "strong" | "elite";

export interface MomentumScore {
  score: number;
  status: MomentumStatus;
  explanation: string;
  topSignals: string[];
  nextBestAction: string;
}

export interface MomentumScores {
  performance: MomentumScore;
  content: MomentumScore;
  audience: MomentumScore;
  recruiting: MomentumScore;
  opportunity: MomentumScore;
}

export type AthleteRow = typeof athletes.$inferSelect;
export type AthleteProfileRow = typeof athleteProfiles.$inferSelect;
export type BrandProfileRow = typeof brandProfiles.$inferSelect;
export type PerformanceAssessmentRow = typeof performanceAssessments.$inferSelect;
export type MovementMetricRow = typeof movementMetrics.$inferSelect;
export type GamespeedScoreRow = typeof gamespeedScores.$inferSelect;
export type TrainingSessionRow = typeof trainingSessions.$inferSelect;
export type RecoveryLogRow = typeof recoveryLogs.$inferSelect;
export type ContentAssetRow = typeof contentAssets.$inferSelect;
export type SocialPostRow = typeof socialPosts.$inferSelect;
export type SocialMetricRow = typeof socialMetrics.$inferSelect;
export type RecruitingTargetRow = typeof recruitingTargets.$inferSelect & {
  schoolName: string;
  offenseStyle?: string | null;
};
export type CoachOutreachRow = typeof coachOutreach.$inferSelect;
export type SponsorCategoryRow = typeof sponsorCategories.$inferSelect;
export type OpportunityScoreRow = typeof opportunityScores.$inferSelect & {
  categoryName: string;
  categorySlug: string;
};
export type CampaignRow = typeof campaigns.$inferSelect;
export type CampaignDeliverableRow = typeof campaignDeliverables.$inferSelect;
export type ApprovalRow = typeof approvals.$inferSelect;
export type PaymentOrRewardRow = typeof paymentsOrRewards.$inferSelect;
export type AlumniFundRow = typeof alumniFunds.$inferSelect;
export type AlumniImpactCreditRow = typeof alumniImpactCredits.$inferSelect;
export type WeeklyReportRow = typeof weeklyReports.$inferSelect;
export type AgentRunRow = typeof agentRuns.$inferSelect;
export type AutopilotPlanRow = typeof autopilotPlans.$inferSelect;

export interface HumanReviewMeta {
  humanReviewRequired: boolean;
  reviewReason?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  approvalStatus: ApprovalStatus;
}

/**
 * Normalized athlete graph — single input object for agents and autopilot.
 * TODO: Social API integrations will populate content.socialMetrics / posts.
 * TODO: Recruiting data integrations will enrich recruiting.targets.
 * TODO: Payment integrations will sync brandOpportunity.payments.
 */
export interface AthleteGraphContext {
  athleteId: string;
  displayName: string;
  gradYear: number;
  archetype: string;
  brandLane: string;
  goals: string[];
  strengths: string[];
  weaknesses: string[];
  playStyleNotes?: string | null;
  targetOffenseStyles: string[];
  sponsorFitCategories: string[];
  targetSchoolNames: string[];
  topRecruitingTarget?: {
    schoolName: string;
    fitScore: number;
    coachName?: string | null;
    coachRole?: string | null;
    offenseStyle?: string | null;
  };
  topOpportunityUnlock?: string | null;
  latestFollowers?: number;
  engagementRate?: number;

  athlete: AthleteRow;
  profile: AthleteProfileRow | null;
  brand: BrandProfileRow | null;

  performance: {
    assessments: PerformanceAssessmentRow[];
    movementMetrics: MovementMetricRow[];
    gamespeedScores: GamespeedScoreRow[];
    trainingSessions: TrainingSessionRow[];
    recoveryLogs: RecoveryLogRow[];
  };

  content: {
    assets: ContentAssetRow[];
    posts: SocialPostRow[];
    metrics: SocialMetricRow[];
  };

  recruiting: {
    targets: RecruitingTargetRow[];
    outreach: CoachOutreachRow[];
  };

  brandOpportunity: {
    sponsorCategories: SponsorCategoryRow[];
    opportunityScores: OpportunityScoreRow[];
    campaigns: CampaignRow[];
    deliverables: CampaignDeliverableRow[];
    approvals: ApprovalRow[];
    payments: PaymentOrRewardRow[];
    alumniFunds: AlumniFundRow[];
    alumniCredits: AlumniImpactCreditRow[];
  };

  reports: {
    weeklyReports: WeeklyReportRow[];
  };

  agents: {
    recentRuns: AgentRunRow[];
  };

  plans: {
    recentPlans: AutopilotPlanRow[];
  };

  builtAt: string;
}

export interface AthleteGraphBundle {
  context: AthleteGraphContext;
  momentum: MomentumScores;
  latestSnapshotAt: Date | null;
}
