/**
 * Server-authoritative Privacy / Terms configuration.
 *
 * Uses existing LEGAL_* environment variable names. Never treats placeholder
 * versions as approved. Public URLs default to the in-app /privacy and /terms
 * pages. Content hashes use LEGAL_PRIVACY_CONTENT_HASH / LEGAL_TERMS_CONTENT_HASH.
 */

import {
  CANONICAL_PRIVACY_POLICY_BODY,
  CANONICAL_PRIVACY_POLICY_SHA256,
  CANONICAL_PRIVACY_POLICY_VERSION,
  CANONICAL_TERMS_OF_USE_BODY,
  CANONICAL_TERMS_OF_USE_SHA256,
  CANONICAL_TERMS_OF_USE_VERSION,
} from "@/legal/canonical-bodies.generated";
import {
  LEGAL_CONFIGURATION_ERROR_CODE,
  LegalConfigurationError,
  type LegalConfigurationReasonCode,
} from "./legal-configuration-error";
import { hashPolicyBody } from "./hash-policy-body";

export const POLICY_PUBLIC_PATHS = {
  privacy: "/privacy",
  terms: "/terms",
} as const;

export type PolicyDocumentType = "privacy" | "terms";

export type PolicyDocument = {
  documentType: PolicyDocumentType;
  publicUrl: string;
  version: string;
  effectiveDate: string;
  contentHash: string;
  documentId: string;
};

export type PolicyConfigurationEnv = {
  NODE_ENV?: string;
  SITE_URL?: string;
  LEGAL_PRIVACY_VERSION?: string;
  LEGAL_TERMS_VERSION?: string;
  LEGAL_APPROVED_AT?: string;
  LEGAL_APPROVED_BY?: string;
  LEGAL_DOCUMENTS_EFFECTIVE_AT?: string;
  LEGAL_PRIVACY_CONTENT_HASH?: string;
  LEGAL_TERMS_CONTENT_HASH?: string;
  LEGAL_PRIVACY_DOCUMENT_ID?: string;
  LEGAL_TERMS_DOCUMENT_ID?: string;
  LEGAL_APPROVAL_BASIS?: string;
};

export type PolicyConfiguration =
  | {
      ready: true;
      privacy: PolicyDocument;
      terms: PolicyDocument;
      approvedAt: string;
      /** Internal only — never render as public legal approval language. */
      approvedBy: string;
    }
  | {
      ready: false;
      code: typeof LEGAL_CONFIGURATION_ERROR_CODE;
      reasonCodes: LegalConfigurationReasonCode[];
      missing: string[];
      reason: string;
    };

/** Rejected as "configured" — never mark these as approved. */
export const PLACEHOLDER_PRIVACY_VERSION = "placeholder-v1" as const;
export const PLACEHOLDER_TERMS_VERSION = "terms-placeholder-v1" as const;

const PLACEHOLDER_VERSION_PATTERN =
  /^(v1|1(\.0)?|placeholder|terms-placeholder|privacy-placeholder|draft|todo|tbd)/i;

const SHA256_HEX = /^[a-f0-9]{64}$/i;

/** SHA-256 of empty string — unit-test fixture only, never a production default. */
export const TEST_POLICY_CONTENT_HASH =
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855" as const;

/** Complete non-placeholder fixture for unit tests. Not a production default. */
export const TEST_CONFIGURED_LEGAL_ENV: Required<
  Pick<
    PolicyConfigurationEnv,
    | "NODE_ENV"
    | "LEGAL_PRIVACY_VERSION"
    | "LEGAL_TERMS_VERSION"
    | "LEGAL_APPROVED_AT"
    | "LEGAL_APPROVED_BY"
    | "LEGAL_DOCUMENTS_EFFECTIVE_AT"
    | "LEGAL_PRIVACY_CONTENT_HASH"
    | "LEGAL_TERMS_CONTENT_HASH"
    | "LEGAL_PRIVACY_DOCUMENT_ID"
    | "LEGAL_TERMS_DOCUMENT_ID"
    | "LEGAL_APPROVAL_BASIS"
  >
