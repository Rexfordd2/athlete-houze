/**
 * Client-safe guardian-account exports (no server-only, no secrets).
 */

export {
  AGE_BAND_OPTIONS,
  controlModelForAgeBand,
  isAccountAgeBand,
  mayBeginSavedAccountOnboarding,
  resolveAgeBandEntry,
  type AgeBandEntryDecision,
} from "./age-band-entry";

export {
  ALL_CONSENT_SCOPES,
  CONSENT_SCOPE_LABELS,
  disabledScopes,
  isConsentScopeEnabledForPhase,
  isModelTrainingAllowed,
} from "./consent-scopes";

export {
  ADULT_CAPABILITIES,
  ATHLETE_EDITABLE_FIELDS,
  DISABLED_DISCLOSURE_SCOPES,
  GUARDIAN_CAPABILITIES,
  GUARDIAN_EDITABLE_FIELDS,
  MINOR_CAPABILITIES,
  MINOR_FORBIDDEN_CAPABILITIES,
  PRIVATE_STORAGE_SCOPE,
  SUPPORT_ACCESS_POLICY,
  isDisclosureScopeDisabled,
  minorMayPublishOrShare,
  partyMayEventually,
} from "./permissions";

export {
  ADULT_TRANSITION_PREVIEW_NOTICE,
  ASSURANCE_LABELS,
  DELETION_RETENTION_NOTICE,
  EXPORT_UNAVAILABLE_NOTICE,
  INVITATION_EMAIL_SUBJECT,
  attemptAutomaticAdultTransition,
  defaultGuardianAssuranceAfterAttestation,
  invitationSubjectContainsAthleteData,
  wouldOrphanMinorProfile,
} from "./notices";

export { PRIVACY_REQUEST_STATUSES } from "./privacy-request-statuses";

export type {
  AccountAgeBand,
  AssuranceStatus,
  ConsentScope,
  MembershipControlModel,
  ReadinessLabel,
} from "./types";
