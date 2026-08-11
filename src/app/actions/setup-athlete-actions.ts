"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import {
  createOwnedAthleteProfile,
  isSetupAuthError,
} from "@/lib/auth/create-owned-athlete";
import { getOwnershipStore } from "@/lib/auth/ownership-store";
import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";
import {
  assertPrivateOnboardingLegalReady,
  PrivateOnboardingLegalBlockedError,
} from "@/lib/privacy/legal-documents";
import { recordConsentEventMemory } from "@/lib/privacy/consent-record-memory";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { redactProductionError } from "@/lib/dev/mvp-guards";

const setupSchema = z.object({
  displayName: z.string().trim().min(1).max(120),
  relationshipIntent: z.literal("athlete_self"),
  classification: z.literal("adult"),
  primarySport: z.enum(["football", "other"]),
  footballPosition: z.string().trim().max(40).optional().nullable(),
  gradYear: z.coerce.number().int().min(2000).max(2040),
  state: z
    .string()
    .trim()
    .max(2)
    .regex(/^[A-Za-z]{2}$/)
    .optional()
    .nullable(),
  legalAcknowledged: z.literal(true),
});

export type CreateAthleteProfileActionResult =
  | { success: true; athleteId: string; alreadyOwned: boolean }
  | { success: false; error: string; requiresAuth?: true };

/**
 * Adult athlete self-registration for /dashboard/setup.
 * Parent/guardian creation is intentionally rejected in this preview path.
 */
export async function createAthleteProfileAction(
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
    if (err instanceof PrivateOnboardingLegalBlockedError) {
      return { success: false, error: err.message };
    }
    throw err;
  }

  const parsed = setupSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error:
        "Check your profile details. Adult athletes can create a profile here; parent onboarding is coming next.",
    };
  }

  const data = parsed.data;
  if (data.relationshipIntent !== "athlete_self" || data.classification !== "adult") {
    return {
      success: false,
      error:
        "This preview supports adult athlete self-registration only. Parent or guardian onboarding is coming next.",
    };
  }

  try {
    const result = await createOwnedAthleteProfile(getOwnershipStore(), {
      displayName: data.displayName,
      gradYear: data.gradYear,
      relationshipIntent: "athlete_self",
      classification: "adult",
      primarySport: data.primarySport,
      footballPosition:
        data.primarySport === "football"
          ? data.footballPosition?.trim() || null
          : null,
      state: data.state?.toUpperCase() ?? null,
      legalAcknowledged: true,
      privacyVersion: legalStatus.privacyVersion,
      termsVersion: legalStatus.termsVersion,
    });

    try {
      recordConsentEventMemory({
        athleteId: result.athleteId,
        source: "participant_setup",
        youthPath: false,
        guardianAcknowledged: false,
        policyVersion: legalStatus.privacyVersion,
        termsVersion: legalStatus.termsVersion,
        metadata: {
          termsAcknowledged: true,
          privacyNoticeAcknowledged: true,
          ownershipCreated: true,
          alreadyOwned: result.alreadyOwned,
        },
      });
    } catch {
      // Consent audit must not block ownership success.
    }

    return {
      success: true,
      athleteId: result.athleteId,
      alreadyOwned: result.alreadyOwned,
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
    return {
      success: false,
      error: redactProductionError(err, "Could not create athlete profile."),
    };
  }
}

/** Server action used by setup form — redirects on success. */
export async function createAthleteProfileAndRedirectAction(
  raw: unknown,
): Promise<CreateAthleteProfileActionResult> {
  const result = await createAthleteProfileAction(raw);
  if (result.success) {
    redirect("/dashboard");
  }
  return result;
}