> = {
  NODE_ENV: "production",
  LEGAL_PRIVACY_VERSION: "privacy-2026-07-14",
  LEGAL_TERMS_VERSION: "terms-2026-07-14",
  LEGAL_APPROVED_AT: "2026-07-14T12:00:00.000Z",
  LEGAL_APPROVED_BY: "ops@example.com",
  LEGAL_DOCUMENTS_EFFECTIVE_AT: "2026-08-10T00:00:00.000Z",
  LEGAL_PRIVACY_CONTENT_HASH: TEST_POLICY_CONTENT_HASH,
  LEGAL_TERMS_CONTENT_HASH: TEST_POLICY_CONTENT_HASH,
  LEGAL_PRIVACY_DOCUMENT_ID: "privacy",
  LEGAL_TERMS_DOCUMENT_ID: "terms",
  LEGAL_APPROVAL_BASIS: "founder_operator",
};

/** Production approval basis. Not a claim of attorney review. */
export const LEGAL_APPROVAL_BASIS_FOUNDER_OPERATOR = "founder_operator" as const;

export function applyTestConfiguredLegalEnv(
  stubEnv: (name: string, value: string) => void,
): void {
  for (const [key, value] of Object.entries(TEST_CONFIGURED_LEGAL_ENV)) {
    stubEnv(key, value);
  }
}

function trimEnv(value: string | undefined): string {
  return value?.trim() ?? "";
}

function isIsoTimestamp(value: string): boolean {
  if (!value) return false;
  return Number.isFinite(Date.parse(value));
}

export function isPlaceholderPolicyVersion(version: string): boolean {
  const value = version.trim();
  if (!value) return false;
  if (value === PLACEHOLDER_PRIVACY_VERSION || value === PLACEHOLDER_TERMS_VERSION) {
    return true;
  }
  return PLACEHOLDER_VERSION_PATTERN.test(value) || /^placeholder/i.test(value);
}

function publicOrigin(env: PolicyConfigurationEnv): string {
  const site = trimEnv(env.SITE_URL).replace(/\/+$/, "");
  return site || "";
}

function publicPolicyUrl(
  env: PolicyConfigurationEnv,
  path: (typeof POLICY_PUBLIC_PATHS)[PolicyDocumentType],
): string {
  const origin = publicOrigin(env);
  return origin ? `${origin}${path}` : path;
}

export function isProductionLegalEnv(
  env: PolicyConfigurationEnv = process.env,
): boolean {
  return env.NODE_ENV === "production";
}

/**
 * Read the single server-authoritative Privacy + Terms configuration.
 * Placeholder versions never produce ready: true.
 */
