/**
 * Honest connection / evidence-lifecycle states.
 *
 * Distinguishes "this metric is weak" from "we do not currently have
 * enough recent data" so Intelligence cannot treat absence as a score.
 */

export const FRESHNESS_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

export const SOURCE_LIFECYCLES = [
  "connected",
  "syncing",
  "current",
  "stale",
  "partial",
  "error",
  "authorization_expired",
  "disconnected",
  "no_data",
] as const;

export type SourceLifecycle = (typeof SOURCE_LIFECYCLES)[number];

export const FRESHNESS_STATES = [
  "current",
  "stale",
  "no_data",
  "partial",
  "error",
] as const;

export type FreshnessState = (typeof FRESHNESS_STATES)[number];

export function freshnessFromTimestamp(
  iso: string | null | undefined,
  now = Date.now(),
  windowMs = FRESHNESS_WINDOW_MS,
): FreshnessState {
  if (!iso) return "no_data";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "no_data";
  return now - t > windowMs ? "stale" : "current";
}

export function lifecycleFromHints(opts: {
  connected: boolean;
  reportCount: number;
  lastSuccessAt: string | null;
  stale: boolean;
  disconnected?: boolean;
  authorizationExpired?: boolean;
  error?: boolean;
  syncing?: boolean;
}): SourceLifecycle {
  if (opts.error) return "error";
  if (opts.authorizationExpired) return "authorization_expired";
  if (opts.disconnected) return "disconnected";
  if (opts.syncing) return "syncing";
  if (!opts.connected && opts.reportCount === 0) return "no_data";
  if (!opts.connected) return "disconnected";
  if (opts.reportCount === 0) return "no_data";
  if (opts.stale) return "stale";
  if (opts.reportCount > 0 && opts.stale === false) return "current";
  return "partial";
}

/** True when a signal may be cited as current evidence (not as a missing-data gap). */
export function isCurrentEvidence(freshness: FreshnessState): boolean {
  return freshness === "current";
}

export function isMissingOrStale(freshness: FreshnessState): boolean {
  return freshness === "no_data" || freshness === "stale" || freshness === "partial";
}
