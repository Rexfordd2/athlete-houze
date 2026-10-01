/**
 * Production legal-document readiness (operator-configured, not a compliance claim).
 *
 * Delegates to readPolicyConfiguration() — the single server-authoritative source.
 * Placeholder versions are never treated as approved.
 */

import {
  LEGAL_CONFIGURATION_ERROR_CODE,
  LegalConfigurationError,
} from "./legal-configuration-error";
import {
  isPlaceholderPolicyVersion,
  isProductionLegalEnv,
  readPolicyConfiguration,
  type PolicyConfigurationEnv,
} from "./policy-configuration";

export {
  PLACEHOLDER_PRIVACY_VERSION,
  PLACEHOLDER_TERMS_VERSION,
  isPlaceholderPolicyVersion,
  isProductionLegalEnv,
} from "./policy-configuration";
export type { PolicyConfigurationEnv as LegalDocumentsEnv } from "./policy-configuration";

/** Honest message when production legal configuration is missing. */
export const PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE =
  "Private athlete profile saving is paused until Privacy and Terms are available. Anonymous preview remains available.";

export interface LegalDocumentsConfig {
  privacyVersion: string;
  termsVersion: string;
  approvedAt: string;
  approvedBy: string;
}

export type LegalDocumentsStatus =
  | {
      ready: true;
      mode: "configured";
      privacyVersion: string;
      termsVersion: string;
      approvedAt: string;
      /** Internal only — never render as public legal approval language. */
      approvedBy: string;
      privacyPublicUrl?: string;
      termsPublicUrl?: string;
      privacyContentHash?: string;
      termsContentHash?: string;
      effectiveDate?: string;
    }
  | {
      ready: false;
      mode: "pending_legal_review";
      /** Empty when unconfigured — never a placeholder version id. */
      privacyVersion: string;
      termsVersion: string;
      missing: string[];
      reason: string;
      code?: typeof LEGAL_CONFIGURATION_ERROR_CODE;
      reasonCodes?: string[];
    };

export function readLegalDocumentsStatus(
  env: PolicyConfigurationEnv = process.env,
): LegalDocumentsStatus {
  const config = readPolicyConfiguration(env);
  if (config.ready) {
    return {
      ready: true,
      mode: "configured",
      privacyVersion: config.privacy.version,
      termsVersion: config.terms.version,
      approvedAt: config.approvedAt,
      approvedBy: config.approvedBy,
      privacyPublicUrl: config.privacy.publicUrl,
      termsPublicUrl: config.terms.publicUrl,
      privacyContentHash: config.privacy.contentHash,
      termsContentHash: config.terms.contentHash,
      effectiveDate: config.privacy.effectiveDate,
    };
  }
  return {
    ready: false,
    mode: "pending_legal_review",
    privacyVersion: "",
    termsVersion: "",
    missing: config.missing,
    reason: config.reason,
    code: config.code,
    reasonCodes: config.reasonCodes,
  };
}

/**
 * Private onboarding (durable board / private profile save) requires configured
 * legal documents in production. Non-production may proceed without treating
 * placeholders as approved.
 */
export function isPrivateOnboardingLegalAllowed(
  env: PolicyConfigurationEnv = process.env,
): boolean {
  const status = readLegalDocumentsStatus(env);
  if (status.ready) return true;
  return !isProductionLegalEnv(env);
}

export function getPrivateOnboardingLegalBlockReason(
  env: PolicyConfigurationEnv = process.env,
): string | null {
  if (isPrivateOnboardingLegalAllowed(env)) return null;
  return PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE;
}

export class PrivateOnboardingLegalBlockedError extends LegalConfigurationError {
  constructor(
    message = PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE,
    status: LegalDocumentsStatus = readLegalDocumentsStatus(),
  ) {
    super({
      message,
      reasonCodes:
        !status.ready && status.reasonCodes?.length
          ? (status.reasonCodes as LegalConfigurationError["reasonCodes"])
          : ["legal_documents_not_configured"],
      missing: !status.ready ? status.missing : [],
    });
    this.name = "PrivateOnboardingLegalBlockedError";
  }
}

export function assertPrivateOnboardingLegalReady(
  env: PolicyConfigurationEnv = process.env,
): LegalDocumentsStatus {
  const status = readLegalDocumentsStatus(env);
  if (!isPrivateOnboardingLegalAllowed(env)) {
    throw new PrivateOnboardingLegalBlockedError(
      PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE,
      status,
    );
  }
  return status;
}

export function getCurrentLegalDocumentVersions(
  env: PolicyConfigurationEnv = process.env,
): { privacyVersion: string; termsVersion: string; mode: LegalDocumentsStatus["mode"] } {
  const status = readLegalDocumentsStatus(env);
  return {
    privacyVersion: status.privacyVersion,
    termsVersion: status.termsVersion,
    mode: status.mode,
  };
}

