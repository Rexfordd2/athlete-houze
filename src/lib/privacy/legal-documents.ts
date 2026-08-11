/**
 * Production legal-document readiness (operator-configured, not a compliance claim).
 *
 * Required when NODE_ENV=production before private athlete profile/board saves:
 * - LEGAL_PRIVACY_VERSION
 * - LEGAL_TERMS_VERSION
 * - LEGAL_APPROVED_AT (ISO-8601 timestamp)
 * - LEGAL_APPROVED_BY (operator/counsel contact label — not shown as "legally approved")
 *
 * Marketing / anonymous preview stay available when unset. Placeholder pages must
 * say pending legal review unless configured.
 */

export const PLACEHOLDER_PRIVACY_VERSION = "placeholder-v1" as const;
export const PLACEHOLDER_TERMS_VERSION = "terms-placeholder-v1" as const;

/** Honest message when production legal configuration is missing. */
export const PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE =
  "Private athlete profile saving is unavailable until approved Privacy and Terms documents are configured for this deployment. Anonymous preview remains available. This is not a compliance determination.";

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
    }
  | {
      ready: false;
      mode: "pending_legal_review";
      privacyVersion: typeof PLACEHOLDER_PRIVACY_VERSION;
      termsVersion: typeof PLACEHOLDER_TERMS_VERSION;
      missing: string[];
      reason: string;
    };

export type LegalDocumentsEnv = {
  NODE_ENV?: string;
  LEGAL_PRIVACY_VERSION?: string;
  LEGAL_TERMS_VERSION?: string;
  LEGAL_APPROVED_AT?: string;
  LEGAL_APPROVED_BY?: string;
};

function trimEnv(value: string | undefined): string {
  return value?.trim() ?? "";
}

function isIsoTimestamp(value: string): boolean {
  if (!value) return false;
  const ms = Date.parse(value);
  return Number.isFinite(ms);
}

/** Read operator-configured legal document versions from env (or placeholders). */
export function readLegalDocumentsStatus(
  env: LegalDocumentsEnv = process.env,
): LegalDocumentsStatus {
  const privacyVersion = trimEnv(env.LEGAL_PRIVACY_VERSION);
  const termsVersion = trimEnv(env.LEGAL_TERMS_VERSION);
  const approvedAt = trimEnv(env.LEGAL_APPROVED_AT);
  const approvedBy = trimEnv(env.LEGAL_APPROVED_BY);

  const missing: string[] = [];
  if (!privacyVersion) missing.push("LEGAL_PRIVACY_VERSION");
  if (!termsVersion) missing.push("LEGAL_TERMS_VERSION");
  if (!approvedAt) missing.push("LEGAL_APPROVED_AT");
  else if (!isIsoTimestamp(approvedAt)) missing.push("LEGAL_APPROVED_AT (invalid timestamp)");
  if (!approvedBy) missing.push("LEGAL_APPROVED_BY");

  if (missing.length > 0) {
    return {
      ready: false,
      mode: "pending_legal_review",
      privacyVersion: PLACEHOLDER_PRIVACY_VERSION,
      termsVersion: PLACEHOLDER_TERMS_VERSION,
      missing,
      reason:
        "Privacy and Terms are pending legal review. Placeholder notices are not final policy text.",
    };
  }

  // Reject placeholder strings as "configured" — do not silently treat placeholders as final.
  if (
    privacyVersion === PLACEHOLDER_PRIVACY_VERSION ||
    termsVersion === PLACEHOLDER_TERMS_VERSION ||
    /^placeholder/i.test(privacyVersion) ||
    /^terms-placeholder/i.test(termsVersion)
  ) {
    return {
      ready: false,
      mode: "pending_legal_review",
      privacyVersion: PLACEHOLDER_PRIVACY_VERSION,
      termsVersion: PLACEHOLDER_TERMS_VERSION,
      missing: ["LEGAL_* versions must not use placeholder values"],
      reason:
        "Configured LEGAL_* versions still use placeholder values. Private onboarding stays closed until non-placeholder document versions are set.",
    };
  }

  return {
    ready: true,
    mode: "configured",
    privacyVersion,
    termsVersion,
    approvedAt,
    approvedBy,
  };
}

export function isProductionLegalEnv(
  env: LegalDocumentsEnv = process.env,
): boolean {
  return env.NODE_ENV === "production";
}

/**
 * Private onboarding (durable board / private profile save) requires configured
 * legal documents in production. Non-production may use pending placeholders.
 */
export function isPrivateOnboardingLegalAllowed(
  env: LegalDocumentsEnv = process.env,
): boolean {
  const status = readLegalDocumentsStatus(env);
  if (status.ready) return true;
  return !isProductionLegalEnv(env);
}

export function getPrivateOnboardingLegalBlockReason(
  env: LegalDocumentsEnv = process.env,
): string | null {
  if (isPrivateOnboardingLegalAllowed(env)) return null;
  return PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE;
}

export class PrivateOnboardingLegalBlockedError extends Error {
  constructor(message = PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE) {
    super(message);
    this.name = "PrivateOnboardingLegalBlockedError";
  }
}

export function assertPrivateOnboardingLegalReady(
  env: LegalDocumentsEnv = process.env,
): LegalDocumentsStatus {
  const status = readLegalDocumentsStatus(env);
  if (!isPrivateOnboardingLegalAllowed(env)) {
    throw new PrivateOnboardingLegalBlockedError();
  }
  return status;
}

export function getCurrentLegalDocumentVersions(
  env: LegalDocumentsEnv = process.env,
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
  | { ok: false; reason: string } {
  if (!input.legalStatus.ready && input.isProduction) {
    return { ok: false, reason: PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE };
  }

  const privacyVersion = input.legalStatus.privacyVersion;
  const termsVersion = input.legalStatus.termsVersion;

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
  env: LegalDocumentsEnv = process.env,
): {
  mode: LegalDocumentsStatus["mode"];
  privacyVersion: string;
  termsVersion: string;
  pendingLegalReview: boolean;
  privateOnboardingAllowed: boolean;
  message: string;
} {
  const pendingLegalReview = status.mode === "pending_legal_review";
  return {
    mode: status.mode,
    privacyVersion: status.privacyVersion,
    termsVersion: status.termsVersion,
    pendingLegalReview,
    privateOnboardingAllowed: status.ready || !isProductionLegalEnv(env),
    message: pendingLegalReview
      ? "This notice is pending legal review and is not final policy text."
      : `Document versions for this deployment: Privacy ${status.privacyVersion}, Terms ${status.termsVersion}. Version labels are operator configuration — not a compliance claim.`,
  };
}