export function readPolicyConfiguration(
  env: PolicyConfigurationEnv = process.env,
): PolicyConfiguration {
  const privacyVersion = trimEnv(env.LEGAL_PRIVACY_VERSION);
  const termsVersion = trimEnv(env.LEGAL_TERMS_VERSION);
  const approvedAt = trimEnv(env.LEGAL_APPROVED_AT);
  const approvedBy = trimEnv(env.LEGAL_APPROVED_BY);
  const effectiveDate =
    trimEnv(env.LEGAL_DOCUMENTS_EFFECTIVE_AT) || approvedAt;
  const privacyHash = trimEnv(env.LEGAL_PRIVACY_CONTENT_HASH);
  const termsHash = trimEnv(env.LEGAL_TERMS_CONTENT_HASH);
  const privacyId = trimEnv(env.LEGAL_PRIVACY_DOCUMENT_ID) || "privacy";
  const termsId = trimEnv(env.LEGAL_TERMS_DOCUMENT_ID) || "terms";
  const approvalBasis = trimEnv(env.LEGAL_APPROVAL_BASIS);

  const missing: string[] = [];
  const reasonCodes: LegalConfigurationReasonCode[] = [];

  if (!privacyVersion) missing.push("LEGAL_PRIVACY_VERSION");
  if (!termsVersion) missing.push("LEGAL_TERMS_VERSION");
  if (!approvedAt) missing.push("LEGAL_APPROVED_AT");
  else if (!isIsoTimestamp(approvedAt)) {
    missing.push("LEGAL_APPROVED_AT");
    reasonCodes.push("legal_effective_date_invalid");
  }
  if (!approvedBy) missing.push("LEGAL_APPROVED_BY");
  if (!trimEnv(env.LEGAL_DOCUMENTS_EFFECTIVE_AT) && !approvedAt) {
    missing.push("LEGAL_DOCUMENTS_EFFECTIVE_AT");
  } else if (effectiveDate && !isIsoTimestamp(effectiveDate)) {
    missing.push("LEGAL_DOCUMENTS_EFFECTIVE_AT");
    reasonCodes.push("legal_effective_date_invalid");
  } else if (effectiveDate && Date.parse(effectiveDate) > Date.now()) {
    missing.push("LEGAL_DOCUMENTS_EFFECTIVE_AT");
    reasonCodes.push("legal_effective_date_in_future");
  }

  if (!approvalBasis) {
    missing.push("LEGAL_APPROVAL_BASIS");
    reasonCodes.push("legal_approval_basis_invalid");
  } else if (approvalBasis !== LEGAL_APPROVAL_BASIS_FOUNDER_OPERATOR) {
    missing.push("LEGAL_APPROVAL_BASIS");
    reasonCodes.push("legal_approval_basis_invalid");
  }

  if (!privacyHash) {
    missing.push("LEGAL_PRIVACY_CONTENT_HASH");
    reasonCodes.push("legal_hash_missing");
  } else if (!SHA256_HEX.test(privacyHash)) {
    missing.push("LEGAL_PRIVACY_CONTENT_HASH");
    reasonCodes.push("legal_hash_invalid");
  }
  if (!termsHash) {
    missing.push("LEGAL_TERMS_CONTENT_HASH");
    reasonCodes.push("legal_hash_missing");
  } else if (!SHA256_HEX.test(termsHash)) {
    missing.push("LEGAL_TERMS_CONTENT_HASH");
    reasonCodes.push("legal_hash_invalid");
  }

  const privacyHashNormalized = privacyHash.toLowerCase();
  const termsHashNormalized = termsHash.toLowerCase();
  const requiresCanonicalPrivacy =
    privacyVersion === CANONICAL_PRIVACY_POLICY_VERSION ||
    privacyHashNormalized === CANONICAL_PRIVACY_POLICY_SHA256;
  const requiresCanonicalTerms =
    termsVersion === CANONICAL_TERMS_OF_USE_VERSION ||
    termsHashNormalized === CANONICAL_TERMS_OF_USE_SHA256;

  if (requiresCanonicalPrivacy) {
    if (privacyVersion !== CANONICAL_PRIVACY_POLICY_VERSION) {
      missing.push("LEGAL_PRIVACY_VERSION");
      reasonCodes.push("legal_hash_mismatch");
    }
    if (
      !SHA256_HEX.test(privacyHash) ||
      privacyHashNormalized !== CANONICAL_PRIVACY_POLICY_SHA256 ||
      hashPolicyBody(CANONICAL_PRIVACY_POLICY_BODY) !== CANONICAL_PRIVACY_POLICY_SHA256
    ) {
      missing.push("LEGAL_PRIVACY_CONTENT_HASH");
      reasonCodes.push("legal_hash_mismatch");
    }
  }
  if (requiresCanonicalTerms) {
    if (termsVersion !== CANONICAL_TERMS_OF_USE_VERSION) {
      missing.push("LEGAL_TERMS_VERSION");
      reasonCodes.push("legal_hash_mismatch");
    }
    if (
      !SHA256_HEX.test(termsHash) ||
      termsHashNormalized !== CANONICAL_TERMS_OF_USE_SHA256 ||
      hashPolicyBody(CANONICAL_TERMS_OF_USE_BODY) !== CANONICAL_TERMS_OF_USE_SHA256
    ) {
      missing.push("LEGAL_TERMS_CONTENT_HASH");
      reasonCodes.push("legal_hash_mismatch");
    }
  }

  if (privacyVersion && isPlaceholderPolicyVersion(privacyVersion)) {
    reasonCodes.push("legal_placeholder_rejected");
    missing.push("LEGAL_PRIVACY_VERSION");
  }
  if (termsVersion && isPlaceholderPolicyVersion(termsVersion)) {
    reasonCodes.push("legal_placeholder_rejected");
    missing.push("LEGAL_TERMS_VERSION");
  }

  const uniqueMissing = [...new Set(missing)];
  const uniqueCodes = [
    ...new Set(
      reasonCodes.length ? reasonCodes : (["legal_documents_not_configured"] as const),
    ),
  ];

  if (uniqueMissing.length > 0 || uniqueCodes.includes("legal_placeholder_rejected")) {
    return {
      ready: false,
      code: LEGAL_CONFIGURATION_ERROR_CODE,
      reasonCodes: uniqueCodes,
      missing: uniqueMissing,
      reason:
        "Privacy and Terms are not configured with non-placeholder versions, an effective date, and content hashes. Private profile saving stays closed.",
    };
  }

  return {
    ready: true,
    privacy: {
      documentType: "privacy",
      publicUrl: publicPolicyUrl(env, POLICY_PUBLIC_PATHS.privacy),
      version: privacyVersion,
      effectiveDate,
      contentHash: privacyHash.toLowerCase(),
      documentId: privacyId,
    },
    terms: {
      documentType: "terms",
      publicUrl: publicPolicyUrl(env, POLICY_PUBLIC_PATHS.terms),
      version: termsVersion,
      effectiveDate,
      contentHash: termsHash.toLowerCase(),
      documentId: termsId,
    },
    approvedAt,
    approvedBy,
  };
}

