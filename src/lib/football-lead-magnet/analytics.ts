import type {
  FootballAnalyticsEventName,
  FootballAnalyticsPayload,
} from "./types";

const ANALYTICS_BUFFER_KEY = "athlete-houze-football-analytics";
const ANALYTICS_EVENT = "athlete-houze-football-analytics";
const MAX_BUFFER = 50;

/** In-memory fallback for SSR / vitest (no window). */
const memoryBuffer: FootballAnalyticsPayload[] = [];

const PII_PATTERN =
  /\b[\w.+-]+@[\w-]+\.[\w.-]+\b|\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b|https?:\/\/\S+/i;

function scrubPayload(payload: FootballAnalyticsPayload): FootballAnalyticsPayload {
  const safe: FootballAnalyticsPayload = {
    event: payload.event,
    at: payload.at,
  };
  if (payload.readiness) safe.readiness = payload.readiness;
  if (payload.stageId) safe.stageId = payload.stageId;
  if (payload.mode) safe.mode = payload.mode;
  if (typeof payload.previewCount === "number") safe.previewCount = payload.previewCount;
  if (typeof payload.youthPath === "boolean") safe.youthPath = payload.youthPath;
  if (payload.moduleId && !PII_PATTERN.test(payload.moduleId)) {
    safe.moduleId = payload.moduleId.slice(0, 64);
  }
  if (typeof payload.hasConsent === "boolean") safe.hasConsent = payload.hasConsent;
  if (typeof payload.guardianAcknowledged === "boolean") {
    safe.guardianAcknowledged = payload.guardianAcknowledged;
  }
  return safe;
}

function readBuffer(): FootballAnalyticsPayload[] {
  if (typeof window === "undefined") return [...memoryBuffer];
  try {
    const raw = window.sessionStorage.getItem(ANALYTICS_BUFFER_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is FootballAnalyticsPayload =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as FootballAnalyticsPayload).event === "string",
    );
  } catch {
    return [];
  }
}

function writeBuffer(events: FootballAnalyticsPayload[]): void {
  const clipped = events.slice(-MAX_BUFFER);
  memoryBuffer.length = 0;
  memoryBuffer.push(...clipped);
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(ANALYTICS_BUFFER_KEY, JSON.stringify(clipped));
  } catch {
    // Ignore quota / private-mode failures — analytics must never break UX.
  }
}

/** Emit a privacy-conscious product event with no PII. */
export function trackFootballEvent(
  event: FootballAnalyticsEventName,
  extras: Omit<FootballAnalyticsPayload, "event" | "at"> = {},
): FootballAnalyticsPayload {
  const payload = scrubPayload({
    event,
    at: new Date().toISOString(),
    ...extras,
  });

  writeBuffer([...readBuffer(), payload]);

  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(ANALYTICS_EVENT, { detail: payload }),
    );
  }

  return payload;
}

export function listFootballAnalyticsEvents(): FootballAnalyticsPayload[] {
  return readBuffer();
}

export function clearFootballAnalyticsEvents(): void {
  memoryBuffer.length = 0;
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(ANALYTICS_BUFFER_KEY);
}

export { ANALYTICS_EVENT as FOOTBALL_ANALYTICS_EVENT };
