import type { AthletePassportRow, AthleteAssessmentReportRow, PassportProofCardRow, PassportShareLinkRow } from "@/db/schema/passport";
import type { athletes } from "@/db/schema/core";
import type { autopilotActions, orchestrationRuns, weeklyAutopilotReviews } from "@/db/schema";
import type { AthleteGraphContext, MomentumScores } from "@/lib/athlete-graph/types";
import type { ReviewQueueItem, ReviewerRole } from "@/lib/reviews/types";
import type { AthleteRelationshipType } from "@/db/schema";
import type { AlumniImpactEligibility } from "@/lib/alumni/check-alumni-impact-eligibility";
import type { PublicationEligibility } from "./publication-eligibility";

/**
 * Server-resolved caller identity for an authorized passport mutation.
 *
 * An actor exists only after the caller's real relationship to the athlete has
 * been verified server-side, so its presence — not the demo-mutation flag —
 * authorizes the write. Seeding and walkthrough callers pass no actor and stay
 * behind the demo gate.
 */
export interface PassportActor {
  userId: string;
  athleteId: string;
  label: string;
  role: ReviewerRole;
  relationshipType: AthleteRelationshipType;
}

export type AthleteRow = typeof athletes.$inferSelect;
export type AutopilotActionRow = typeof autopilotActions.$inferSelect;
export type OrchestrationRunRow = typeof orchestrationRuns.$inferSelect;
export type WeeklyReviewRow = typeof weeklyAutopilotReviews.$inferSelect;

export type MissingDataFlag =
  | "no_recent_performance_assessment"
  | "no_recent_content_asset"
  | "no_recruiting_targets"
  | "no_sponsor_readiness_data"
  | "no_recent_recovery_log"
  | "no_completed_actions_this_week"
  | "no_weekly_review"
  | "no_graph_snapshot"
  | "no_brand_profile";

export interface PassportContext {
  athlete: AthleteRow;
  /**
   * The athlete's actual current school, resolved from their team, or null
   * when no supported record exists. Never a recruiting target.
   */
  currentSchoolName: string | null;
  athleteGraph: AthleteGraphContext;
  latestGraphSnapshot: { id: string; createdAt: Date } | null;
  momentumScores: MomentumScores;
  scoreDeltas: Record<string, number>;
  currentActions: AutopilotActionRow[];
  completedActions: AutopilotActionRow[];
  recentWeeklyReview: WeeklyReviewRow | null;
  recentOrchestrationRun: OrchestrationRunRow | null;
  proofCards: PassportProofCardRow[];
  alumniImpactStatus: AlumniImpactEligibility;
  reviewQueue: ReviewQueueItem[];
  contentAssets: AthleteGraphContext["content"]["assets"];
  trainingRecords: AthleteGraphContext["performance"]["trainingSessions"];
  performanceAssessments: AthleteGraphContext["performance"]["assessments"];
  recruitingTargets: AthleteGraphContext["recruiting"]["targets"];
  sponsorReadiness: AthleteGraphContext["brandOpportunity"]["opportunityScores"];
  missingDataFlags: MissingDataFlag[];
}

export interface ReadinessBreakdown {
  overallScore: number;
  profileCompleteness: number;
  performanceProof: number;
  contentProof: number;
  recruitingReadiness: number;
  sponsorReadiness: number;
  reviewReadiness: number;
  missingItems: string[];
  nextBestActions: string[];
}

export interface PassportGenerationResult {
  passportId: string;
  status: string;
  readinessScore: number;
  humanReviewRequired: boolean;
  created: boolean;
  updated: boolean;
  languageWarnings?: string[];
}

export interface ProofCardGenerationResult {
  created: number;
  existing: number;
  proofCardIds: string[];
}

export interface AssessmentReportResult {
  reportId: string;
  status: string;
  title: string;
}

export interface PublishPassportResult {
  passportId: string;
  status: string;
  visibility: string;
  publishedAt: Date;
}

export interface ShareLinkResult {
  shareLinkId: string;
  shareToken: string;
  sharePath: string;
  audience: string;
}

export interface PublicPassportView {
  displayName: string;
  headline: string | null;
  sport: string | null;
  primaryPosition: string | null;
  graduationYear: string | null;
  schoolName: string | null;
  bio: string | null;
  athleteStory: string | null;
  strengths: string[];
  developmentFocus: string[];
  brandLane: string | null;
  recruitingFitSummary: string | null;
  sponsorFitSummary: string | null;
  readinessScore: number;
  proofCards: Array<{
    id: string;
    proofType: string;
    title: string;
    summary: string;
    metricLabel: string | null;
    metricValue: string | null;
    evidenceUrl: string | null;
    confidenceScore: number | null;
    createdAt: Date;
  }>;
  publicEvidence: Array<{
    id: string;
    label: string;
    value: string;
    unit: string | null;
    observedOn: string | null;
    verificationLabel: string;
  }>;
}

export interface AthletePassportBundle {
  passport: AthletePassportRow | null;
  proofCards: PassportProofCardRow[];
  shareLinks: PassportShareLinkRow[];
  assessmentReport: AthleteAssessmentReportRow | null;
  readiness: ReadinessBreakdown | null;
  storedReadinessScore: number | null;
  publicationEligibility: PublicationEligibility | null;
}

export const DEFAULT_PUBLISH_READINESS_THRESHOLD = 60;
