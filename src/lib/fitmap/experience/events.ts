/**
 * Privacy-safe FitMap product events.
 * Counters only — never athlete names, schools, notes, URLs, or payloads.
 */

export const FITMAP_SAFE_EVENTS = [
  "preference_completion",
  "program_viewed",
  "program_compared",
  "source_opened",
  "shortlist_status_changed",
  "visit_checklist_completed",
  "family_summary_created",
] as const;

export type FitMapSafeEvent = (typeof FITMAP_SAFE_EVENTS)[number];

const counters: Record<FitMapSafeEvent, number> = {
  preference_completion: 0,
  program_viewed: 0,
  program_compared: 0,
  source_opened: 0,
  shortlist_status_changed: 0,
  visit_checklist_completed: 0,
  family_summary_created: 0,
};

export function isFitMapSafeEvent(value: unknown): value is FitMapSafeEvent {
  return typeof value === "string" && (FITMAP_SAFE_EVENTS as readonly string[]).includes(value);
}

export function recordFitMapSafeEvent(name: FitMapSafeEvent, by = 1): void {
  counters[name] += by;
}

export function getFitMapSafeEventSnapshot(): Record<FitMapSafeEvent, number> {
  return { ...counters };
}

export function resetFitMapSafeEventsForTests(): void {
  for (const key of FITMAP_SAFE_EVENTS) counters[key] = 0;
}
