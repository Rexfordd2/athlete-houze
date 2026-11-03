/**
 * First-party analytics for outbound task cards.
 *
 * Uses the same abstraction the rest of this app already uses — a bounded
 * sessionStorage buffer plus a `CustomEvent` on `window`, mirroring
 * `@/lib/founding-athlete/analytics` and `@/lib/football-lead-magnet/analytics`.
 * No vendor is added, no network request is made, and nothing here can break UX:
 * a quota or private-mode failure is swallowed.
 *
 * Every field is drawn from a closed enum. There is no free-text payload, so an
 * athlete name, an opportunity, a school, a URL, or a score cannot leak into an
 * event even by accident.
 */

import type {
  EcosystemHandoff,
  HandoffCompletionEvidence,
  HandoffConnectionStatus,
  HandoffProvider,
  HandoffTaskType,
} from "./types";
import { HANDOFF_PROVIDERS, HANDOFF_TASK_TYPES } from "./types";

export type EcosystemHandoffEventName =
  /** The card was rendered where the athlete could read it. */
  | "ecosystem_handoff_viewed"
  /** The athlete activated Open task. */
  | "ecosystem_handoff_opened"
  /** The athlete came back to Athlete Houze after opening the task. */
  | "ecosystem_handoff_returned"
  /** The athlete self-reported finishing. Never proof a result arrived. */
  | "ecosystem_task_marked_complete";

export interface EcosystemHandoffAnalyticsPayload {
  event: EcosystemHandoffEventName;
  at: string;
  provider: HandoffProvider;
  taskType: HandoffTaskType;
  /** The status the athlete was actually shown, so copy can be audited. */
  connectionStatus: HandoffConnectionStatus;
  /** False when the card offered a manual fallback instead of a link. */
  launchable: boolean;
  /**
   * What Athlete Houze could observe. Recorded on every event so a
   * `marked_complete` row can never be mistaken for a delivered result.
   */
  completionEvidence: HandoffCompletionEvidence;
}

const ANALYTICS_BUFFER_KEY = "athlete-houze-ecosystem-handoff-analytics";
const ANALYTICS_EVENT = "athlete-houze-ecosystem-handoff-analytics";
const MAX_BUFFER = 50;

/** In-memory fallback for SSR / vitest (no window). */
const memoryBuffer: EcosystemHandoffAnalyticsPayload[] = [];

const ALLOWED_EVENTS = new Set<EcosystemHandoffEventName>([
  "ecosystem_handoff_viewed",
  "ecosystem_handoff_opened",
  "ecosystem_handoff_returned",
  "ecosystem_task_marked_complete",
]);

const ALLOWED_PROVIDERS = new Set<string>(HANDOFF_PROVIDERS);
const ALLOWED_TASK_TYPES = new Set<string>(HANDOFF_TASK_TYPES);
const ALLOWED_CONNECTION_STATUSES = new Set<string>([
  "connected",
  "not_connected",
  "human_guided",
  "planned",
]);
const ALLOWED_COMPLETION_EVIDENCE = new Set<string>([
  "linked_production_report",
  "athlete_self_report_only",
  "none",
]);

/**
 * Drop anything that is not an exact enum member.
 *
 * Rebuilt field by field rather than spread, so a caller cannot widen the
 * payload by passing extra keys.
 */
function scrubPayload(
  payload: EcosystemHandoffAnalyticsPayload,
): EcosystemHandoffAnalyticsPayload | null {
  if (!ALLOWED_EVENTS.has(payload.event)) return null;
  if (!ALLOWED_PROVIDERS.has(payload.provider)) return null;
  if (!ALLOWED_TASK_TYPES.has(payload.taskType)) return null;
  if (!ALLOWED_CONNECTION_STATUSES.has(payload.connectionStatus)) return null;
  if (!ALLOWED_COMPLETION_EVIDENCE.has(payload.completionEvidence)) return null;
  return {
    event: payload.event,
    at: typeof payload.at === "string" ? payload.at : new Date().toISOString(),
    provider: payload.provider,
    taskType: payload.taskType,
    connectionStatus: payload.connectionStatus,
    launchable: payload.launchable === true,
    completionEvidence: payload.completionEvidence,
  };
}

function readBuffer(): EcosystemHandoffAnalyticsPayload[] {
  if (typeof window === "undefined") return [...memoryBuffer];
  try {
    const raw = window.sessionStorage.getItem(ANALYTICS_BUFFER_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) =>
        item && typeof item === "object"
          ? scrubPayload(item as EcosystemHandoffAnalyticsPayload)
          : null,
      )
      .filter((item): item is EcosystemHandoffAnalyticsPayload => item !== null);
  } catch {
    return [];
  }
}

function writeBuffer(events: EcosystemHandoffAnalyticsPayload[]): void {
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

/** Emit one handoff event, described entirely by the card the athlete saw. */
export function trackEcosystemHandoffEvent(
  event: EcosystemHandoffEventName,
  handoff: Pick<
    EcosystemHandoff,
    "provider" | "taskType" | "connectionStatus" | "completionEvidence" | "launchUrl"
  >,
): EcosystemHandoffAnalyticsPayload | null {
  const payload = scrubPayload({
    event,
    at: new Date().toISOString(),
    provider: handoff.provider,
    taskType: handoff.taskType,
    connectionStatus: handoff.connectionStatus,
    launchable: Boolean(handoff.launchUrl),
    completionEvidence: handoff.completionEvidence,
  });
  if (!payload) return null;

  writeBuffer([...readBuffer(), payload]);

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(ANALYTICS_EVENT, { detail: payload }));
  }

  return payload;
}

export function listEcosystemHandoffEvents(): EcosystemHandoffAnalyticsPayload[] {
  return readBuffer();
}

export function clearEcosystemHandoffEvents(): void {
  memoryBuffer.length = 0;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(ANALYTICS_BUFFER_KEY);
  } catch {
    // Ignore private-mode failures.
  }
}

export { ANALYTICS_EVENT as ECOSYSTEM_HANDOFF_ANALYTICS_EVENT };
