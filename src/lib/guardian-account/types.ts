/**
 * Guardian-controlled account domain contracts.
 *
 * Opaque IDs only. In-memory adapters may hold these for tests; production
 * persistence is intentionally unavailable in this phase.
 */

import type { GuardianAccountFlagKey } from "./feature-flags";

export type { GuardianAccountFlagKey };

/** Stable opaque identifier — never place in public URLs with PII meaning. */
export type OpaqueId = string;

export type AccountPartyKind =
  | "guardian"
  | "minor_athlete"
  | "adult_athlete"
  | "support_operator";

export type AccountAgeBand = "under_13" | "ages_13_17" | "ages_18_plus";

export type RelationshipStatus =
  | "pending"
  | "active"
  | "revoked"
  | "paused"
  | "superseded";

export type MembershipControlModel =
  | "guardian_controlled"
  | "self_controlled"
  | "blocked_under_13";

export type AssuranceStatus =
  | "email_control_verified"
  | "guardian_relationship_attested"
  | "guardian_approval_recorded"
  | "identity_assurance_not_configured";

export type ConsentScope =
  | "private_profile_storage"
  | "coach_disclosure"
  | "recruiter_disclosure"
  | "public_profile"
  | "sponsor_discovery"
  | "marketing_communications"
  | "research_or_model_training";

export type ConsentEventType =
  | "requested"
  | "viewed"
  | "accepted"
  | "declined"
  | "revoked"
  | "superseded"
  | "expired";

export type PrivacyRequestType =
  | "export"
  | "correction"
  | "deletion"
  | "revoke_approval"
  | "pause_access";

export type PrivacyRequestStatus =
  | "requested"
  | "identity_check_required"
  | "approved"
  | "processing"
  | "completed"
  | "partially_denied_with_reason"
  | "cancelled";

export type OwnershipTransitionStatus =
  | "requested"
  | "awaiting_adult_attestation"
  | "awaiting_reauthentication"
  | "awaiting_legal_acceptance"
  | "awaiting_counsel_configuration"
  | "completed"
  | "cancelled"
  | "blocked";

export type CounselApprovalStatus =
  | "not_submitted"
  | "pending_review"
  | "approved"
  | "rejected"
  | "expired";

export type MigrationPersistenceStatus =
  | "not_authorized"
  | "schema_proposed"
  | "preview_only"
  | "production_ready";

export type ReadinessLabel =
  | "Ready"
  | "Information needed"
  | "Pending guardian action"
  | "Pending approved policy documents"
  | "Disabled"
  | "Not connected";

export interface AccountParty {
  id: OpaqueId;
  kind: AccountPartyKind;
  /** Clerk subject when authenticated — never treat as guardian identity proof. */
  authSubjectId: OpaqueId | null;
  /** Email control only — not legal-guardian verification. */
  emailControlVerified: boolean;
  displayLabel: string;
  createdAt: string;
}

export interface FamilyAccount {
  id: OpaqueId;
  createdByPartyId: OpaqueId;
  status: "active" | "paused" | "closed";
  createdAt: string;
}

export interface GuardianRelationship {
  id: OpaqueId;
  familyAccountId: OpaqueId;
  guardianPartyId: OpaqueId;
  athleteMembershipId: OpaqueId;
  status: RelationshipStatus;
  relationshipAttestedAt: string | null;
  assuranceStatuses: AssuranceStatus[];
  createdAt: string;
  revokedAt: string | null;
}

export interface AthleteMembership {
  id: OpaqueId;
  familyAccountId: OpaqueId | null;
  athletePartyId: OpaqueId;
  ageBand: AccountAgeBand;
  controlModel: MembershipControlModel;
  accessStatus: "active" | "paused" | "blocked" | "pending_invite";
  createdAt: string;
}

export interface LegalDocumentReference {
  documentId: string;
  version: string;
  effectiveDate: string;
  contentHash: string;
  counselApprovalStatus: CounselApprovalStatus;
}

export interface ConsentGrant {
  id: OpaqueId;
  familyAccountId: OpaqueId | null;
  subjectMembershipId: OpaqueId;
  scope: ConsentScope;
  status: "active" | "revoked" | "expired" | "declined" | "none";
  legalDocuments: LegalDocumentReference[];
  acceptedEventId: OpaqueId | null;
  revokedEventId: OpaqueId | null;
  updatedAt: string;
}

export interface ConsentEvent {
  id: OpaqueId;
  familyAccountId: OpaqueId | null;
  actorPartyId: OpaqueId;
  subjectMembershipId: OpaqueId;
  scope: ConsentScope;
  eventType: ConsentEventType;
  legalDocuments: LegalDocumentReference[];
  documentContentHashes: string[];
  eventTimestamp: string;
  applicationReleaseSha: string | null;
  reasonCode: string | null;
  previousEventId: OpaqueId | null;
}

export interface PrivacyRequest {
  id: OpaqueId;
  familyAccountId: OpaqueId | null;
  requesterPartyId: OpaqueId;
  subjectMembershipId: OpaqueId;
  requestType: PrivacyRequestType;
  status: PrivacyRequestStatus;
  reasonCode: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  /** Preview label — production persistence is disabled in this phase. */
  previewOnly: true;
}

export interface OwnershipTransition {
  id: OpaqueId;
  familyAccountId: OpaqueId;
  athleteMembershipId: OpaqueId;
  initiatedByPartyId: OpaqueId;
  status: OwnershipTransitionStatus;
  adultAttestedAt: string | null;
  reauthenticatedAt: string | null;
  legalAcceptedAt: string | null;
  completedAt: string | null;
  reasonCode: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SecurityAuditEvent {
  id: OpaqueId;
  familyAccountId: OpaqueId | null;
  actorPartyId: OpaqueId | null;
  subjectMembershipId: OpaqueId | null;
  action: string;
  reasonCode: string | null;
  metadata: Record<string, string | number | boolean | null>;
  createdAt: string;
}

export interface GuardianInvitation {
  id: OpaqueId;
  familyAccountId: OpaqueId;
  issuedByPartyId: OpaqueId;
  athleteMembershipId: OpaqueId;
  /** SHA-256 hash only — never store raw token. */
  tokenHash: string;
  status: "open" | "accepted" | "expired" | "revoked" | "consumed";
  expiresAt: string;
  acceptedAt: string | null;
  deliveryIdempotencyKey: string;
  createdAt: string;
}

export type EligibilityReasonCode =
  | "eligible"
  | "under_13_blocked"
  | "age_band_missing"
  | "guardian_required"
  | "guardian_relationship_inactive"
  | "guardian_approval_missing"
  | "guardian_approval_revoked"
  | "adult_control_required"
  | "legal_documents_not_configured"
  | "legal_documents_unapproved"
  | "legal_placeholder_rejected"
  | "legal_hash_mismatch"
  | "feature_flag_disabled"
  | "production_persistence_unavailable"
  | "deletion_hold"
  | "revocation_hold"
  | "access_paused"
  | "assurance_not_configured"
  | "client_supplied_ids_rejected"
  | "sharing_disabled"
  | "migration_not_authorized";

export interface PrivateProfileEligibilityResult {
  eligible: boolean;
  reasonCodes: EligibilityReasonCode[];
  missingRequirements: string[];
  blockingFeatureFlags: GuardianAccountFlagKey[];
  activeController: "guardian" | "adult_athlete" | "none";
  consentStatus: ConsentGrant["status"] | "none";
  legalDocumentStatus: "ready" | "pending_legal_approval" | "misconfigured";
  migrationStatus: MigrationPersistenceStatus;
  assuranceStatus: AssuranceStatus[];
}
