"use server";

import { revalidatePath } from "next/cache";
import {
  evaluateCanonicalSetupSafeguards,
  setupValidationMessage,
  validateCanonicalIdentityUpdate,
} from "@/lib/auth/canonical-setup-schema";
import { canonicalAthleteIdentityPatch } from "@/lib/auth/create-owned-athlete";
import { getOwnershipStore } from "@/lib/auth/ownership-store";
import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";
import { canWriteAthleteResource } from "@/lib/auth/athlete-authorization";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { redactProductionError } from "@/lib/dev/mvp-guards";
import { checkRateLimit } from "@/lib/security/rate-limit";

/**
 * Edit saved canonical identity from the Athlete Graph.
 *
 * The Graph told athletes to "change them in Settings", but Settings only
 * carries Clerk account controls and Setup redirects athletes whose profile is
 * already complete — so name, position, class year, state, level, and sport had
 * no working edit path at all.
 *
 * This is not a second profile store: it validates with the canonical Setup
 * schema, normalizes with the canonical Setup patch, and writes the same
 * `athletes` columns through the same ownership store. What it does not do is
 * re-run access gating, since the athlete already exists and is authorized.
 */
type UpdateCanonicalIdentityResult =
  | { success: true; athleteId: string }
  | { success: false; error: string };

export async function updateCanonicalIdentityAction(
  raw: unknown,
): Promise<UpdateCanonicalIdentityResult> {
  const limited = checkRateLimit("ownership:identity-update", {
    limit: 30,
    windowMs: 60_000,
  });
  if (!limited.ok) {
    return { success: false, error: "Too many requests. Try again shortly." };
  }

  const parsed = validateCanonicalIdentityUpdate(raw);
  if (!parsed.success) {
    return { success: false, error: setupValidationMessage(parsed.error) };
  }
  const input = parsed.data;

  const access = await requirePageAthleteAccess({ resource: "progressive_profile" });
  if (access.athleteId === DEMO_ATHLETE_ID) {
    return { success: false, error: "Not available on this account." };
  }

  /*
   * The athlete is resolved from the signed-in user, never from the form. The
   * submitted id is only used to detect that the active athlete changed while
   * the form was open, so an edit opened for one athlete cannot land on
   * another.
   */
  if (input.athleteId !== access.athleteId) {
    return {
      success: false,
      error:
        "The selected athlete changed while this form was open. Nothing was saved — reload and try again.",
    };
  }

  if (!canWriteAthleteResource(access.relationship, "progressive_profile")) {
    return {
      success: false,
      error: "Your access to this athlete does not allow editing their profile.",
    };
  }

  /*
   * Same minor/guardian safeguard Setup applies, with the relationship read
   * from the stored link rather than taken from the form.
   */
  const safeguards = evaluateCanonicalSetupSafeguards({
    relationshipIntent:
      access.relationship.relationshipType === "guardian"
        ? "parent_or_guardian"
        : "athlete_self",
    classification: input.classification,
    guardianAcknowledged: input.guardianAcknowledged,
  });
  if (!safeguards.ok) {
    return { success: false, error: safeguards.reason };
  }

  const patch = canonicalAthleteIdentityPatch(
    {
      gradYear: input.gradYear,
      classification: input.classification,
      primarySport: input.primarySport,
      position: input.position,
      state: input.state,
      privacyVersion: "",
      termsVersion: "",
    },
    input.displayName,
  );

  try {
    await getOwnershipStore().updateAthlete(access.athleteId, patch);
  } catch (err) {
    if (err instanceof OwnershipAuthorizationError) {
      return { success: false, error: err.message };
    }
    // The store throws this when the row is gone; say so instead of redacting.
    if (err instanceof Error && err.message === "athlete_not_found") {
      return {
        success: false,
        error: "That athlete record could not be found. Nothing was saved.",
      };
    }
    return {
      success: false,
      error: redactProductionError(err, "Those details could not be saved."),
    };
  }

  /*
   * Identity appears on the Graph, on Home, and in Passport generation input,
   * so all three are refreshed rather than leaving a stale name behind.
   */
  revalidatePath("/dashboard/athlete-graph");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/passport");
  revalidatePath("/api/athlete-context");

  return { success: true, athleteId: access.athleteId };
}
