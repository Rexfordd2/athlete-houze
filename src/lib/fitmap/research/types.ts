import type { FitMapConfidence } from "../engine/types";

export const FITMAP_RESEARCH_PROVIDERS = [
  "college_scorecard",
  "ipeds",
  "ncaa",
  "ed_campus_safety",
  "census_acs",
  "noaa_climate",
  "bea_rpp",
  "official_school_url",
  "athlete_houze_review",
] as const;

export type FitMapResearchProviderId = (typeof FITMAP_RESEARCH_PROVIDERS)[number];

export const FITMAP_RESEARCH_EVIDENCE_CLASSES = [
  "declared",
  "observed",
  "inferred",
  "verified_feedback",
  "unverified",
] as const;

export type FitMapResearchEvidenceClass =
  (typeof FITMAP_RESEARCH_EVIDENCE_CLASSES)[number];

export const FITMAP_RESEARCH_FACT_KINDS = [
  "membership",
  "cost",
  "safety",
  "climate",
  "community",
  "price_parity",
  "campus",
  "staff",
  "scheme",
  "official_url",
  "other",
] as const;

export type FitMapResearchFactKind = (typeof FITMAP_RESEARCH_FACT_KINDS)[number];

export const FITMAP_RESEARCH_REVIEW_STATUSES = [
  "pending",
  "approved",
  "corrected",
  "stale",
  "rejected",
] as const;

export type FitMapResearchReviewStatus =
  (typeof FITMAP_RESEARCH_REVIEW_STATUSES)[number];

export const FITMAP_STAFF_CHANGE_KINDS = [
  "hired",
  "departed",
  "role_changed",
  "coordinator_changed",
  "position_coach_changed",
] as const;

export type FitMapStaffChangeKind = (typeof FITMAP_STAFF_CHANGE_KINDS)[number];

export const FITMAP_QUEUE_KINDS = [
  "source_stale",
  "staff_change",
  "conflicting_fact",
  "missing_source",
  "provider_failure",
  "unsafe_url",
] as const;

export type FitMapQueueKind = (typeof FITMAP_QUEUE_KINDS)[number];

export const FITMAP_QUEUE_STATUSES = [
  "open",
  "in_review",
  "approved",
  "rejected",
  "resolved",
] as const;

export type FitMapQueueStatus = (typeof FITMAP_QUEUE_STATUSES)[number];

export interface FitMapResearchSourceInput {
  provider: FitMapResearchProviderId;
  sourceUrl: string;
  sourceTitle: string;
  retrievedAt: string;
  dataYear?: string | null;
  applicableSeason?: string | null;
  evidenceClass: FitMapResearchEvidenceClass;
  confidence: FitMapConfidence;
  reviewerLabel?: string | null;
  staleAt?: string | null;
  recheckAfter?: string | null;
}

export interface FitMapResearchFactDraft {
  factKind: FitMapResearchFactKind;
  factKey: string;
  factValue: unknown;
}

export interface FitMapProviderRecord {
  source: FitMapResearchSourceInput;
  facts: FitMapResearchFactDraft[];
}

export interface FitMapProviderLookup {
  programProfileId?: string | null;
  organizationId?: string | null;
  schoolName?: string | null;
  ipedsId?: string | null;
  ncaaId?: string | null;
  state?: string | null;
  officialUrl?: string | null;
}

export type FitMapProviderFailureCode =
  | "missing_api_key"
  | "provider_failure"
  | "not_found"
  | "unsafe_url"
  | "unsupported";

export type FitMapProviderResult =
  | { ok: true; records: FitMapProviderRecord[] }
  | { ok: false; code: FitMapProviderFailureCode; message: string };

export interface FitMapResearchProvider {
  id: FitMapResearchProviderId;
  fetchRecords(
    lookup: FitMapProviderLookup,
    ctx?: { now?: Date },
  ): Promise<FitMapProviderResult>;
}

export interface FitMapResearchSourceRecord {
  id: string;
  programProfileId: string | null;
  provider: FitMapResearchProviderId;
  sourceUrl: string;
  sourceTitle: string;
  retrievedAt: string;
  dataYear: string | null;
  applicableSeason: string | null;
  evidenceClass: FitMapResearchEvidenceClass;
  confidence: FitMapConfidence;
  reviewerLabel: string | null;
  staleAt: string | null;
  recheckAfter: string | null;
  reviewStatus: FitMapResearchReviewStatus;
  idempotencyKey: string;
}

export interface FitMapResearchFactRecord {
  id: string;
  sourceId: string;
  programProfileId: string | null;
  factKind: FitMapResearchFactKind;
  factKey: string;
  factValue: unknown;
  reviewStatus: FitMapResearchReviewStatus;
  supersededAt: string | null;
}

export interface FitMapStaffChangeEventRecord {
  id: string;
  programProfileId: string;
  staffTenureId: string | null;
  sourceId: string | null;
  changeKind: FitMapStaffChangeKind;
  personIdentity: string;
  role: string;
  positionGroup: string | null;
  effectiveOn: string | null;
  alertMessage: string;
  reviewStatus: FitMapResearchReviewStatus;
}

export interface FitMapVerificationQueueRecord {
  id: string;
  programProfileId: string | null;
  queueKind: FitMapQueueKind;
  title: string;
  detail: string;
  status: FitMapQueueStatus;
  relatedSourceId: string | null;
  relatedFactId: string | null;
  relatedEventId: string | null;
}

export interface FitMapKnownStaffRow {
  id?: string;
  programProfileId?: string | null;
  personIdentity: string;
  role: string;
  positionGroup?: string | null;
  isActive: boolean;
  endedOn?: string | null;
}

export function isFitMapResearchProviderId(
  value: unknown,
): value is FitMapResearchProviderId {
  return (
    typeof value === "string" &&
    (FITMAP_RESEARCH_PROVIDERS as readonly string[]).includes(value)
  );
}

export function isFitMapResearchReviewStatus(
  value: unknown,
): value is FitMapResearchReviewStatus {
  return (
    typeof value === "string" &&
    (FITMAP_RESEARCH_REVIEW_STATUSES as readonly string[]).includes(value)
  );
}
