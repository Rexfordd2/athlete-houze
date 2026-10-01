import type {
  CustomerDiscoveryInterviewRow,
  GtmContactRow,
  OutreachDraftRow,
  PartnerPipelineRecordRow,
  PilotCommitmentRow,
} from "@/db/schema/gtm-proof";

export type GtmContactType = GtmContactRow["contactType"];
export type GtmContactStatus = GtmContactRow["status"];
export type GtmRelationshipStrength = NonNullable<
  GtmContactRow["relationshipStrength"]
>;
export type DiscoveryInterviewSegment =
  CustomerDiscoveryInterviewRow["segment"];
export type DiscoveryInterviewStatus = CustomerDiscoveryInterviewRow["status"];
export type PartnerType = PartnerPipelineRecordRow["partnerType"];
export type PartnerPipelineStage = PartnerPipelineRecordRow["stage"];
export type PartnerPriority = PartnerPipelineRecordRow["priority"];
export type PilotCommitmentType = PilotCommitmentRow["commitmentType"];
export type PilotCommitmentStatus = PilotCommitmentRow["status"];
export type CommitmentEvidenceType = PilotCommitmentRow["evidenceType"];
export type OutreachAudience = OutreachDraftRow["audience"];
export type OutreachDraftType = OutreachDraftRow["draftType"];
export type OutreachChannel = OutreachDraftRow["channel"];
export type OutreachDraftStatus = OutreachDraftRow["status"];

export const DEMO_GTM_SEED_KEY = "demo-gtm-proof";

export interface GtmContactResult {
  contactId: string;
  contactKey: string;
  contactType: GtmContactType;
  status: GtmContactStatus;
  created: boolean;
  updated: boolean;
  contact: SafeGtmContact;
}

export interface DiscoveryInterviewResult {
  interviewId: string;
  interviewKey: string;
  segment: DiscoveryInterviewSegment;
  status: DiscoveryInterviewStatus;
  created: boolean;
  updated: boolean;
  interview: SafeDiscoveryInterview;
}

export interface PartnerPipelineResult {
  partnerId: string;
  partnerKey: string;
  partnerType: PartnerType;
  stage: PartnerPipelineStage;
  created: boolean;
  updated: boolean;
  partner: SafePartnerPipelineRecord;
}

export interface PilotCommitmentResult {
  commitmentId: string;
  commitmentKey: string;
  commitmentType: PilotCommitmentType;
  status: PilotCommitmentStatus;
  isRevenueConfirmed: boolean;
  created: boolean;
  updated: boolean;
  commitment: SafePilotCommitment;
}

export interface OutreachDraftResult {
  draftId: string;
  audience: OutreachAudience;
  draftType: OutreachDraftType;
  status: OutreachDraftStatus;
  created: boolean;
  draft: SafeOutreachDraft;
}

export interface GtmProofMetricsResult {
  metricsId: string;
  metricKey: string;
  metricDate: string;
  cohortId: string | null;
  created: boolean;
  updated: boolean;
  snapshot: SafeGtmProofMetrics;
}

export interface SafeGtmContact {
  id: string;
  contactKey: string;
  contactType: GtmContactType;
  displayName: string;
  organizationName: string | null;
  roleTitle: string | null;
  location: string | null;
  source: string | null;
  status: GtmContactStatus;
  relationshipStrength: GtmRelationshipStrength | null;
  createdAt: string;
}

export interface SafeDiscoveryInterview {
  id: string;
  contactId: string | null;
  interviewKey: string;
  segment: DiscoveryInterviewSegment;
  status: DiscoveryInterviewStatus;
  interviewDate: string | null;
  painScore: number | null;
  willingnessToPayScore: number | null;
  urgencyScore: number | null;
  trustScore: number | null;
  summary: string | null;
  keyPains: string[];
  objections: string[];
  requestedFeatures: string[];
  followUpNeeded: boolean;
  createdAt: string;
}

