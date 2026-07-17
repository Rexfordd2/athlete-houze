/**
 * Serializable legal-onboarding status contract for Save Board.
 * Every path terminates as ready | action_required | retryable_error.
 * Unknown / unexpected shapes fail closed (never READY).
 */

import {
  PLACEHOLDER_PRIVACY_VERSION,
  PLACEHOLDER_TERMS_VERSION,
  PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE,
  readLegalDocumentsStatus,
  toPublicLegalDocumentsView,
  type LegalDocumentsEnv,
  type LegalDocumentsStatus,
} from "./legal-documents";
import type { AgeGateValue } from "./types";

export type LegalOnboardingRequiredStep =
  | "age_attestation"
  | "guardian_consent"
  | "terms_acceptance"
  | "privacy_acceptance"
  | "other_supported_requirement";

export type LegalStatusErrorCode =
  | "legal_status_unavailable"
  | "legal_status_transport_failed"
  | "legal_status_invalid_payload"
  | "legal_status_clerk_unavailable"
  | "legal_status_database_unavailable"
  | "legal_status_unknown";

export type LegalOnboardingStatusResult =
  | {
      ok: true;
      state: "ready";
      statusLoaded: true;
      mode: LegalDocumentsStatus["mode"];
      privacyVersion: string;
      termsVersion: string;
      pendingLegalReview: boolean;
      privateOnboardingAllowed: true;
      message: string;
    }
  | {
      ok: true;
      state: "action_required";
      statusLoaded: true;
      requiredStep: LegalOnboardingRequiredStep;
      mode: LegalDocumentsStatus["mode"];
      privacyVersion: string;
      termsVersion: string;
      pendingLegalReview: boolean;
      privateOnboardingAllowed: false;
      message: string;
    }
  | {
      ok: false;
      state: "retryable_error";
      statusLoaded: true;
      errorCode: LegalStatusErrorCode;
      message: string;
    };

export const LEGAL_STATUS_RETRYABLE_MESSAGE =
  "Could not verify document status. Retry to continue. Anonymous preview remains available.";

const SAFE_ERROR_CODES = new Set<string>([
  "legal_status_unavailable",
  "legal_status_transport_failed",
  "legal_status_invalid_payload",
  "legal_status_clerk_unavailable",
  "legal_status_database_unavailable",
  "legal_status_unknown",
]);

export function retryableLegalStatusError(
  errorCode: LegalStatusErrorCode = "legal_status_unavailable",
): Extract<LegalOnboardingStatusResult, { state: "retryable_error" }> {
  const code = SAFE_ERROR_CODES.has(errorCode)
    ? errorCode
    : "legal_status_unknown";
  return {
    ok: false,
    state: "retryable_error",
    statusLoaded: true,
    errorCode: code as LegalStatusErrorCode,
    message: LEGAL_STATUS_RETRYABLE_MESSAGE,
  };
}

/**
 * Build the authoritative server status from env / document readiness.
 * No Clerk identity, no Neon, no ownership side effects.
 */
export function buildLegalOnboardingStatusResult(
  env: LegalDocumentsEnv = process.env,
): LegalOnboardingStatusResult {
  try {
    const status = readLegalDocumentsStatus(env);
    const view = toPublicLegalDocumentsView(status, env);

    if (view.privateOnboardingAllowed) {
      return {
        ok: true,
        state: "ready",
        statusLoaded: true,
        mode: view.mode,
        privacyVersion: view.privacyVersion,
        termsVersion: view.termsVersion,
        pendingLegalReview: view.pendingLegalReview,
        privateOnboardingAllowed: true,
        message: view.message,
      };
    }

    return {
      ok: true,
      state: "action_required",
      statusLoaded: true,
      requiredStep: "other_supported_requirement",
      mode: view.mode,
      privacyVersion: view.privacyVersion,
      termsVersion: view.termsVersion,
      pendingLegalReview: view.pendingLegalReview,
      privateOnboardingAllowed: false,
      message: PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE,
    };
  } catch {
    return retryableLegalStatusError("legal_status_unavailable");
  }
}

