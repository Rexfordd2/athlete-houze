/**
 * Canonical Athlete Signal model.
 *
 * Incoming app_reports keep their wire schema. Adapters here translate
 * provider payloads into a source-agnostic signal so Athlete Graph and
 * Intelligence never bind to Vanta / GameSpeed / NIL Roster field names.
 *
 * Signals are derived. They never invent measurements the source did not send.
 */

import type { AppReportRow } from "@/db/schema";
import {
  freshnessFromTimestamp,
  type FreshnessState,
} from "./freshness";
import { getIntegration } from "./registry";

export const SIGNAL_CATEGORIES = [
  "performance",
  "cognitive",
  "movement",
  "recruiting",
  "identity_nil",
  "academic_eligibility",
  "recovery_wellness",
  "opportunity",
  "other",
] as const;

export type SignalCategory = (typeof SIGNAL_CATEGORIES)[number];

export type AthleteSignal = {
  athleteId: string;
  source: string;
  sourceRecordId: string;
  category: SignalCategory;
  signalType: string;
  value: number | string | boolean | null;
  units: string | null;
  timestamp: string;
  effectivePeriod: { start: string; end: string } | null;
  confidence: number | null;
  freshness: FreshnessState;
  sourceUrl: string | null;
  metadata: Record<string, unknown>;
  visibility: string;
  ingestedAt: string;
  version: number;
  eventId: string;
  identityKey: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function signalIdentityKey(parts: {
  athleteId: string;
  source: string;
  sourceRecordId: string;
  signalType: string;
  version?: number;
}): string {
  return [
    parts.athleteId,
    parts.source,
    parts.sourceRecordId,
    parts.signalType,
    String(parts.version ?? 1),
  ].join("|");
}

export function categoryForEvent(eventType: string, sourceApp: string): SignalCategory {
  if (sourceApp === "gamespeed" || eventType.startsWith("gamespeed.")) {
    return "cognitive";
  }
  if (eventType.startsWith("performance.form")) return "movement";
  if (eventType.startsWith("performance.")) return "performance";
  if (eventType.startsWith("recruiting.")) return "recruiting";
  if (eventType.startsWith("nil.") || eventType.startsWith("brand.")) {
    return "identity_nil";
  }
  if (eventType.startsWith("portfolio.") || eventType.startsWith("athlete.profile")) {
    return "identity_nil";
  }
  if (eventType.startsWith("academic.")) return "academic_eligibility";
  if (eventType.startsWith("recovery.") || eventType.startsWith("wellness.")) {
    return "recovery_wellness";
  }
  return "other";
}

function sourceRecordIdFrom(report: AppReportRow): string {
  const provenance = isRecord(report.provenance) ? report.provenance : {};
  return (
    asString(provenance.sourceRecordId) ??
    report.eventId
  );
}

function sourceUrlFrom(report: AppReportRow): string | null {
  const provenance = isRecord(report.provenance) ? report.provenance : {};
  const refs = Array.isArray(provenance.sourceReferences)
    ? provenance.sourceReferences
    : [];
  for (const ref of refs) {
    if (isRecord(ref) && typeof ref.url === "string" && ref.url.startsWith("https://")) {
      return ref.url;
    }
  }
  return null;
}

function visibilityFrom(report: AppReportRow): string {
  const consent = isRecord(report.consent) ? report.consent : {};
  return asString(consent.sharingScope) ?? "unknown";
}

function confidenceFrom(report: AppReportRow): number | null {
  const confidence = isRecord(report.confidence) ? report.confidence : {};
  return asNumber(confidence.score);
}

function pushSignal(
  out: AthleteSignal[],
  report: AppReportRow,
  opts: {
    signalType: string;
    value: number | string | boolean | null;
    units: string | null;
    metadata?: Record<string, unknown>;
    now?: Date;
  },
): void {
  const athleteId = report.athleteId;
  if (!athleteId) return;
  const sourceRecordId = sourceRecordIdFrom(report);
  const version = 1;
  const timestamp = report.occurredAt.toISOString();
  out.push({
    athleteId,
    source: report.sourceApp,
    sourceRecordId,
    category: categoryForEvent(report.eventType, report.sourceApp),
    signalType: opts.signalType,
    value: opts.value,
    units: opts.units,
    timestamp,
    effectivePeriod: null,
    confidence: confidenceFrom(report),
    freshness: freshnessFromTimestamp(timestamp, opts.now?.getTime()),
    sourceUrl: sourceUrlFrom(report),
    metadata: {
      eventType: report.eventType,
      identityStatus: report.identityStatus,
      ...(opts.metadata ?? {}),
    },
    visibility: visibilityFrom(report),
    ingestedAt: report.reportedAt.toISOString(),
    version,
    eventId: report.eventId,
    identityKey: signalIdentityKey({
      athleteId,
      source: report.sourceApp,
      sourceRecordId,
      signalType: opts.signalType,
      version,
    }),
  });
}

function extractMetricSignals(report: AppReportRow, now?: Date): AthleteSignal[] {
  const out: AthleteSignal[] = [];
  const payload = isRecord(report.payload) ? report.payload : {};
  const metrics = isRecord(payload.metrics) ? payload.metrics : {};
  const units = isRecord(report.units) ? report.units : {};
  const measurements = Array.isArray(payload.measurements)
    ? payload.measurements
    : [];

  const used = new Set<string>();

  for (const [name, raw] of Object.entries(metrics)) {
    const numeric = asNumber(raw);
    const text = typeof raw === "boolean" || typeof raw === "string" ? raw : null;
    if (numeric == null && text == null) continue;
    used.add(name);
    pushSignal(out, report, {
      signalType: `${report.sourceApp}.${name}`,
      value: numeric ?? text,
      units: asString(units[name]),
      now,
    });
  }

  for (const item of measurements) {
    if (!isRecord(item)) continue;
    const name = asString(item.name);
    const value = asNumber(item.value);
    if (!name || value == null || used.has(name)) continue;
    used.add(name);
    pushSignal(out, report, {
      signalType: `${report.sourceApp}.${name}`,
      value,
      units: asString(item.normalizedUnit) ?? asString(item.unit),
      metadata: { fromMeasurement: true },
      now,
    });
  }

  if (out.length === 0) {
    pushSignal(out, report, {
      signalType: report.eventType,
      value: asString(payload.summary) ?? asString(payload.title),
      units: null,
      now,
    });
  }

  return out;
}

/**
 * Provider adapters. Graph/Intelligence call this — never a provider schema.
 */
export function extractSignalsFromReport(
  report: AppReportRow,
  now?: Date,
): AthleteSignal[] {
  if (report.processingStatus && report.processingStatus !== "accepted") {
    return [];
  }
  if (report.identityStatus === "conflict" || report.identityStatus === "unresolved") {
    return [];
  }
  const integration = getIntegration(report.sourceApp);
  if (integration && !integration.capabilities.intelligence && !integration.capabilities.graph) {
    return [];
  }
  return extractMetricSignals(report, now);
}

export function extractSignalsFromReports(
  reports: AppReportRow[],
  now?: Date,
): AthleteSignal[] {
  return upsertSignals(
    [],
    reports.flatMap((report) => extractSignalsFromReport(report, now)),
  );
}

/** Idempotent merge: same identityKey overwrites, never duplicates. */
export function upsertSignals(
  existing: AthleteSignal[],
  incoming: AthleteSignal[],
): AthleteSignal[] {
  const map = new Map<string, AthleteSignal>();
  for (const signal of existing) map.set(signal.identityKey, signal);
  for (const signal of incoming) map.set(signal.identityKey, signal);
  return [...map.values()].sort(
    (a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp),
  );
}

export function numericSeries(
  signals: AthleteSignal[],
  signalType: string,
): Array<{ timestamp: string; value: number; eventId: string; source: string }> {
  return signals
    .filter(
      (signal) =>
        signal.signalType === signalType && typeof signal.value === "number",
    )
    .map((signal) => ({
      timestamp: signal.timestamp,
      value: signal.value as number,
      eventId: signal.eventId,
      source: signal.source,
    }))
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
}

export type MetricTrend = {
  signalType: string;
  direction: "up" | "flat" | "down" | "insufficient_data";
  delta: number | null;
  sampleCount: number;
  latest: number | null;
  latestAt: string | null;
  freshness: FreshnessState;
  evidenceEventIds: string[];
  source: string;
};

export function trendForNumericSignal(
  signals: AthleteSignal[],
  signalType: string,
  now?: Date,
): MetricTrend {
  const series = numericSeries(signals, signalType);
  const latestPoint = series[series.length - 1];
  const freshness = freshnessFromTimestamp(latestPoint?.timestamp, now?.getTime());
  if (series.length < 2) {
    return {
      signalType,
      direction: "insufficient_data",
      delta: null,
      sampleCount: series.length,
      latest: latestPoint?.value ?? null,
      latestAt: latestPoint?.timestamp ?? null,
      freshness: series.length === 0 ? "no_data" : freshness,
      evidenceEventIds: series.map((p) => p.eventId),
      source: latestPoint?.source ?? signalType.split(".")[0] ?? "unknown",
    };
  }
  const mid = Math.floor(series.length / 2);
  const mean = (slice: typeof series) =>
    slice.reduce((sum, p) => sum + p.value, 0) / slice.length;
  const first = mean(series.slice(0, mid));
  const second = mean(series.slice(mid));
  const delta = second - first;
  const scale = Math.max(Math.abs(first), 1);
  const direction =
    Math.abs(delta) / scale < 0.02 ? "flat" : delta > 0 ? "up" : "down";
  return {
    signalType,
    direction,
    delta,
    sampleCount: series.length,
    latest: latestPoint.value,
    latestAt: latestPoint.timestamp,
    freshness,
    evidenceEventIds: series.map((p) => p.eventId),
    source: latestPoint.source,
  };
}
