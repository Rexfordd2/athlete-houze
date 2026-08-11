/**
 * Privacy-safe first-party analytics for the Founding Athlete Pilot page.
 *
 * Records only generic event names. Never attaches athlete inputs, age band,
 * school, position, graduation year, session snapshot, portfolio results,
 * recruiting matches, or contact information.
 */

export type FoundingPilotAnalyticsEventName =
  | "founding_pilot_page_viewed"
  | "founding_pilot_experience_opened"
  | "founding_pilot_contact_selected";

export interface FoundingPilotAnalyticsPayload {
  event: FoundingPilotAnalyticsEventName;
  at: string;
}

const ANALYTICS_BUFFER_KEY = "athlete-houze-founding-pilot-analytics";
const ANALYTICS_EVENT = "athlete-houze-founding-pilot-analytics";
const MAX_BUFFER = 50;

const memoryBuffer: FoundingPilotAnalyticsPayload[] = [];

const ALLOWED_EVENTS = new Set<FoundingPilotAnalyticsEventName>([
  "founding_pilot_page_viewed",
  "founding_pilot_experience_opened",
  "founding_pilot_contact_selected",
]);

function scrubPayload(
  payload: FoundingPilotAnalyticsPayload,
): FoundingPilotAnalyticsPayload | null {
  if (!ALLOWED_EVENTS.has(payload.event)) return null;
  return {
    event: payload.event,
    at: typeof payload.at === "string" ? payload.at : new Date().toISOString(),
  };
}

function readBuffer(): FoundingPilotAnalyticsPayload[] {
  if (typeof window === "undefined") return [...memoryBuffer];
  try {
    const raw = window.sessionStorage.getItem(ANALYTICS_BUFFER_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is FoundingPilotAnalyticsPayload =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as FoundingPilotAnalyticsPayload).event === "string" &&
        ALLOWED_EVENTS.has((item as FoundingPilotAnalyticsPayload).event),
    );
  } catch {
    return [];
  }
}

function writeBuffer(events: FoundingPilotAnalyticsPayload[]): void {
  const clipped = events.slice(-MAX_BUFFER);
  memoryBuffer.length = 0;
  memoryBuffer.push(...clipped);
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(ANALYTICS_BUFFER_KEY, JSON.stringify(clipped));
  } catch {
    // Analytics must never break UX.
  }
}

/** Emit a founding-pilot event with no athlete or demographic payload. */
export function trackFoundingPilotEvent(
  event: FoundingPilotAnalyticsEventName,
): FoundingPilotAnalyticsPayload | null {
  const payload = scrubPayload({
    event,
    at: new Date().toISOString(),
  });
  if (!payload) return null;

  writeBuffer([...readBuffer(), payload]);

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(ANALYTICS_EVENT, { detail: payload }));
  }

  return payload;
}

export function listFoundingPilotAnalyticsEvents(): FoundingPilotAnalyticsPayload[] {
  return readBuffer();
}

export function clearFoundingPilotAnalyticsEvents(): void {
  memoryBuffer.length = 0;
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(ANALYTICS_BUFFER_KEY);
}

export { ANALYTICS_EVENT as FOUNDING_PILOT_ANALYTICS_EVENT };
