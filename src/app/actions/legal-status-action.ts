"use server";

/**
 * Isolated legal-status Server Action.
 * Kept as a thin fallback transport; Save Board prefers the lightweight
 * `/api/football/legal-status` route so Workers never evaluate the football
 * page's ownership/claim action module graph for a status check.
 */
import {
  buildLegalOnboardingStatusResult,
  normalizeLegalOnboardingStatusResult,
  retryableLegalStatusError,
  type LegalOnboardingStatusResult,
} from "@/lib/privacy/legal-onboarding-status";

export async function getLegalOnboardingStatusAction(): Promise<LegalOnboardingStatusResult> {
  try {
    return normalizeLegalOnboardingStatusResult(
      buildLegalOnboardingStatusResult(process.env),
    );
  } catch {
    return retryableLegalStatusError("legal_status_unavailable");
  }
}
