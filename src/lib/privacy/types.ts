import {
  PLACEHOLDER_PRIVACY_VERSION,
  PLACEHOLDER_TERMS_VERSION,
} from "./legal-documents";

/** @deprecated Prefer getCurrentLegalDocumentVersions() — kept for non-prod placeholder fallback. */
export const PRIVACY_POLICY_VERSION = PLACEHOLDER_PRIVACY_VERSION;
/** @deprecated Prefer getCurrentLegalDocumentVersions() — kept for non-prod placeholder fallback. */
export const TERMS_POLICY_VERSION = PLACEHOLDER_TERMS_VERSION;

export const CONSENT_RECORD_VERSION = "consent-v1" as const;

export type AgeGateValue =
  | "thirteen_plus"
  | "under_thirteen"
  | "prefer_not";

export type ConsentSource =
  | "football_save"
  | "progressive_guardian"
  | "privacy_page"
  | "privacy_request"
  | "participant_setup";

export type DsarRequestType = "delete" | "export";

export type DsarRequestStatus =
  | "received"
  | "in_review"
  | "completed"
  | "rejected";

export interface ConsentRecordInput {
  source: ConsentSource;
  sessionId?: string | null;
  athleteId?: string | null;
  youthPath?: boolean;
  guardianAcknowledged?: boolean;
  ageGate?: AgeGateValue | null;
  /** Privacy policy / notice version acknowledged. */
  policyVersion?: string;
  /** Terms version acknowledged. */
  termsVersion?: string;
  metadata?: Record<string, unknown>;
}

export interface ConsentRecord {
  id: string;
  source: ConsentSource;
  version: string;
  policyVersion: string;
  termsVersion: string;
  sessionId: string | null;
  athleteId: string | null;
  youthPath: boolean;
  guardianAcknowledged: boolean;
  ageGate: AgeGateValue | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface DsarRequestInput {
  requestType: DsarRequestType;
  contactEmail: string;
  athleteRef?: string | null;
  sessionId?: string | null;
  notes?: string | null;
  metadata?: Record<string, unknown>;
}

export interface DsarRequest {
  id: string;
  requestType: DsarRequestType;
  status: DsarRequestStatus;
  contactEmail: string;
  athleteRef: string | null;
  sessionId: string | null;
  notes: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}