/** Fail-closed normalizer for any wire payload (including undefined). */
export function normalizeLegalOnboardingStatusResult(
  raw: unknown,
): LegalOnboardingStatusResult {
  if (!raw || typeof raw !== "object") {
    return retryableLegalStatusError("legal_status_invalid_payload");
  }
  const value = raw as Record<string, unknown>;
  if (value.statusLoaded !== true) {
    return retryableLegalStatusError("legal_status_invalid_payload");
  }
  if (value.state === "ready" && value.ok === true) {
    if (value.privateOnboardingAllowed !== true) {
      return retryableLegalStatusError("legal_status_invalid_payload");
    }
    const privacyVersion =
      typeof value.privacyVersion === "string" && value.privacyVersion.trim()
        ? value.privacyVersion
        : PLACEHOLDER_PRIVACY_VERSION;
    const termsVersion =
      typeof value.termsVersion === "string" && value.termsVersion.trim()
        ? value.termsVersion
        : PLACEHOLDER_TERMS_VERSION;
    return {
      ok: true,
      state: "ready",
      statusLoaded: true,
      mode: value.mode === "configured" ? "configured" : "pending_legal_review",
      privacyVersion,
      termsVersion,
      pendingLegalReview: Boolean(value.pendingLegalReview),
      privateOnboardingAllowed: true,
      message:
        typeof value.message === "string" && value.message.trim()
          ? value.message
          : "Document versions are configured for this deployment.",
    };
  }
  if (value.state === "action_required" && value.ok === true) {
    const step = value.requiredStep;
    const requiredStep: LegalOnboardingRequiredStep =
      step === "age_attestation" ||
      step === "guardian_consent" ||
      step === "terms_acceptance" ||
      step === "privacy_acceptance" ||
      step === "other_supported_requirement"
        ? step
        : "other_supported_requirement";
    return {
      ok: true,
      state: "action_required",
      statusLoaded: true,
      requiredStep,
      mode: value.mode === "configured" ? "configured" : "pending_legal_review",
      privacyVersion:
        typeof value.privacyVersion === "string" && value.privacyVersion.trim()
          ? value.privacyVersion
          : PLACEHOLDER_PRIVACY_VERSION,
      termsVersion:
        typeof value.termsVersion === "string" && value.termsVersion.trim()
          ? value.termsVersion
          : PLACEHOLDER_TERMS_VERSION,
      pendingLegalReview: Boolean(value.pendingLegalReview),
      privateOnboardingAllowed: false,
      message:
        typeof value.message === "string" && value.message.trim()
          ? value.message
          : PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE,
    };
  }
  if (value.state === "retryable_error" && value.ok === false) {
    const code =
      typeof value.errorCode === "string" && SAFE_ERROR_CODES.has(value.errorCode)
        ? (value.errorCode as LegalStatusErrorCode)
        : "legal_status_unknown";
    return retryableLegalStatusError(code);
  }
  return retryableLegalStatusError("legal_status_invalid_payload");
}

export type SaveBoardFormLegalInput = {
  ageGate: AgeGateValue | "";
  termsAcknowledged: boolean;
  privacyNoticeAcknowledged: boolean;
  youthPath: boolean;
  guardianAcknowledged: boolean;
  unlockAcknowledged: boolean;
  noMassOutreachAcknowledged: boolean;
  isSignedIn: boolean;
  isAuthLoaded: boolean;
};

export type SaveBoardLegalUiState =
  | { phase: "loading"; statusLoaded: false; canSubmitClaim: false }
  | {
      phase: "ready";
      statusLoaded: true;
      canSubmitClaim: true;
      privacyVersion: string;
      termsVersion: string;
      pendingLegalReview: boolean;
      ctaLabel: "Save board & continue";
    }
  | {
      phase: "action_required";
      statusLoaded: true;
      canSubmitClaim: false;
      requiredStep: LegalOnboardingRequiredStep;
      message: string;
      privacyVersion: string;
      termsVersion: string;
      pendingLegalReview: boolean;
      ctaLabel: "Save board & continue" | "Sign in to save";
    }
  | {
      phase: "retryable_error";
      statusLoaded: true;
      canSubmitClaim: false;
      errorCode: LegalStatusErrorCode;
      message: string;
      ctaLabel: "Retry document status";
    };

/**
 * Compose server document status + client acknowledgements into one UI state.
 * Never invents READY from an unknown/missing server result.
 */
