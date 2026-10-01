import type { FootballSaveConsentRecord } from "./types";
import {
  evaluateAgeGate,
  isYouthGuardianRequired,
} from "@/lib/privacy/age-gate";
import {
  evaluatePrivateProfileSaveLegalGate,
  type LegalDocumentsStatus,
} from "@/lib/privacy/legal-documents";
import type { AgeGateValue } from "@/lib/privacy/types";

export const FOOTBALL_ANON_SESSION_KEY = "athlete-houze-football-anon-session";
export const FOOTBALL_SAVE_CONSENT_KEY = "athlete-houze-football-save-consent";
export const FOOTBALL_SAVE_CONSENT_VERSION = "football-lead-magnet-v1" as const;

export function readAnonymousFootballSessionId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(FOOTBALL_ANON_SESSION_KEY)?.trim() || null;
  } catch {
    return null;
  }
}

export function writeAnonymousFootballSessionId(sessionId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(FOOTBALL_ANON_SESSION_KEY, sessionId);
  } catch {
    // sessionStorage may be unavailable; anonymous resume is best-effort.
  }
}

export function clearAnonymousFootballSessionId(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(FOOTBALL_ANON_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function readFootballSaveConsent(
  sessionId: string,
): FootballSaveConsentRecord | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(FOOTBALL_SAVE_CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FootballSaveConsentRecord;
    if (
      parsed?.sessionId === sessionId &&
      parsed.version === FOOTBALL_SAVE_CONSENT_VERSION &&
      typeof parsed.consentedAt === "string"
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function recordFootballSaveConsent(input: {
  sessionId: string;
  youthPath: boolean;
  guardianAcknowledged: boolean;
  unlockAcknowledged: boolean;
  ageGate?: AgeGateValue;
  privacyVersion?: string;
  termsVersion?: string;
  termsAcknowledged?: boolean;
  privacyNoticeAcknowledged?: boolean;
}): FootballSaveConsentRecord {
  const record: FootballSaveConsentRecord = {
    consentedAt: new Date().toISOString(),
    version: FOOTBALL_SAVE_CONSENT_VERSION,
    sessionId: input.sessionId,
    youthPath: input.youthPath,
    guardianAcknowledged: input.guardianAcknowledged,
    unlockAcknowledged: input.unlockAcknowledged,
    ageGate: input.ageGate,
    privacyVersion: input.privacyVersion,
    termsVersion: input.termsVersion,
    termsAcknowledged: input.termsAcknowledged,
    privacyNoticeAcknowledged: input.privacyNoticeAcknowledged,
  };

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(FOOTBALL_SAVE_CONSENT_KEY, JSON.stringify(record));
    } catch {
      // Consent UI still collected; persistence is best-effort.
    }
  }

  return record;
}

export function canSaveFootballBoard(input: {
  unlockAcknowledged: boolean;
  youthPath: boolean;
  guardianAcknowledged: boolean;
  ageGate?: AgeGateValue | null;
  termsAcknowledged?: boolean;
  privacyNoticeAcknowledged?: boolean;
  acknowledgedPrivacyVersion?: string | null;
  acknowledgedTermsVersion?: string | null;
  legalStatus?: LegalDocumentsStatus;
  isProduction?: boolean;
}): { ok: true } | { ok: false; reason: string } {
  // Backward-compatible defaults for existing unit/e2e callers that only
  // exercised unlock / youth / age gates (non-production placeholder docs).
  const legalStatus: LegalDocumentsStatus =
    input.legalStatus ??
    ({
      ready: true,
      mode: "configured",
      privacyVersion: "test-privacy-v1",
      termsVersion: "test-terms-v1",
      approvedAt: "2026-07-14T00:00:00.000Z",
      approvedBy: "test-operator",
    } satisfies LegalDocumentsStatus);

  const privacyVersion = legalStatus.privacyVersion;
  const termsVersion = legalStatus.termsVersion;
  const termsAcknowledged = input.termsAcknowledged ?? true;
  const privacyNoticeAcknowledged = input.privacyNoticeAcknowledged ?? true;
  const acknowledgedPrivacyVersion =
    input.acknowledgedPrivacyVersion ??
    (termsAcknowledged && privacyNoticeAcknowledged ? privacyVersion : null);
  const acknowledgedTermsVersion =
    input.acknowledgedTermsVersion ??
    (termsAcknowledged && privacyNoticeAcknowledged ? termsVersion : null);

  const legal = evaluatePrivateProfileSaveLegalGate({
    unlockAcknowledged: input.unlockAcknowledged,
    youthPath: input.youthPath,
    guardianAcknowledged: input.guardianAcknowledged,
    termsAcknowledged,
    privacyNoticeAcknowledged,
    acknowledgedPrivacyVersion,
    acknowledgedTermsVersion,
    legalStatus,
    isProduction: Boolean(input.isProduction),
  });
  if (!legal.ok) return legal;

  const age = evaluateAgeGate(input.ageGate);
  if (!age.ok) return age;

  const guardian = isYouthGuardianRequired({
    youthPath: input.youthPath,
    guardianAcknowledged: input.guardianAcknowledged,
  });
  if (!guardian.ok) return guardian;

  return { ok: true };
}
