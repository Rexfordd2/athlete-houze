import "server-only";

import { z } from "zod";
import {
  ClaimValidationError,
  claimAnonymousAthleteBoard,
} from "@/lib/auth/anonymous-claims";
import { AuthenticationRequiredError } from "@/lib/auth/identity";
import {
  AccountDisabledError,
  OwnershipAuthorizationError,
  requireCurrentInternalUser,
} from "@/lib/auth/internal-user";
import { getOwnershipStore } from "@/lib/auth/ownership-store";
import { logClaimDiagnostic } from "@/lib/auth/claim-diagnostics";
import { loadSessionIntakeForClaim } from "@/lib/recruiting-board/load-session-intake-for-claim";
import { mapLegacyIntakeToCanonical } from "@/lib/auth/canonical-setup-schema";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { redactProductionError } from "@/lib/dev/mvp-guards";
import { evaluateAgeGate, isYouthGuardianRequired } from "@/lib/privacy/age-gate";
import {
  assertPrivateOnboardingLegalReady,
  hasCurrentLegalAcknowledgement,
  isPlaceholderPolicyVersion,
  PrivateOnboardingLegalBlockedError,
} from "@/lib/privacy/legal-documents";
import { LEGAL_CONFIGURATION_ERROR_CODE } from "@/lib/privacy/legal-configuration-error";
import { recordConsentEventMemory } from "@/lib/privacy/consent-record-memory";
import type { AgeGateValue } from "@/lib/privacy/types";
import { isP3SyntheticWriteAccessDeniedError } from "@/lib/deployment/p3-synthetic-write-guard";

const claimAndSaveSchema = z.object({
  sessionId: z.string().uuid(),
  claimToken: z.string().min(16).max(256),
  youthPath: z.boolean(),
  guardianAcknowledged: z.boolean(),
  unlockAcknowledged: z.boolean(),
  termsAcknowledged: z.boolean(),
  privacyNoticeAcknowledged: z.boolean(),
  ageGate: z.enum(["thirteen_plus", "under_thirteen", "prefer_not"]),
  privacyVersion: z.string().max(120),
  termsVersion: z.string().max(120),
  // Ignored — never trusted for identity
  userId: z.string().optional(),
  athleteId: z.string().optional(),
});

export type ClaimAndSaveFootballBoardResult =
  | {
      success: true;
      sessionId: string;
      privacyVersion: string;
      termsVersion: string;
      owned: true;
      activeAthleteId: string;
    }
  | {
      success: false;
      error: string;
      requiresAuth?: true;
      accessDenied?: true;
      code?: typeof LEGAL_CONFIGURATION_ERROR_CODE;
    };

/**
 * Bounded Save Board claim: auth → legal → intake → ownership writes → small DTO.
 *
 * Must not import recruiting engine clients, contact datasets, ranking, drafts,
 * weekly plan builders, board package loaders, or filesystem-backed privacy stores.
 */
