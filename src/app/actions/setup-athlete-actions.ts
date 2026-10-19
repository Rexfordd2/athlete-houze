"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  persistCanonicalAthleteSetup,
  isSetupAuthError,
  type CreateOwnedAthleteProfileResult,
} from "@/lib/auth/create-owned-athlete";
import { getOwnershipStore } from "@/lib/auth/ownership-store";
import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";
import {
  assertPrivateOnboardingLegalReady,
  PrivateOnboardingLegalBlockedError,
} from "@/lib/privacy/legal-documents";
import {
  LEGAL_CONFIGURATION_ERROR_CODE,
  isLegalConfigurationError,
} from "@/lib/privacy/legal-configuration-error";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { redactProductionError } from "@/lib/dev/mvp-guards";
import {
  setupValidationMessage,
  validateCanonicalSetupPayload,
} from "@/lib/auth/canonical-setup-schema";
import { replaceAthleteAdditionalSports } from "@/lib/athlete-houze/additional-sports";
import { isDbConfigured } from "@/lib/deployment";
import { SchemaNotReadyError } from "@/lib/db/schema-readiness";

export type CreateAthleteProfileActionResult =
  | ({ success: true } & CreateOwnedAthleteProfileResult)
  | {
      success: false;
      error: string;
      requiresAuth?: true;
      code?: typeof LEGAL_CONFIGURATION_ERROR_CODE;
      reasonCodes?: string[];
    };

/**
 * Canonical Setup persistence — one payload, one endpoint.
 * Client imports validation from canonical-setup-schema, not this file.
 */
export async function persistAthleteSetupAction(
  raw: unknown,
): Promise<CreateAthleteProfileActionResult> {
  const limited = checkRateLimit("ownership:setup-create", {
    limit: 30,
    windowMs: 60_000,
  });
  if (!limited.ok) {
    return { success: false, error: "Too many requests." };
  }

  let legalStatus;
  try {
    legalStatus = assertPrivateOnboardingLegalReady();
  } catch (err) {
    if (err instanceof PrivateOnboardingLegalBlockedError || isLegalConfigurationError(err)) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Legal configuration required.",
        code: LEGAL_CONFIGURATION_ERROR_CODE,
        reasonCodes: isLegalConfigurationError(err)
          ? err.reasonCodes
          : ["legal_documents_not_configured"],
      };
    }
    throw err;
  }

  if (!legalStatus.ready && process.env.NODE_ENV === "production") {
    return {
      success: false,
      error:
        "Privacy and Terms notices are not configured for private profile saving on this deployment.",
      code: LEGAL_CONFIGURATION_ERROR_CODE,
      reasonCodes: legalStatus.reasonCodes ?? ["legal_documents_not_configured"],
    };
  }

  const parsed = validateCanonicalSetupPayload(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: setupValidationMessage(parsed.error),
    };
  }

  const data = parsed.data;

  try {
    const result =
      data.intent === "consent_update"
        ? await persistCanonicalAthleteSetup(getOwnershipStore(), {
            consentUpdateOnly: true,
            legalAcknowledged: true,
            privacyVersion: legalStatus.privacyVersion,
            termsVersion: legalStatus.termsVersion,
          })
        : await persistCanonicalAthleteSetup(getOwnershipStore(), {
            displayName: data.displayName,
            gradYear: data.gradYear,
            relationshipIntent: data.relationshipIntent,
            classification: data.classification,
            primarySport: data.primarySport,
            position: data.position,
            state: data.state,
            guardianAcknowledged: data.guardianAcknowledged,
            legalAcknowledged: data.legalAcknowledged,
            privacyVersion: legalStatus.privacyVersion,
            termsVersion: legalStatus.termsVersion,
            addAnotherAthlete: data.addAthlete,
          });

    if (
      data.intent === "save_profile" &&
      (data.additionalSports.length > 0 || isDbConfigured())
    ) {
      try {
        await replaceAthleteAdditionalSports(
          result.athleteId,
          data.primarySport,
          data.additionalSports,
        );
      } catch (error) {
        if (data.additionalSports.length > 0) {
          return {
            success: false,
            error:
              error instanceof SchemaNotReadyError
                ? "The athlete profile was saved, but additional sports are not stored until migration 0040 is applied on this database."
                : "The athlete profile was saved, but additional sports could not be stored.",
          };
        }
      }
    }

    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/setup");
    revalidatePath("/dashboard/intelligence");
    revalidatePath("/api/athlete-context");

    return {
      success: true,
      ...result,
    };
  } catch (err) {
    if (isSetupAuthError(err)) {
      return {
        success: false,
        error: "Sign in to create your athlete profile.",
        requiresAuth: true,
      };
    }
    if (err instanceof OwnershipAuthorizationError) {
      return { success: false, error: err.message };
    }
    if (isLegalConfigurationError(err)) {
      return {
        success: false,
        error: err.message,
        code: LEGAL_CONFIGURATION_ERROR_CODE,
        reasonCodes: err.reasonCodes,
      };
    }
    return {
      success: false,
      error: redactProductionError(err, "Could not create athlete profile."),
    };
  }
}

/** Same persistence endpoint — kept for existing callers and tests. */
export async function createAthleteProfileAction(
  raw: unknown,
): Promise<CreateAthleteProfileActionResult> {
  return persistAthleteSetupAction(raw);
}

/** Server action used by setup form — redirects on success. */
export async function createAthleteProfileAndRedirectAction(
  raw: unknown,
): Promise<CreateAthleteProfileActionResult> {
  const result = await persistAthleteSetupAction(raw);
  if (result.success) {
    redirect("/dashboard");
  }
  return result;
}
