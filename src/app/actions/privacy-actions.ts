"use server";

import { z } from "zod";
import {
  assertPrivateOnboardingLegalReady,
  createDataSubjectRequest,
  evaluateAgeGate,
  findLatestConsentForSession,
  getCurrentLegalDocumentVersions,
  hasCurrentLegalAcknowledgement,
  isYouthGuardianRequired,
  PrivateOnboardingLegalBlockedError,
  recordConsentEvent,
  type AgeGateValue,
  type DsarRequestType,
} from "@/lib/privacy/server";
import {
  buildLegalOnboardingStatusResult,
  normalizeLegalOnboardingStatusResult,
  retryableLegalStatusError,
  type LegalOnboardingStatusResult,
} from "@/lib/privacy/legal-onboarding-status";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { redactProductionError } from "@/lib/dev/mvp-guards";

const dsarSchema = z.object({
  requestType: z.enum(["delete", "export"]),
  contactEmail: z.string().email().max(320),
  athleteRef: z.string().max(200).optional(),
  sessionId: z.string().max(120).optional(),
  notes: z.string().max(2000).optional(),
});

const consentSchema = z.object({
  source: z.enum([
    "football_save",
    "progressive_guardian",
    "privacy_page",
    "privacy_request",
  ]),
  sessionId: z.string().max(120).optional(),
  athleteId: z.string().uuid().optional(),
  youthPath: z.boolean().optional(),
  guardianAcknowledged: z.boolean().optional(),
  ageGate: z
    .enum(["thirteen_plus", "under_thirteen", "prefer_not"])
    .optional(),
  termsAcknowledged: z.boolean().optional(),
  privacyNoticeAcknowledged: z.boolean().optional(),
  privacyVersion: z.string().max(120).optional(),
  termsVersion: z.string().max(120).optional(),
});

const privateSaveSchema = z.object({
  sessionId: z.string().min(1).max(120),
  athleteId: z.string().uuid().optional(),
  youthPath: z.boolean(),
  guardianAcknowledged: z.boolean(),
  unlockAcknowledged: z.boolean(),
  termsAcknowledged: z.boolean(),
  privacyNoticeAcknowledged: z.boolean(),
  ageGate: z.enum(["thirteen_plus", "under_thirteen", "prefer_not"]),
  privacyVersion: z.string().min(1).max(120),
  termsVersion: z.string().min(1).max(120),
});

/**
 * Public-safe legal status for Privacy/Terms pages and Save Board.
 * Always returns a serializable discriminated result — never throws to the client.
 * Does not create users, ownership, or consent rows. Does not read client identity.
 */
export async function getLegalOnboardingStatusAction(): Promise<LegalOnboardingStatusResult> {
  try {
    return normalizeLegalOnboardingStatusResult(
      buildLegalOnboardingStatusResult(process.env),
    );
  } catch {
    return retryableLegalStatusError("legal_status_unavailable");
  }
}

export async function submitDataSubjectRequestAction(raw: unknown) {
  try {
    const limited = checkRateLimit("privacy:dsar", {
      limit: 8,
      windowMs: 60_000,
    });
    if (!limited.ok) {
      return {
        success: false as const,
        error: "Too many requests. Try again shortly.",
      };
    }

    const parsed = dsarSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        success: false as const,
        error: "Invalid request. Check email and request type.",
      };
    }

    const versions = getCurrentLegalDocumentVersions();
    const row = createDataSubjectRequest({
      requestType: parsed.data.requestType as DsarRequestType,
      contactEmail: parsed.data.contactEmail,
      athleteRef: parsed.data.athleteRef,
      sessionId: parsed.data.sessionId,
      notes: parsed.data.notes,
    });

    recordConsentEvent({
      source: "privacy_request",
      sessionId: parsed.data.sessionId,
      policyVersion: versions.privacyVersion,
      termsVersion: versions.termsVersion,
      metadata: { dsarRequestId: row.id, requestType: row.requestType },
    });

    return {
      success: true as const,
      requestId: row.id,
      message:
        "Request received for operator review. This does not automatically delete or export data.",
    };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not submit request"),
    };
  }
}

export async function recordPrivacyConsentAction(raw: unknown) {
  try {
    const limited = checkRateLimit("privacy:consent", {
      limit: 40,
      windowMs: 60_000,
    });
    if (!limited.ok) {
      return { success: false as const, error: "Too many requests." };
    }

    const parsed = consentSchema.safeParse(raw);
    if (!parsed.success) {
      return { success: false as const, error: "Invalid consent payload." };
    }

    const versions = getCurrentLegalDocumentVersions();
    const row = recordConsentEvent({
      source: parsed.data.source,
      sessionId: parsed.data.sessionId,
      athleteId: parsed.data.athleteId,
      youthPath: parsed.data.youthPath,
      guardianAcknowledged: parsed.data.guardianAcknowledged,
      ageGate: parsed.data.ageGate as AgeGateValue | undefined,
      policyVersion: parsed.data.privacyVersion ?? versions.privacyVersion,
      termsVersion: parsed.data.termsVersion ?? versions.termsVersion,
      metadata: {
        termsAcknowledged: parsed.data.termsAcknowledged ?? false,
        privacyNoticeAcknowledged:
          parsed.data.privacyNoticeAcknowledged ?? false,
      },
    });

    return {
      success: true as const,
      consentId: row.id,
      privacyVersion: row.policyVersion,
      termsVersion: row.termsVersion,
      createdAt: row.createdAt,
    };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not record consent"),
    };
  }
}

/**
 * Fail-closed private athlete board/profile save consent.
 * Anonymous preview does not call this. Existing sessions are not deleted.
 */
export async function recordPrivateAthleteSaveConsentAction(raw: unknown) {
  try {
    const limited = checkRateLimit("privacy:private-save", {
      limit: 20,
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

    const parsed = privateSaveSchema.safeParse(raw);
    if (!parsed.success) {
      return { success: false as const, error: "Invalid save consent payload." };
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

    const row = recordConsentEvent({
      source: "football_save",
      sessionId: data.sessionId,
      athleteId: data.athleteId,
      youthPath: data.youthPath,
      guardianAcknowledged: data.guardianAcknowledged,
      ageGate: data.ageGate,
      policyVersion: legalStatus.privacyVersion,
      termsVersion: legalStatus.termsVersion,
      metadata: {
        unlockAcknowledged: true,
        termsAcknowledged: true,
        privacyNoticeAcknowledged: true,
        legalDocumentsMode: legalStatus.mode,
      },
    });

    if (data.youthPath && data.guardianAcknowledged) {
      recordConsentEvent({
        source: "progressive_guardian",
        sessionId: data.sessionId,
        athleteId: data.athleteId,
        youthPath: true,
        guardianAcknowledged: true,
        ageGate: data.ageGate,
        policyVersion: legalStatus.privacyVersion,
        termsVersion: legalStatus.termsVersion,
        metadata: { linkedConsentId: row.id },
      });
    }

    return {
      success: true as const,
      consentId: row.id,
      privacyVersion: row.policyVersion,
      termsVersion: row.termsVersion,
      createdAt: row.createdAt,
      durable: Boolean(findLatestConsentForSession(data.sessionId, "football_save")),
    };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not record save consent"),
    };
  }
}
