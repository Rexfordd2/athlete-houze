"use server";

import { z } from "zod";
import {
  ClaimValidationError,
  claimAnonymousAthleteBoard,
  getOwnershipStore,
  OwnershipAuthorizationError,
} from "@/lib/auth";
import { AuthenticationRequiredError } from "@/lib/auth/identity";
import { AccountDisabledError } from "@/lib/auth/internal-user";
import { loadSession } from "@/lib/recruiting-board/session-store";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { redactProductionError } from "@/lib/dev/mvp-guards";
import {
  assertPrivateOnboardingLegalReady,
  evaluateAgeGate,
  hasCurrentLegalAcknowledgement,
  isYouthGuardianRequired,
  PrivateOnboardingLegalBlockedError,
  recordConsentEvent,
  type AgeGateValue,
} from "@/lib/privacy/server";

const claimAndSaveSchema = z.object({
  sessionId: z.string().uuid(),
  claimToken: z.string().min(16).max(256),
  youthPath: z.boolean(),
  guardianAcknowledged: z.boolean(),
  unlockAcknowledged: z.boolean(),
  termsAcknowledged: z.boolean(),
  privacyNoticeAcknowledged: z.boolean(),
  ageGate: z.enum(["thirteen_plus", "under_thirteen", "prefer_not"]),
  privacyVersion: z.string().min(1).max(120),
  termsVersion: z.string().min(1).max(120),
  // Ignored — never trusted for identity
  userId: z.string().optional(),
  athleteId: z.string().optional(),
});

/**
 * Authenticated Save Board: legal gates → claim → athlete_self ownership.
 * Request body userId/athleteId are ignored.
 */
export async function claimAndSaveFootballBoardAction(raw: unknown) {
  try {
    const limited = checkRateLimit("ownership:claim-save", {
      limit: 15,
      windowMs: 60_000,
    });
    if (!limited.ok) {
      return { success: false as const, error: "Too many requests." };
    }

    let legalStatus;
    try {
      legalStatus = assertPrivateOnboardingLegalReady();
    } catch (err) {
      if (err instanceof PrivateOnboardingLegalBlockedError) {
        return { success: false as const, error: err.message };
      }
      throw err;
    }

    const parsed = claimAndSaveSchema.safeParse(raw);
    if (!parsed.success) {
      return { success: false as const, error: "Invalid save payload." };
    }

    const data = parsed.data;
    const age = evaluateAgeGate(data.ageGate);
    if (!age.ok) {
      return { success: false as const, error: age.reason };
    }

    const guardian = isYouthGuardianRequired({
      youthPath: data.youthPath,
      guardianAcknowledged: data.guardianAcknowledged,
    });
    if (!guardian.ok) {
      return { success: false as const, error: guardian.reason };
    }

    if (!data.unlockAcknowledged) {
      return {
        success: false as const,
        error: "Confirm what saving unlocks before continuing.",
      };
    }

    if (!data.privacyNoticeAcknowledged || !data.termsAcknowledged) {
      return {
        success: false as const,
        error:
          "Acknowledge the current Terms and Privacy notices before saving a private profile.",
      };
    }

    if (
      !hasCurrentLegalAcknowledgement({
        acknowledgedPrivacyVersion: data.privacyVersion,
        acknowledgedTermsVersion: data.termsVersion,
        currentPrivacyVersion: legalStatus.privacyVersion,
        currentTermsVersion: legalStatus.termsVersion,
      })
    ) {
      return {
        success: false as const,
        error:
          "Privacy or Terms versions changed. Review the current notices and renew acknowledgement before saving.",
      };
    }

    const session = await loadSession(data.sessionId);
    if (!session) {
      return { success: false as const, error: "Board session not found." };
    }

    const intake = session.intake as {
      athleteNameOptional?: string;
      gradYear?: string | number;
    };

    const store = getOwnershipStore();
    const claimed = await claimAnonymousAthleteBoard(store, {
      claimToken: data.claimToken,
      recruitingSessionId: data.sessionId,
      displayName: intake.athleteNameOptional,
      gradYear: intake.gradYear,
    });

    recordConsentEvent({
      source: "football_save",
      sessionId: data.sessionId,
      athleteId: claimed.athleteId,
      youthPath: data.youthPath,
      guardianAcknowledged: data.guardianAcknowledged,
      ageGate: data.ageGate as AgeGateValue,
      policyVersion: legalStatus.privacyVersion,
      termsVersion: legalStatus.termsVersion,
      metadata: {
        unlockAcknowledged: true,
        termsAcknowledged: true,
        privacyNoticeAcknowledged: true,
        ownershipClaimed: true,
        // never store claim token or clerk subject
      },
    });

    if (data.youthPath && data.guardianAcknowledged) {
      recordConsentEvent({
        source: "progressive_guardian",
        sessionId: data.sessionId,
        athleteId: claimed.athleteId,
        youthPath: true,
        guardianAcknowledged: true,
        ageGate: data.ageGate as AgeGateValue,
        policyVersion: legalStatus.privacyVersion,
        termsVersion: legalStatus.termsVersion,
        metadata: { ownershipClaimed: true },
      });
    }

    return {
      success: true as const,
      sessionId: claimed.sessionId,
      privacyVersion: legalStatus.privacyVersion,
      termsVersion: legalStatus.termsVersion,
      // Do not return internal user id or clerk subject
      owned: true as const,
    };
  } catch (err) {
    if (err instanceof AuthenticationRequiredError) {
      return {
        success: false as const,
        error: "Sign in to save your board.",
        requiresAuth: true as const,
      };
    }
    if (err instanceof AccountDisabledError) {
      return { success: false as const, error: "Account unavailable." };
    }
    if (err instanceof ClaimValidationError) {
      const messages: Record<ClaimValidationError["code"], string> = {
        malformed: "Save link is invalid. Rebuild your game plan and try again.",
        expired: "Save link expired. Rebuild your game plan and try again.",
        replay: "This board was already saved.",
        second_user: "This board is already linked to another account.",
        session_mismatch: "Save link does not match this board.",
        not_found: "Save link is invalid. Rebuild your game plan and try again.",
        demo_blocked: "Demo boards cannot be saved as private ownership.",
      };
      return { success: false as const, error: messages[err.code] };
    }
    if (err instanceof OwnershipAuthorizationError) {
      return { success: false as const, error: "Could not save board." };
    }
    return {
      success: false as const,
      error: redactProductionError(err, "Could not save board"),
    };
  }
}