export async function claimAndSaveFootballBoard(
  raw: unknown,
): Promise<ClaimAndSaveFootballBoardResult> {
  const startedAtMs = Date.now();
  logClaimDiagnostic({
    stage: "action_start",
    classification: "retryable",
    startedAtMs,
  });
  try {
    const limited = checkRateLimit("ownership:claim-save", {
      limit: 60,
      windowMs: 60_000,
    });
    if (!limited.ok) {
      logClaimDiagnostic({
        stage: "action_failure",
        classification: "retryable",
        startedAtMs,
      });
      return { success: false, error: "Too many requests." };
    }

    let legalStatus;
    try {
      legalStatus = assertPrivateOnboardingLegalReady();
    } catch (err) {
      if (err instanceof PrivateOnboardingLegalBlockedError) {
        return {
          success: false,
          error: err.message,
          code: LEGAL_CONFIGURATION_ERROR_CODE,
        };
      }
      throw err;
    }

    const parsed = claimAndSaveSchema.safeParse(raw);
    if (!parsed.success) {
      return { success: false, error: "Invalid save payload." };
    }

    const data = parsed.data;
    const age = evaluateAgeGate(data.ageGate);
    if (!age.ok) {
      return { success: false, error: age.reason };
    }

    const guardian = isYouthGuardianRequired({
      youthPath: data.youthPath,
      guardianAcknowledged: data.guardianAcknowledged,
    });
    if (!guardian.ok) {
      return { success: false, error: guardian.reason };
    }

    if (!data.unlockAcknowledged) {
      return {
        success: false,
        error: "Confirm what saving unlocks before continuing.",
      };
    }

    if (!data.privacyNoticeAcknowledged || !data.termsAcknowledged) {
      return {
        success: false,
        error:
          "Acknowledge the current Terms and Privacy notices before saving a private profile.",
      };
    }

    if (
      isPlaceholderPolicyVersion(data.privacyVersion) ||
      isPlaceholderPolicyVersion(data.termsVersion)
    ) {
      return {
        success: false,
        error: "Placeholder Privacy or Terms versions cannot be recorded as approved.",
        code: LEGAL_CONFIGURATION_ERROR_CODE,
      };
    }

    if (legalStatus.ready) {
      if (
        !hasCurrentLegalAcknowledgement({
          acknowledgedPrivacyVersion: data.privacyVersion,
          acknowledgedTermsVersion: data.termsVersion,
          currentPrivacyVersion: legalStatus.privacyVersion,
          currentTermsVersion: legalStatus.termsVersion,
        })
      ) {
        return {
          success: false,
          error:
            "Privacy or Terms versions changed. Review the current notices and renew acknowledgement before saving.",
        };
      }
    }

    const store = getOwnershipStore();
    const verifiedUser = await requireCurrentInternalUser(store);

    const intake = await loadSessionIntakeForClaim(data.sessionId);
    if (!intake) {
      return { success: false, error: "Board session not found." };
    }

    const claimed = await claimAnonymousAthleteBoard(store, {
      claimToken: data.claimToken,
      recruitingSessionId: data.sessionId,
      displayName: intake.athleteNameOptional,
      gradYear: intake.gradYear,
      verifiedUser,
    });

    try {
      await store.setActiveAthleteId(verifiedUser.id, claimed.athleteId);
      await store.ensureAthleteProfile(claimed.athleteId);
      if (!claimed.alreadyOwned) {
        const mapped = mapLegacyIntakeToCanonical(intake);
        await store.updateAthlete(claimed.athleteId, {
          classification: mapped.classification,
          primarySport: mapped.primarySport,
          positionCode: mapped.position,
          homeState: mapped.state,
        });
      }
      if (
        legalStatus.ready &&
        legalStatus.privacyVersion &&
        legalStatus.termsVersion &&
        !isPlaceholderPolicyVersion(legalStatus.privacyVersion) &&
        !isPlaceholderPolicyVersion(legalStatus.termsVersion)
      ) {
        await store.insertPolicyAcknowledgements({
          userId: verifiedUser.id,
          athleteId: claimed.athleteId,
          source: "football_save",
          privacyVersion: legalStatus.privacyVersion,
          termsVersion: legalStatus.termsVersion,
          acceptedAt: new Date(),
          youthPath: data.youthPath,
          guardianAcknowledged: data.guardianAcknowledged,
        });
      }
      recordConsentEventMemory({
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
        },
      });

      if (data.youthPath && data.guardianAcknowledged) {
        recordConsentEventMemory({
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
    } catch {
      // Consent is non-authoritative for ownership; never undo a completed claim.
    }

    try {
      const { ensureComplimentaryProofSprintCase } = await import(
        "@/lib/launch-fulfillment/store"
      );
      await ensureComplimentaryProofSprintCase({
        athleteId: claimed.athleteId,
        recruitingSessionId: claimed.sessionId,
        intakeCompletedAt: new Date().toISOString(),
        consentCompletedAt: new Date().toISOString(),
      });
    } catch {
      // Case creation is additive; never undo a completed claim.
    }

    logClaimDiagnostic({
      stage: "action_success",
      classification: claimed.alreadyOwned ? "duplicate_owned" : "success",
      startedAtMs,
      duplicate: claimed.alreadyOwned === true,
    });

    return {
      success: true,
      sessionId: claimed.sessionId,
      privacyVersion: legalStatus.privacyVersion,
      termsVersion: legalStatus.termsVersion,
      owned: true,
      activeAthleteId: claimed.athleteId,
    };
  } catch (err) {
    if (err instanceof AuthenticationRequiredError) {
      logClaimDiagnostic({
        stage: "action_failure",
        classification: "requires_auth",
        startedAtMs,
      });
      return {
        success: false,
        error: "Sign in to save your board.",
        requiresAuth: true,
      };
    }
    if (isP3SyntheticWriteAccessDeniedError(err)) {
      logClaimDiagnostic({
        stage: "action_failure",
        classification: "error",
        startedAtMs,
      });
      return { success: false, error: err.message, accessDenied: true };
    }
    if (err instanceof AccountDisabledError) {
      return { success: false, error: "Account unavailable." };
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
      logClaimDiagnostic({
        stage: "action_failure",
        classification: "claim_rejected",
        startedAtMs,
      });
      return { success: false, error: messages[err.code] };
    }
    if (err instanceof OwnershipAuthorizationError) {
      return { success: false, error: "Could not save board." };
    }
    const message = err instanceof Error ? err.message : "";
    const unavailable =
      /timed out|timeout|ECONNRESET|fetch failed|network|503|unavailable/i.test(
        message,
      );
    logClaimDiagnostic({
      stage: "action_failure",
      classification: unavailable ? "unavailable" : "error",
      startedAtMs,
    });
    return {
      success: false,
      error: unavailable
        ? "Save is temporarily unavailable. Try again in a moment."
        : redactProductionError(err, "Could not save board"),
    };
  }
}
