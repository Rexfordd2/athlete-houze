/**
 * Typed fail-closed error when production legal documents are not configured.
 * Must not be presented as a missing athlete profile.
 */

export const LEGAL_CONFIGURATION_ERROR_CODE = "LEGAL_CONFIGURATION_ERROR" as const;

export type LegalConfigurationReasonCode =
  | "legal_documents_not_configured"
  | "legal_placeholder_rejected"
  | "legal_hash_missing"
  | "legal_hash_invalid"
  | "legal_hash_mismatch"
  | "legal_approval_basis_invalid"
  | "legal_effective_date_invalid"
  | "legal_effective_date_in_future";

export class LegalConfigurationError extends Error {
  readonly code = LEGAL_CONFIGURATION_ERROR_CODE;
  readonly reasonCodes: LegalConfigurationReasonCode[];
  readonly missing: string[];

  constructor(input: {
    message: string;
    reasonCodes?: LegalConfigurationReasonCode[];
    missing?: string[];
  }) {
    super(input.message);
    this.name = "LegalConfigurationError";
    this.reasonCodes = input.reasonCodes?.length
      ? input.reasonCodes
      : ["legal_documents_not_configured"];
    this.missing = input.missing ?? [];
  }
}

export function isLegalConfigurationError(
  err: unknown,
): err is LegalConfigurationError {
  return (
    err instanceof LegalConfigurationError ||
    (typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code: unknown }).code === LEGAL_CONFIGURATION_ERROR_CODE)
  );
}