export interface SafePartnerPipelineRecord {
  id: string;
  partnerKey: string;
  partnerType: PartnerType;
  name: string;
  primaryContactId: string | null;
  stage: PartnerPipelineStage;
  priority: PartnerPriority;
  estimatedValueCents: number | null;
  probability: number | null;
  targetCloseDate: string | null;
  nextStep: string | null;
  createdAt: string;
}

export interface SafePilotCommitment {
  id: string;
  commitmentKey: string;
  commitmentType: PilotCommitmentType;
  contactId: string | null;
  partnerId: string | null;
  cohortId: string | null;
  athleteId: string | null;
  packageId: string | null;
  status: PilotCommitmentStatus;
  amountCents: number | null;
  isRevenueConfirmed: boolean;
  evidenceType: CommitmentEvidenceType;
  evidenceSummary: string | null;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
}

export interface SafeOutreachDraft {
  id: string;
  contactId: string | null;
  partnerId: string | null;
  audience: OutreachAudience;
  draftType: OutreachDraftType;
  channel: OutreachChannel;
  title: string;
  body: string;
  status: OutreachDraftStatus;
  createdAt: string;
}

export interface SafeGtmProofMetrics {
  metricKey: string;
  metricDate: string;
  interviewsCompletedCount: number;
  parentInterviewsCount: number;
  athleteInterviewsCount: number;
  coachInterviewsCount: number;
  sponsorInterviewsCount: number;
  qualifiedContactsCount: number;
  foundingReservationsCount: number;
  activePackagesCount: number;
  completedPassportsCount: number;
  publishedPassportsCount: number;
  pilotCommitmentsCount: number;
  sponsorPipelineCount: number;
  sponsorLoiCount: number;
  confirmedRevenueCents: number;
  pipelineValueCents: number;
}

export interface ContactSegmentSummary {
  segment: GtmContactType;
  count: number;
  qualified: number;
}

export interface ConversionMilestone {
  key: string;
  label: string;
  achieved: boolean;
  count: number;
}

export interface MissingProofItem {
  key: string;
  label: string;
  severity: "info" | "warning";
}

export interface GtmInvestorProofSummary {
  proven: string[];
  notProvenYet: string[];
  missingEvidence: string[];
  nextProofActions: string[];
}

export interface GtmProofDashboard {
  latestMetrics: SafeGtmProofMetrics | null;
  contacts: SafeGtmContact[];
  contactSummary: ContactSegmentSummary[];
  discoveryInterviews: SafeDiscoveryInterview[];
  partnerPipeline: SafePartnerPipelineRecord[];
  pilotCommitments: SafePilotCommitment[];
  outreachDrafts: SafeOutreachDraft[];
  conversionMilestones: ConversionMilestone[];
  investorProofSummary: GtmInvestorProofSummary;
  missingProofChecklist: MissingProofItem[];
}

export interface SeedDemoGtmProofResult {
  contactIds: string[];
  interviewIds: string[];
  partnerIds: string[];
  commitmentIds: string[];
  draftIds: string[];
  metricsId: string;
  created: boolean;
}

export class BlankGtmContactError extends Error {
  constructor() {
    super("Contact requires displayName or email/phone");
    this.name = "BlankGtmContactError";
  }
}

export class InvalidInterviewScoreError extends Error {
  constructor(field: string) {
    super(`${field} must be between 1 and 5`);
    this.name = "InvalidInterviewScoreError";
  }
}

export class InvalidProbabilityError extends Error {
  constructor() {
    super("probability must be between 0 and 100");
    this.name = "InvalidProbabilityError";
  }
}

export class RevenueConfirmationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RevenueConfirmationError";
  }
}

export class UnsafeOutreachLanguageError extends Error {
  constructor() {
    super("Outreach draft contains unsafe guarantee language");
    this.name = "UnsafeOutreachLanguageError";
  }
}
