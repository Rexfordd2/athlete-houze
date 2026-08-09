/**
 * Privacy-safe Intelligence pipeline counters.
 * Never stores athlete content, contact info, school, position, or payloads.
 */

export type IntelligenceMetricName =
  | "source_events_accepted"
  | "source_events_rejected"
  | "source_events_duplicated"
  | "identity_resolution_failures"
  | "events_quarantined"
  | "projection_failures"
  | "stale_evidence_views"
  | "ai_provider_failures"
  | "authorization_denials"
  | "ingest_auth_failures";

type CounterBag = Record<IntelligenceMetricName, number>;

const counters: CounterBag = {
  source_events_accepted: 0,
  source_events_rejected: 0,
  source_events_duplicated: 0,
  identity_resolution_failures: 0,
  events_quarantined: 0,
  projection_failures: 0,
  stale_evidence_views: 0,
  ai_provider_failures: 0,
  authorization_denials: 0,
  ingest_auth_failures: 0,
};

let lastHealthySourceAt: string | null = null;
let lastProjectionSuccessAt: string | null = null;
let lastProjectionFailureAt: string | null = null;
let lastIngestLatencyMs: number | null = null;

export function recordIntelligenceMetric(
  name: IntelligenceMetricName,
  by = 1,
): void {
  counters[name] += by;
}

export function recordIngestLatency(ms: number): void {
  lastIngestLatencyMs = Math.max(0, Math.round(ms));
}

export function recordHealthySourceSync(at = new Date()): void {
  lastHealthySourceAt = at.toISOString();
}

export function recordProjectionSuccess(at = new Date()): void {
  lastProjectionSuccessAt = at.toISOString();
}

export function recordProjectionFailure(at = new Date()): void {
  lastProjectionFailureAt = at.toISOString();
  recordIntelligenceMetric("projection_failures");
}

export function getIntelligenceMetricsSnapshot() {
  return {
    counters: { ...counters },
    lastHealthySourceAt,
    lastProjectionSuccessAt,
    lastProjectionFailureAt,
    lastIngestLatencyMs,
  };
}

/** Test-only reset. */
export function resetIntelligenceMetrics(): void {
  for (const key of Object.keys(counters) as IntelligenceMetricName[]) {
    counters[key] = 0;
  }
  lastHealthySourceAt = null;
  lastProjectionSuccessAt = null;
  lastProjectionFailureAt = null;
  lastIngestLatencyMs = null;
}
