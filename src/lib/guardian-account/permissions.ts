/**
 * Centralized guardian-account permissions matrix.
 *
 * Deny by default. Capabilities listed here describe eventual product
 * permissions; runtime still requires feature flags, legal gates, and
 * eligibility evaluation before any private write.
 */

import type { AccountPartyKind, ConsentScope } from "./types";

export type GuardianCapability =
  | "create_family_account"
  | "invite_minor_athlete"
  | "review_data_categories"
  | "approve_private_storage"
  | "reject_private_storage"
  | "view_minor_private_profile"
  | "edit_permitted_profile_fields"
  | "revoke_approval"
  | "request_export"
  | "request_correction"
  | "request_deletion"
  | "initiate_adult_ownership_transition";

export type MinorCapability =
  | "accept_guardian_invitation"
  | "view_own_profile"
  | "edit_athlete_controlled_fields"
  | "request_guardian_review"
  | "request_correction"
  | "request_deletion";

export type AdultCapability =
  | "control_private_profile"
  | "manage_privacy_choices"
  | "request_correction"
  | "request_export"
  | "request_deletion";

export type ForbiddenMinorCapability =
  | "create_independently_controlled_saved_profile"
  | "remove_controlling_guardian"
  | "approve_public_disclosure"
  | "publish_profile"
  | "share_with_recruiters"
  | "share_with_coaches"
  | "share_with_sponsors"
  | "activate_automated_outreach"
  | "execute_nil_deal"
  | "change_or_fabricate_consent_records";

export const GUARDIAN_CAPABILITIES: readonly GuardianCapability[] = [
  "create_family_account",
  "invite_minor_athlete",
  "review_data_categories",
  "approve_private_storage",
  "reject_private_storage",
  "view_minor_private_profile",
  "edit_permitted_profile_fields",
  "revoke_approval",
  "request_export",
  "request_correction",
  "request_deletion",
  "initiate_adult_ownership_transition",
] as const;

export const MINOR_CAPABILITIES: readonly MinorCapability[] = [
  "accept_guardian_invitation",
  "view_own_profile",
  "edit_athlete_controlled_fields",
  "request_guardian_review",
  "request_correction",
  "request_deletion",
] as const;

export const ADULT_CAPABILITIES: readonly AdultCapability[] = [
  "control_private_profile",
  "manage_privacy_choices",
  "request_correction",
  "request_export",
  "request_deletion",
] as const;

export const MINOR_FORBIDDEN_CAPABILITIES: readonly ForbiddenMinorCapability[] = [
  "create_independently_controlled_saved_profile",
  "remove_controlling_guardian",
  "approve_public_disclosure",
  "publish_profile",
  "share_with_recruiters",
  "share_with_coaches",
  "share_with_sponsors",
  "activate_automated_outreach",
  "execute_nil_deal",
  "change_or_fabricate_consent_records",
] as const;

/** Sharing / disclosure scopes that remain disabled in this phase. */
export const DISABLED_DISCLOSURE_SCOPES: readonly ConsentScope[] = [
  "coach_disclosure",
  "recruiter_disclosure",
  "public_profile",
  "sponsor_discovery",
  "marketing_communications",
  "research_or_model_training",
] as const;

export const PRIVATE_STORAGE_SCOPE: ConsentScope = "private_profile_storage";

/** Athlete-controlled field allowlist (eventual). Everything else denied. */
export const ATHLETE_EDITABLE_FIELDS = [
  "preferred_position",
  "preferred_contact_window",
  "session_goals",
] as const;

/** Guardian-editable field allowlist (eventual). */
export const GUARDIAN_EDITABLE_FIELDS = [
  "preferred_position",
  "preferred_contact_window",
  "session_goals",
  "guardian_notes_internal",
] as const;

/** Support impersonation / break-glass remain disabled. */
export const SUPPORT_ACCESS_POLICY = {
  unrestrictedAdminAccess: false,
  supportImpersonationEnabled: false,
  breakGlassAccessEnabled: false,
  futureRequirements: [
    "least_privilege",
    "explicitly_authorized",
    "time_bounded",
    "reason_coded",
    "audited",
    "revocable",
  ] as const,
} as const;

export function partyMayEventually(
  kind: AccountPartyKind,
  capability: string,
): boolean {
  if (kind === "guardian") {
    return (GUARDIAN_CAPABILITIES as readonly string[]).includes(capability);
  }
  if (kind === "minor_athlete") {
    if ((MINOR_FORBIDDEN_CAPABILITIES as readonly string[]).includes(capability)) {
      return false;
    }
    return (MINOR_CAPABILITIES as readonly string[]).includes(capability);
  }
  if (kind === "adult_athlete") {
    return (ADULT_CAPABILITIES as readonly string[]).includes(capability);
  }
  // Operators have no unrestricted access in this foundation.
  return false;
}

export function isDisclosureScopeDisabled(scope: ConsentScope): boolean {
  if (scope === PRIVATE_STORAGE_SCOPE) return false;
  return (DISABLED_DISCLOSURE_SCOPES as readonly ConsentScope[]).includes(scope);
}

export function minorMayPublishOrShare(): false {
  return false;
}