export type LegalConfigurationHealthView = {
  ready: boolean;
  privateOnboardingAllowed: boolean;
  reasonCodes: string[];
  missing: string[];
  privacyVersion?: string;
  termsVersion?: string;
  privacyContentHash?: string;
  termsContentHash?: string;
  approvalBasis?: string;
  documentsEffectiveAt?: string;
};

/** Health/diagnostic view — env names, versions, and hashes only. No approved-by. */
export function toLegalConfigurationHealthView(
  env: PolicyConfigurationEnv = process.env,
): LegalConfigurationHealthView {
  const config = readPolicyConfiguration(env);
  const privateOnboardingAllowed = config.ready || !isProductionLegalEnv(env);
  if (config.ready) {
    return {
      ready: true,
      privateOnboardingAllowed: true,
      reasonCodes: [],
      missing: [],
      privacyVersion: config.privacy.version,
      termsVersion: config.terms.version,
      privacyContentHash: config.privacy.contentHash,
      termsContentHash: config.terms.contentHash,
      approvalBasis: LEGAL_APPROVAL_BASIS_FOUNDER_OPERATOR,
      documentsEffectiveAt: config.privacy.effectiveDate,
    };
  }
  return {
    ready: false,
    privateOnboardingAllowed,
    reasonCodes: [...config.reasonCodes],
    missing: [...config.missing],
  };
}

export function assertPolicyConfigurationReady(
  env: PolicyConfigurationEnv = process.env,
): Extract<PolicyConfiguration, { ready: true }> {
  const config = readPolicyConfiguration(env);
  if (config.ready) return config;
  if (!isProductionLegalEnv(env)) {
    throw new LegalConfigurationError({
      message: config.reason,
      reasonCodes: config.reasonCodes,
      missing: config.missing,
    });
  }
  throw new LegalConfigurationError({
    message: config.reason,
    reasonCodes: config.reasonCodes,
    missing: config.missing,
  });
}