/** True when stored acknowledgement matches the current document versions. */
export function hasCurrentLegalAcknowledgement(input: {
  acknowledgedPrivacyVersion?: string | null;
  acknowledgedTermsVersion?: string | null;
  currentPrivacyVersion: string;
  currentTermsVersion: string;
}): boolean {
  const privacy = input.acknowledgedPrivacyVersion?.trim() ?? "";
  const terms = input.acknowledgedTermsVersion?.trim() ?? "";
  if (!privacy || !terms) return false;
  if (
    isPlaceholderPolicyVersion(privacy) ||
    isPlaceholderPolicyVersion(terms)
  ) {
    return false;
  }
  return (
    privacy === input.currentPrivacyVersion &&
    terms === input.currentTermsVersion
  );
}

export type PrivateProfileSaveLegalGateInput = {
  unlockAcknowledged: boolean;
  youthPath: boolean;
  guardianAcknowledged: boolean;
  termsAcknowledged: boolean;
  privacyNoticeAcknowledged: boolean;
  acknowledgedPrivacyVersion?: string | null;
  acknowledgedTermsVersion?: string | null;
  legalStatus: LegalDocumentsStatus;
  isProduction: boolean;
};

/**
 * Legal / acknowledgement half of private profile save (age + guardian checked elsewhere).
 */
export function evaluatePrivateProfileSaveLegalGate(
  input: PrivateProfileSaveLegalGateInput,
):
  | { ok: true; privacyVersion: string; termsVersion: string }
  | { ok: false; reason: string; code?: typeof LEGAL_CONFIGURATION_ERROR_CODE } {
  if (!input.legalStatus.ready && input.isProduction) {
    return {
      ok: false,
      reason: PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE,
      code: LEGAL_CONFIGURATION_ERROR_CODE,
    };
  }

  const privacyVersion = input.legalStatus.privacyVersion;
  const termsVersion = input.legalStatus.termsVersion;

  if (input.isProduction && (!privacyVersion || !termsVersion)) {
    return {
      ok: false,
      reason: PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE,
      code: LEGAL_CONFIGURATION_ERROR_CODE,
    };
  }

  if (!input.unlockAcknowledged) {
    return {
      ok: false,
      reason: "Confirm what saving unlocks before continuing.",
    };
  }

  if (!input.privacyNoticeAcknowledged) {
    return {
      ok: false,
      reason: "Acknowledge the current Privacy notice before saving a private profile.",
    };
  }

  if (!input.termsAcknowledged) {
    return {
      ok: false,
      reason: "Acknowledge the current Terms before saving a private profile.",
    };
  }

  if (input.legalStatus.ready) {
    if (
      !hasCurrentLegalAcknowledgement({
        acknowledgedPrivacyVersion: input.acknowledgedPrivacyVersion,
        acknowledgedTermsVersion: input.acknowledgedTermsVersion,
        currentPrivacyVersion: privacyVersion,
        currentTermsVersion: termsVersion,
      })
    ) {
      return {
        ok: false,
        reason:
          "Privacy or Terms versions changed. Review the current notices and renew acknowledgement before saving.",
      };
    }
  }

  if (input.youthPath && !input.guardianAcknowledged) {
    return {
      ok: false,
      reason:
        "Parent/guardian path acknowledgment is required for high-school athletes before saving.",
    };
  }

  return { ok: true, privacyVersion, termsVersion };
}

/** Public-safe status for Privacy/Terms pages and save UI (no approval marketing language). */
export function toPublicLegalDocumentsView(
  status: LegalDocumentsStatus,
  env: PolicyConfigurationEnv = process.env,
): {
  mode: LegalDocumentsStatus["mode"];
  privacyVersion: string;
  termsVersion: string;
  pendingLegalReview: boolean;
  privateOnboardingAllowed: boolean;
  message: string;
  privacyPublicUrl?: string;
  termsPublicUrl?: string;
} {
  const pendingLegalReview = status.mode === "pending_legal_review";
  return {
    mode: status.mode,
    privacyVersion: status.ready ? status.privacyVersion : "",
    termsVersion: status.ready ? status.termsVersion : "",
    pendingLegalReview,
    privateOnboardingAllowed: status.ready || !isProductionLegalEnv(env),
    message: pendingLegalReview
      ? "Approved Privacy and Terms documents are not configured for this deployment. Private profile saving stays closed until operator-approved policy documents are available."
      : "Current Privacy and Terms notices apply to this account.",
    privacyPublicUrl: status.ready ? status.privacyPublicUrl : undefined,
    termsPublicUrl: status.ready ? status.termsPublicUrl : undefined,
  };
}
