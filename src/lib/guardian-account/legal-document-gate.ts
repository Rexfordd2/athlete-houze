/**
 * Legal-document configuration gate for guardian-controlled private storage.
 *
 * No placeholder versions. No default "v1". Missing, expired, unapproved, or
 * hash-mismatched documents fail closed. Does not invent Terms, Privacy, or
 * parental consent language.
 */

import type { CounselApprovalStatus, LegalDocumentReference } from "./types";

export type GuardianLegalDocumentsEnv = {
  NODE_ENV?: string;
  LEGAL_TERMS_DOCUMENT_ID?: string;
  LEGAL_TERMS_VERSION?: string;
  LEGAL_TERMS_CONTENT_HASH?: string;
  LEGAL_PRIVACY_DOCUMENT_ID?: string;
  LEGAL_PRIVACY_VERSION?: string;
  LEGAL_PRIVACY_CONTENT_HASH?: string;
  LEGAL_GUARDIAN_APPROVAL_DOCUMENT_ID?: string;
  LEGAL_GUARDIAN_APPROVAL_VERSION?: string;
  LEGAL_GUARDIAN_APPROVAL_CONTENT_HASH?: string;
  LEGAL_DOCUMENTS_EFFECTIVE_AT?: string;
  LEGAL_COUNSEL_APPROVAL_STATUS?: string;
};

export type GuardianLegalGateStatus =
  | {
      ready: true;
      terms: LegalDocumentReference;
      privacy: LegalDocumentReference;
      guardianApproval: LegalDocumentReference;
      effectiveDate: string;
      counselApprovalStatus: "approved";
    }
  | {
      ready: false;
      missing: string[];
      reasonCodes: string[];
      explanation: string;
    };

const PLACEHOLDER_PATTERN =
  /^(v1|1(\.0)?|placeholder|terms-placeholder|privacy-placeholder|draft|todo|tbd)/i;

function trim(value: string | undefined): string {
  return value?.trim() ?? "";
}

function isIsoTimestamp(value: string): boolean {
  if (!value) return false;
  return Number.isFinite(Date.parse(value));
}

function isSha256Hex(value: string): boolean {
  return /^[a-f0-9]{64}$/i.test(value);
}

function parseCounselStatus(raw: string): CounselApprovalStatus | null {
  const value = raw.trim().toLowerCase();
  if (
    value === "not_submitted" ||
    value === "pending_review" ||
    value === "approved" ||
    value === "rejected" ||
    value === "expired"
  ) {
    return value;
  }
  return null;
}

function rejectPlaceholderVersion(version: string, label: string): string | null {
  if (!version) return `${label} missing`;
  if (PLACEHOLDER_PATTERN.test(version)) {
    return `${label} rejects placeholder/default versions`;
  }
  return null;
}

function buildReference(input: {
  documentId: string;
  version: string;
  effectiveDate: string;
  contentHash: string;
  counselApprovalStatus: CounselApprovalStatus;
}): LegalDocumentReference {
  return {
    documentId: input.documentId,
    version: input.version,
    effectiveDate: input.effectiveDate,
    contentHash: input.contentHash.toLowerCase(),
    counselApprovalStatus: input.counselApprovalStatus,
  };
}

/**
 * Evaluate whether required legal documents are configured for private storage.
 * Fail closed on any missing, placeholder, unapproved, expired, or hash issue.
 */
