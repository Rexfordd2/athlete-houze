import type {
  AssessmentEventRegistrationRow,
  AssessmentEventRow,
  FoundingAthletePackageRow,
  PilotCohortAthleteRow,
  PilotCohortRow,
  SponsorReadinessRecordRow,
} from "@/db/schema/pilot-proof";

export type PilotCohortStatus = PilotCohortRow["status"];
export type PilotCohortAthleteStatus = PilotCohortAthleteRow["status"];
export type AssessmentEventStatus = AssessmentEventRow["status"];
export type AssessmentEventRegistrationStatus =
  AssessmentEventRegistrationRow["status"];
export type FoundingAthletePackageStatus = FoundingAthletePackageRow["status"];
export type FoundingAthletePaymentStatus =
  FoundingAthletePackageRow["paymentStatus"];
export type SponsorReadinessStatus = SponsorReadinessRecordRow["status"];

export const DEFAULT_READINESS_KEY = "current-sponsor-readiness";
export const DEFAULT_PACKAGE_KEY = "founding-athlete-passport";
export const DEMO_COHORT_KEY = "founding-athlete-demo";
export const DEMO_EVENT_KEY = "founding-assessment-day-1";

export const DEFAULT_FOUNDING_DELIVERABLES = [
  "assessment",
  "athlete passport",
  "momentum proof cards",
  "assessment report",
  "private share link",
  "sponsor-readiness summary",
] as const;

export interface ProspectInfo {
  prospectName?: string;
  prospectEmail?: string;
  prospectPhone?: string;
  parentName?: string;
  parentEmail?: string;
  sport?: string;
  graduationYear?: string;
}

export interface PilotCohortResult {
  cohortId: string;
  cohortKey: string;
  status: PilotCohortStatus;
  created: boolean;
  updated: boolean;
}

export interface EnrollAthleteResult {
  enrollmentId: string;
  cohortId: string;
  athleteId: string;
  status: PilotCohortAthleteStatus;
  created: boolean;
  updated: boolean;
}

export interface AssessmentEventResult {
  eventId: string;
  eventKey: string;
  status: AssessmentEventStatus;
  created: boolean;
  updated: boolean;
}

export interface EventRegistrationResult {
  registrationId: string;
  eventId: string;
  athleteId: string | null;
  status: AssessmentEventRegistrationStatus;
  created: boolean;
  updated: boolean;
}

export interface FoundingPackageResult {
  packageId: string;
  athleteId: string;
  packageKey: string;
  status: FoundingAthletePackageStatus;
  paymentStatus: FoundingAthletePaymentStatus;
  created: boolean;
  updated: boolean;
}

export interface SponsorReadinessResult {
  recordId: string;
  athleteId: string;
  readinessKey: string;
  status: SponsorReadinessStatus;
  created: boolean;
  updated: boolean;
}

export interface PilotProofMetricsResult {
  metricsId: string;
  cohortId: string | null;
  metricDate: string;
  created: boolean;
  updated: boolean;
  snapshot: SafePilotProofMetrics;
}

export interface ConversionFunnel {
  interested: number;
  registered: number;
  attended: number;
  assessmentCompleted: number;
  passportPublished: number;
  shareLinkCreated: number;
  sponsorReady: number;
  packageActiveOrCompleted: number;
}

export interface MissingProofItem {
  key: string;
  label: string;
  severity: "info" | "warning";
}

export interface InvestorProofSummary {
  headline: string;
  wedgeStage: string;
  proofHighlights: string[];
  revenueNote: string;
  pipelineNote: string;
}

/** Public/operator-safe registration — no contact PII */
export interface SafeEventRegistration {
  id: string;
  eventId: string;
  athleteId: string | null;
  prospectName: string | null;
  sport: string | null;
  graduationYear: string | null;
  status: AssessmentEventRegistrationStatus;
  source: string | null;
  createdAt: string;
}

export interface SafePilotProofMetrics {
  metricDate: string;
  paidAthletesCount: number;
  interestedAthletesCount: number;
  registeredAthletesCount: number;
  completedProfilesCount: number;
  completedAssessmentsCount: number;
  publishedPassportsCount: number;
  shareLinksCreatedCount: number;
  sponsorReadyAthletesCount: number;
  offlineRevenueCents: number;
  sponsorPipelineCents: number;
}

export interface SafeSponsorReadinessRecord {
  id: string;
  athleteId: string;
  passportId: string | null;
  readinessKey: string;
  status: SponsorReadinessStatus;
  sponsorCategories: string[];
  brandSafeSummary: string | null;
  recommendedCampaignTypes: string[];
  deliverableReadiness: Record<string, unknown>;
  riskFlags: string[];
  missingItems: string[];
  approvalStatus: string;
}

export interface SafeFoundingPackage {
  id: string;
  athleteId: string;
  packageKey: string;
  packageName: string;
  status: FoundingAthletePackageStatus;
  paymentStatus: FoundingAthletePaymentStatus;
  priceCents: number | null;
  depositAmountCents: number | null;
  deliverables: string[];
  completedDeliverables: string[];
  passportId: string | null;
  assessmentReportId: string | null;
  shareLinkId: string | null;
}

export interface PilotProofDashboard {
  cohort: PilotCohortRow | null;
  counts: {
    enrolledAthletes: number;
    activeEvents: number;
    foundingPackages: number;
    sponsorReadinessRecords: number;
  };
  assessmentEvents: AssessmentEventRow[];
  registrations: SafeEventRegistration[];
  foundingPackages: SafeFoundingPackage[];
  sponsorReadinessRecords: SafeSponsorReadinessRecord[];
  latestMetrics: SafePilotProofMetrics | null;
  conversionFunnel: ConversionFunnel;
  missingProofItems: MissingProofItem[];
  investorProofSummary: InvestorProofSummary;
}

export interface SeedDemoPilotProofResult {
  cohortId: string;
  eventId: string;
  enrollmentId: string;
  registrationId: string;
  packageId: string;
  sponsorReadinessId: string | null;
  metricsId: string;
  created: boolean;
}
