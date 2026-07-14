import type { FootballSaveConsentRecord } from "./types";
import {
  evaluateAgeGate,
  isYouthGuardianRequired,
} from "@/lib/privacy/age-gate";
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
}): FootballSaveConsentRecord {
  const record: FootballSaveConsentRecord = {
    consentedAt: new Date().toISOString(),
    version: FOOTBALL_SAVE_CONSENT_VERSION,
    sessionId: input.sessionId,
    youthPath: input.youthPath,
    guardianAcknowledged: input.guardianAcknowledged,
    unlockAcknowledged: input.unlockAcknowledged,
    ageGate: input.ageGate,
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
}): { ok: true } | { ok: false; reason: string } {
  if (!input.unlockAcknowledged) {
    return {
      ok: false,
      reason: "Confirm what saving unlocks before continuing.",
    };
  }
  const age = evaluateAgeGate(input.ageGate);
  if (!age.ok) return age;

  const guardian = isYouthGuardianRequired({
    youthPath: input.youthPath,
    guardianAcknowledged: input.guardianAcknowledged,
  });
  if (!guardian.ok) return guardian;

  return { ok: true };
}