export function readGuardianLegalDocumentGate(
  env: GuardianLegalDocumentsEnv = process.env,
): GuardianLegalGateStatus {
  const missing: string[] = [];
  const reasonCodes: string[] = [];

  const termsId = trim(env.LEGAL_TERMS_DOCUMENT_ID);
  const termsVersion = trim(env.LEGAL_TERMS_VERSION);
  const termsHash = trim(env.LEGAL_TERMS_CONTENT_HASH);
  const privacyId = trim(env.LEGAL_PRIVACY_DOCUMENT_ID);
  const privacyVersion = trim(env.LEGAL_PRIVACY_VERSION);
  const privacyHash = trim(env.LEGAL_PRIVACY_CONTENT_HASH);
  const guardianId = trim(env.LEGAL_GUARDIAN_APPROVAL_DOCUMENT_ID);
  const guardianVersion = trim(env.LEGAL_GUARDIAN_APPROVAL_VERSION);
  const guardianHash = trim(env.LEGAL_GUARDIAN_APPROVAL_CONTENT_HASH);
  const effectiveDate = trim(env.LEGAL_DOCUMENTS_EFFECTIVE_AT);
  const counselRaw = trim(env.LEGAL_COUNSEL_APPROVAL_STATUS);

  if (!termsId) missing.push("LEGAL_TERMS_DOCUMENT_ID");
  if (!termsVersion) missing.push("LEGAL_TERMS_VERSION");
  if (!termsHash) missing.push("LEGAL_TERMS_CONTENT_HASH");
  if (!privacyId) missing.push("LEGAL_PRIVACY_DOCUMENT_ID");
  if (!privacyVersion) missing.push("LEGAL_PRIVACY_VERSION");
  if (!privacyHash) missing.push("LEGAL_PRIVACY_CONTENT_HASH");
  if (!guardianId) missing.push("LEGAL_GUARDIAN_APPROVAL_DOCUMENT_ID");
  if (!guardianVersion) missing.push("LEGAL_GUARDIAN_APPROVAL_VERSION");
  if (!guardianHash) missing.push("LEGAL_GUARDIAN_APPROVAL_CONTENT_HASH");
  if (!effectiveDate) missing.push("LEGAL_DOCUMENTS_EFFECTIVE_AT");
  if (!counselRaw) missing.push("LEGAL_COUNSEL_APPROVAL_STATUS");

  for (const [version, label] of [
    [termsVersion, "LEGAL_TERMS_VERSION"],
    [privacyVersion, "LEGAL_PRIVACY_VERSION"],
    [guardianVersion, "LEGAL_GUARDIAN_APPROVAL_VERSION"],
  ] as const) {
    const placeholderIssue = rejectPlaceholderVersion(version, label);
    if (placeholderIssue && version) {
      reasonCodes.push("legal_placeholder_rejected");
      missing.push(placeholderIssue);
    }
  }

  for (const [hash, label] of [
    [termsHash, "LEGAL_TERMS_CONTENT_HASH"],
    [privacyHash, "LEGAL_PRIVACY_CONTENT_HASH"],
    [guardianHash, "LEGAL_GUARDIAN_APPROVAL_CONTENT_HASH"],
  ] as const) {
    if (hash && !isSha256Hex(hash)) {
      reasonCodes.push("legal_hash_mismatch");
      missing.push(`${label} must be sha256 hex`);
    }
  }

  if (effectiveDate && !isIsoTimestamp(effectiveDate)) {
    missing.push("LEGAL_DOCUMENTS_EFFECTIVE_AT (invalid timestamp)");
  } else if (effectiveDate && Date.parse(effectiveDate) > Date.now()) {
    reasonCodes.push("legal_documents_not_effective");
    missing.push("LEGAL_DOCUMENTS_EFFECTIVE_AT is in the future");
  }

  const counsel = parseCounselStatus(counselRaw);
  if (counselRaw && !counsel) {
    missing.push("LEGAL_COUNSEL_APPROVAL_STATUS (invalid)");
  } else if (counsel && counsel !== "approved") {
    reasonCodes.push("legal_documents_unapproved");
    missing.push(`counsel status is ${counsel}`);
  }

  if (missing.length > 0 || reasonCodes.length > 0) {
    return {
      ready: false,
      missing,
      reasonCodes: reasonCodes.length
        ? Array.from(new Set(reasonCodes))
        : ["legal_documents_not_configured"],
      explanation:
        "Required Terms, Privacy, and guardian-approval documents are not configured with operator-approved versions and content hashes. Saved private profiles stay closed. Session-only tools remain available.",
    };
  }

  return {
    ready: true,
    terms: buildReference({
      documentId: termsId,
      version: termsVersion,
      effectiveDate,
      contentHash: termsHash,
      counselApprovalStatus: "approved",
    }),
    privacy: buildReference({
      documentId: privacyId,
      version: privacyVersion,
      effectiveDate,
      contentHash: privacyHash,
      counselApprovalStatus: "approved",
    }),
    guardianApproval: buildReference({
      documentId: guardianId,
      version: guardianVersion,
      effectiveDate,
      contentHash: guardianHash,
      counselApprovalStatus: "approved",
    }),
    effectiveDate,
    counselApprovalStatus: "approved",
  };
}

export function matchesDocumentHash(
  reference: LegalDocumentReference,
  expectedHash: string,
): boolean {
  return reference.contentHash.toLowerCase() === expectedHash.trim().toLowerCase();
}

export const GUARDIAN_LEGAL_GATE_EXPLANATION =
  "Private profile saving requires operator-approved Terms, Privacy, and guardian-approval documents with version IDs, effective dates, and content hashes. Those records are not configured for this deployment.";