export function deriveSaveBoardLegalUiState(
  serverStatus: LegalOnboardingStatusResult | null,
  form: SaveBoardFormLegalInput,
): SaveBoardLegalUiState {
  if (!serverStatus) {
    return { phase: "loading", statusLoaded: false, canSubmitClaim: false };
  }

  if (serverStatus.state === "retryable_error") {
    return {
      phase: "retryable_error",
      statusLoaded: true,
      canSubmitClaim: false,
      errorCode: serverStatus.errorCode,
      message: serverStatus.message,
      ctaLabel: "Retry document status",
    };
  }

  if (serverStatus.state === "action_required") {
    return {
      phase: "action_required",
      statusLoaded: true,
      canSubmitClaim: false,
      requiredStep: serverStatus.requiredStep,
      message: serverStatus.message,
      privacyVersion: serverStatus.privacyVersion,
      termsVersion: serverStatus.termsVersion,
      pendingLegalReview: serverStatus.pendingLegalReview,
      ctaLabel: "Save board & continue",
    };
  }

  // Server documents ready — still require auth + form acknowledgements.
  if (form.isAuthLoaded && !form.isSignedIn) {
    return {
      phase: "action_required",
      statusLoaded: true,
      canSubmitClaim: false,
      requiredStep: "other_supported_requirement",
      message: "Sign in to save your board to your account.",
      privacyVersion: serverStatus.privacyVersion,
      termsVersion: serverStatus.termsVersion,
      pendingLegalReview: serverStatus.pendingLegalReview,
      ctaLabel: "Sign in to save",
    };
  }

  if (!form.ageGate) {
    return {
      phase: "action_required",
      statusLoaded: true,
      canSubmitClaim: false,
      requiredStep: "age_attestation",
      message: "Select an age attestation before saving.",
      privacyVersion: serverStatus.privacyVersion,
      termsVersion: serverStatus.termsVersion,
      pendingLegalReview: serverStatus.pendingLegalReview,
      ctaLabel: "Save board & continue",
    };
  }

  if (form.ageGate === "under_thirteen" || form.ageGate === "prefer_not") {
    return {
      phase: "action_required",
      statusLoaded: true,
      canSubmitClaim: false,
      requiredStep: "age_attestation",
      message:
        form.ageGate === "under_thirteen"
          ? "Under-13 self-service saving is unavailable."
          : "Age attestation is required before saving a private board.",
      privacyVersion: serverStatus.privacyVersion,
      termsVersion: serverStatus.termsVersion,
      pendingLegalReview: serverStatus.pendingLegalReview,
      ctaLabel: "Save board & continue",
    };
  }

  if (!form.privacyNoticeAcknowledged) {
    return {
      phase: "action_required",
      statusLoaded: true,
      canSubmitClaim: false,
      requiredStep: "privacy_acceptance",
      message: "Acknowledge the current Privacy notice before saving.",
      privacyVersion: serverStatus.privacyVersion,
      termsVersion: serverStatus.termsVersion,
      pendingLegalReview: serverStatus.pendingLegalReview,
      ctaLabel: "Save board & continue",
    };
  }

  if (!form.termsAcknowledged) {
    return {
      phase: "action_required",
      statusLoaded: true,
      canSubmitClaim: false,
      requiredStep: "terms_acceptance",
      message: "Acknowledge the current Terms before saving.",
      privacyVersion: serverStatus.privacyVersion,
      termsVersion: serverStatus.termsVersion,
      pendingLegalReview: serverStatus.pendingLegalReview,
      ctaLabel: "Save board & continue",
    };
  }

  if (form.youthPath && !form.guardianAcknowledged) {
    return {
      phase: "action_required",
      statusLoaded: true,
      canSubmitClaim: false,
      requiredStep: "guardian_consent",
      message:
        "Parent/guardian path acknowledgment is required for high-school athletes before saving.",
      privacyVersion: serverStatus.privacyVersion,
      termsVersion: serverStatus.termsVersion,
      pendingLegalReview: serverStatus.pendingLegalReview,
      ctaLabel: "Save board & continue",
    };
  }

  if (!form.unlockAcknowledged || !form.noMassOutreachAcknowledged) {
    return {
      phase: "action_required",
      statusLoaded: true,
      canSubmitClaim: false,
      requiredStep: "other_supported_requirement",
      message: "Complete the save acknowledgements before continuing.",
      privacyVersion: serverStatus.privacyVersion,
      termsVersion: serverStatus.termsVersion,
      pendingLegalReview: serverStatus.pendingLegalReview,
      ctaLabel: "Save board & continue",
    };
  }

  return {
    phase: "ready",
    statusLoaded: true,
    canSubmitClaim: true,
    privacyVersion: serverStatus.privacyVersion,
    termsVersion: serverStatus.termsVersion,
    pendingLegalReview: serverStatus.pendingLegalReview,
    ctaLabel: "Save board & continue",
  };
}

/** Detect redacted / safe UI messages (no raw IDs, tokens, stack traces). */
export function isSafeLegalStatusUiMessage(message: string): boolean {
  if (!message || typeof message !== "string") return false;
  if (/sk_(live|test)_/i.test(message)) return false;
  if (/pk_(live|test)_/i.test(message)) return false;
  if (/bearer\s+/i.test(message)) return false;
  if (/user_[A-Za-z0-9]+/.test(message)) return false;
  if (/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i.test(message)) {
    return false;
  }
  if (/at\s+\S+\s+\(/i.test(message)) return false;
  return true;
}
