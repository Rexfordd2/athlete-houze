/**
 * Consent scopes for guardian-controlled accounts.
 *
 * Only private_profile_storage may be considered in this phase. Every other
 * scope remains disabled and unbundled from storage approval.
 */

import type { ConsentScope } from "./types";
import {
  DISABLED_DISCLOSURE_SCOPES,
  PRIVATE_STORAGE_SCOPE,
} from "./permissions";

export const ALL_CONSENT_SCOPES: readonly ConsentScope[] = [
  "private_profile_storage",
  "coach_disclosure",
  "recruiter_disclosure",
  "public_profile",
  "sponsor_discovery",
  "marketing_communications",
  "research_or_model_training",
] as const;

export const CONSENT_SCOPE_LABELS: Record<ConsentScope, string> = {
  private_profile_storage: "Private profile storage",
  coach_disclosure: "Coach disclosure",
  recruiter_disclosure: "Recruiter disclosure",
  public_profile: "Public athlete profile",
  sponsor_discovery: "Sponsor discovery",
  marketing_communications: "Marketing communications",
  research_or_model_training: "Research or model training",
};

export function isConsentScopeEnabledForPhase(scope: ConsentScope): boolean {
  return scope === PRIVATE_STORAGE_SCOPE;
}

export function assertScopeNotBundled(
  accepted: readonly ConsentScope[],
): { ok: true } | { ok: false; reason: string } {
  const unique = new Set(accepted);
  if (unique.size !== accepted.length) {
    return { ok: false, reason: "Duplicate consent scopes are not allowed." };
  }
  for (const scope of accepted) {
    if (scope !== PRIVATE_STORAGE_SCOPE && !isConsentScopeEnabledForPhase(scope)) {
      return {
        ok: false,
        reason: `${CONSENT_SCOPE_LABELS[scope]} cannot be accepted in this phase and cannot be bundled with private storage.`,
      };
    }
  }
  return { ok: true };
}

export function disabledScopes(): readonly ConsentScope[] {
  return DISABLED_DISCLOSURE_SCOPES;
}

/** Model training on athlete data is never permitted. */
export function isModelTrainingAllowed(): false {
  return false;
}
