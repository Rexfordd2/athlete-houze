/**
 * File importers for outside apps that have no open API.
 *
 * Each importer reads a spreadsheet the athlete (or their coach) exported
 * themselves and turns it into ExternalObservations. Importers never invent a
 * measurement: a blank or unreadable cell is skipped and reported back.
 *
 * Column names are matched by alias because exports differ by app version
 * and by spreadsheet. The OVR aliases follow OVR Connect's described export
 * fields; they have not yet been checked against a real OVR file.
 */

import { createHash } from "node:crypto";
import { sanitizeUntrustedReportText } from "@/lib/intelligence-spine/redaction";
import type { SignalCategory } from "../signals";
import {
  externalSourceKey,
  getExternalProvider,
  type ExternalProviderId,
} from "./catalog";
import {
  headerUnit,
  normalizeHeader,
  parseCsv,
  parseDate,
  parseNumber,
  CSV_MAX_BYTES,
} from "./csv";

export const IMPORT_KINDS = ["vbt_sets", "season_stats", "nil_deals", "metric_rows"] as const;
export type ImportKind = (typeof IMPORT_KINDS)[number];

/** Which file kinds each provider accepts. */
export const PROVIDER_IMPORT_KINDS: Partial<Record<ExternalProviderId, readonly ImportKind[]>> = {
  ovr: ["vbt_sets", "metric_rows"],
  hudl: ["season_stats", "metric_rows"],
  maxpreps: ["season_stats", "metric_rows"],
  opendorse: ["nil_deals"],
};

export type ExternalObservation = {
  provider: ExternalProviderId;
  sourceRecordId: string;
  occurredAt: string;
  category: SignalCategory;
  signalType: string;
  value: number | string | null;
  units: string | null;
  metadata: Record<string, unknown>;
};

export type ImportResult = {
  ok: boolean;
  provider: ExternalProviderId;
  kind: ImportKind;
  rowsRead: number;
  rowsUsed: number;
  skipped: Array<{ row: number; reason: string }>;
  unmappedColumns: string[];
  ignoredColumns: string[];
  warnings: string[];
  observations: ExternalObservation[];
  error?: string;
};

function slug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 48) || "unknown"
  );
}

function cleanText(value: string | undefined, max = 120): string | null {
  if (!value) return null;
  const text = sanitizeUntrustedReportText(value.replace(/[\u0000-\u001f\u007f]/g, " ").trim()).slice(0, max);
  return text.length > 0 ? text : null;
}

function recordId(parts: unknown[]): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 32);
}

type ColumnMap<K extends string> = Partial<Record<K, number>>;

function mapColumns<K extends string>(
  headers: string[],
  aliases: Record<K, readonly string[]>,
): { map: ColumnMap<K>; unmapped: string[] } {
  const map: ColumnMap<K> = {};
  const used = new Set<number>();
  const normalized = headers.map(normalizeHeader);
  // Exact alias matches first, so "peak velocity" never lands on "velocity".
  for (const key of Object.keys(aliases) as K[]) {
    const idx = normalized.findIndex((h, i) => !used.has(i) && aliases[key].includes(h));
    if (idx !== -1) {
      map[key] = idx;
      used.add(idx);
    }
  }
  const unmapped = headers.filter((h, i) => !used.has(i) && h.length > 0);
  return { map, unmapped };
}

function emptyResult(provider: ExternalProviderId, kind: ImportKind, error: string): ImportResult {
  return {
    ok: false,
    provider,
    kind,
    rowsRead: 0,
    rowsUsed: 0,
    skipped: [],
    unmappedColumns: [],
    ignoredColumns: [],
    warnings: [],
    observations: [],
    error,
  };
}

// ---------------------------------------------------------------------------
// Velocity based training sets (OVR)

const VBT_ALIASES = {
  date: ["date", "session date", "workout date", "timestamp", "date time", "datetime", "time"],
  exercise: ["exercise", "exercise name", "movement", "lift"],
  set: ["set", "set number", "set no", "set"],
  reps: ["reps", "rep", "rep count", "repetitions"],
  load: ["load", "weight", "mass", "bar weight"],
  loadUnit: ["unit", "units", "load unit", "weight unit"],
  meanVelocity: ["mean velocity", "avg velocity", "average velocity", "mean concentric velocity", "mcv", "mv", "velocity"],
  peakVelocity: ["peak velocity", "max velocity", "pv", "peak concentric velocity"],
  meanPower: ["mean power", "avg power", "average power", "power"],
  peakPower: ["peak power", "max power"],
  jumpHeight: ["jump height", "height"],
  rom: ["rom", "range of motion", "distance"],
} as const;

type VbtKey = keyof typeof VBT_ALIASES;

const VBT_METRICS: Array<{ key: VbtKey; signal: string; defaultUnit: string | null }> = [
  { key: "load", signal: "load", defaultUnit: null },
  { key: "reps", signal: "reps", defaultUnit: "reps" },
  { key: "meanVelocity", signal: "mean_velocity", defaultUnit: "m/s" },
  { key: "peakVelocity", signal: "peak_velocity", defaultUnit: "m/s" },
  { key: "meanPower", signal: "mean_power", defaultUnit: "W" },
  { key: "peakPower", signal: "peak_power", defaultUnit: "W" },
  { key: "jumpHeight", signal: "jump_height", defaultUnit: null },
  { key: "rom", signal: "range_of_motion", defaultUnit: null },
];

function importVbtSets(provider: ExternalProviderId, headers: string[], rows: string[][]): ImportResult {
  const { map, unmapped } = mapColumns(headers, VBT_ALIASES);
  const result: ImportResult = {
    ok: true,
    provider,
    kind: "vbt_sets",
    rowsRead: rows.length,
    rowsUsed: 0,
    skipped: [],
    unmappedColumns: unmapped,
    ignoredColumns: [],
    warnings: [],
    observations: [],
  };
  if (map.date === undefined) return { ...result, ok: false, error: "No date column found." };
  if (map.exercise === undefined) return { ...result, ok: false, error: "No exercise column found." };
  const metricColumns = VBT_METRICS.filter((m) => map[m.key] !== undefined);
  if (metricColumns.length === 0) {
    return { ...result, ok: false, error: "No velocity, load, power or jump column found." };
  }

  const source = externalSourceKey(provider);
  rows.forEach((row, index) => {
    const rowNumber = index + 2; // header is row 1
    const occurredAt = parseDate(row[map.date!]);
    const exercise = cleanText(row[map.exercise!], 80);
    if (!occurredAt) return void result.skipped.push({ row: rowNumber, reason: "unreadable date" });
    if (!exercise) return void result.skipped.push({ row: rowNumber, reason: "no exercise" });

    const values = metricColumns
      .map((m) => ({ m, value: parseNumber(row[map[m.key]!]) }))
      .filter((v): v is { m: (typeof VBT_METRICS)[number]; value: number } => v.value !== null);
    if (values.length === 0) return void result.skipped.push({ row: rowNumber, reason: "no numbers" });

    const set = map.set !== undefined ? parseNumber(row[map.set]) : null;
    const rowUnit = map.loadUnit !== undefined ? cleanText(row[map.loadUnit], 8)?.toLowerCase() ?? null : null;
    const sourceRecordId = recordId([occurredAt, exercise, set, values.map((v) => [v.m.key, v.value])]);
    const exerciseSlug = slug(exercise);

    for (const { m, value } of values) {
      const columnUnit = headerUnit(headers[map[m.key]!]);
      const units = m.key === "load" ? rowUnit ?? columnUnit ?? null : columnUnit ?? m.defaultUnit;
      result.observations.push({
        provider,
        sourceRecordId,
        occurredAt,
        category: "performance",
        signalType: `${source}.${exerciseSlug}.${m.signal}`,
        value,
        units,
        metadata: { exercise, set, importKind: "vbt_sets", selfExported: true },
      });
    }
    result.rowsUsed++;
  });
  if (map.load !== undefined && map.loadUnit === undefined && !headerUnit(headers[map.load])) {
    result.warnings.push("Load has no unit (kg or lb) in the file, so it is stored without one.");
  }
  return result;
}

// ---------------------------------------------------------------------------
// Season stats (Hudl, MaxPreps): one row per season or game, one column per stat

const STATS_ALIASES = {
  date: ["date", "game date"],
  season: ["season", "year", "school year"],
  sport: ["sport"],
  opponent: ["opponent", "opp", "vs"],
  team: ["team", "school"],
  athlete: ["athlete", "player", "name", "athlete name", "player name"],
  number: ["jersey", "number", "no", "jersey number"],
} as const;

function seasonEndDate(season: string): string | null {
  const years = season.match(/\d{2,4}/g);
  if (!years) return null;
  const last = years[years.length - 1];
  const first = years[0];
  let year = Number(last);
  if (last.length === 2) year = Number(first.slice(0, 2) + last);
  if (year < 1990 || year > 2100) return null;
  return new Date(Date.UTC(year, 5, 30, 12)).toISOString();
}

function importSeasonStats(provider: ExternalProviderId, headers: string[], rows: string[][]): ImportResult {
  const { map, unmapped } = mapColumns(headers, STATS_ALIASES);
  const result: ImportResult = {
    ok: true,
    provider,
    kind: "season_stats",
    rowsRead: rows.length,
    rowsUsed: 0,
    skipped: [],
    unmappedColumns: [],
    ignoredColumns: [],
    warnings: [],
    observations: [],
  };
  if (map.date === undefined && map.season === undefined) {
    return { ...result, ok: false, error: "Add a date or season column so each stat has a time." };
  }
  // Every column that is not an identity column is treated as a stat.
  const statColumns = headers
    .map((h, i) => ({ h, i }))
    .filter(({ h, i }) => h.length > 0 && !Object.values(map).includes(i));
  if (statColumns.length === 0) return { ...result, ok: false, error: "No stat columns found." };
  if (map.athlete !== undefined || map.number !== undefined) {
    result.warnings.push("Name and jersey columns are not stored. Upload only this athlete's own rows.");
  }
  result.ignoredColumns = [map.athlete, map.number]
    .filter((i): i is number => i !== undefined)
    .map((i) => headers[i]);

  const source = externalSourceKey(provider);
  const numericSeen = new Set<number>();
  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    const season = map.season !== undefined ? cleanText(row[map.season], 16) : null;
    const date = map.date !== undefined ? parseDate(row[map.date]) : null;
    const occurredAt = date ?? (season ? seasonEndDate(season) : null);
    if (!occurredAt) return void result.skipped.push({ row: rowNumber, reason: "no readable date or season" });
    const sport = map.sport !== undefined ? cleanText(row[map.sport], 32) : null;
    const opponent = map.opponent !== undefined ? cleanText(row[map.opponent], 80) : null;

    const stats = statColumns
      .map(({ h, i }) => ({ h, i, value: parseNumber(row[i]) }))
      .filter((s): s is { h: string; i: number; value: number } => s.value !== null);
    if (stats.length === 0) return void result.skipped.push({ row: rowNumber, reason: "no numbers" });
    stats.forEach((s) => numericSeen.add(s.i));

    const sourceRecordId = recordId([occurredAt, season, sport, opponent, stats.map((s) => [s.h, s.value])]);
    const prefix = sport ? `${source}.${slug(sport)}` : source;
    for (const stat of stats) {
      result.observations.push({
        provider,
        sourceRecordId,
        occurredAt,
        category: "performance",
        signalType: `${prefix}.${slug(normalizeHeader(stat.h))}`,
        value: stat.value,
        units: headerUnit(stat.h),
        metadata: {
          stat: cleanText(stat.h, 64),
          season,
          sport,
          opponent,
          dateFromSeason: !date,
          importKind: "season_stats",
          selfReported: true,
        },
      });
    }
    result.rowsUsed++;
  });
  result.unmappedColumns = statColumns.filter(({ i }) => !numericSeen.has(i)).map(({ h }) => h);
  void unmapped;
  if (result.observations.some((o) => o.metadata.dateFromSeason)) {
    result.warnings.push("Rows with only a season are dated June 30 of the season's last year.");
  }
  return result;
}

// ---------------------------------------------------------------------------
// NIL deals (Opendorse): one row per deal. Money amounts are never stored.

const NIL_ALIASES = {
  date: ["date", "deal date", "completed", "completed date", "created", "start date"],
  brand: ["brand", "company", "business", "partner", "sponsor"],
  type: ["type", "deal type", "activity", "deliverable", "category"],
  status: ["status", "state"],
  amount: ["amount", "compensation", "payment", "pay", "value", "price", "earnings"],
} as const;

function importNilDeals(provider: ExternalProviderId, headers: string[], rows: string[][]): ImportResult {
  const { map, unmapped } = mapColumns(headers, NIL_ALIASES);
  const result: ImportResult = {
    ok: true,
    provider,
    kind: "nil_deals",
    rowsRead: rows.length,
    rowsUsed: 0,
    skipped: [],
    unmappedColumns: unmapped,
    ignoredColumns: map.amount !== undefined ? [headers[map.amount]] : [],
    warnings: map.amount !== undefined ? ["Deal amounts are not stored."] : [],
    observations: [],
  };
  if (map.date === undefined) return { ...result, ok: false, error: "No date column found." };
  if (map.brand === undefined && map.type === undefined) {
    return { ...result, ok: false, error: "Add a brand or deal type column." };
  }
  const source = externalSourceKey(provider);
  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    const occurredAt = parseDate(row[map.date!]);
    if (!occurredAt) return void result.skipped.push({ row: rowNumber, reason: "unreadable date" });
    const brand = map.brand !== undefined ? cleanText(row[map.brand], 80) : null;
    const type = map.type !== undefined ? cleanText(row[map.type], 60) : null;
    const status = map.status !== undefined ? cleanText(row[map.status], 30) : null;
    if (!brand && !type) return void result.skipped.push({ row: rowNumber, reason: "no brand or type" });
    result.observations.push({
      provider,
      sourceRecordId: recordId([occurredAt, brand, type]),
      occurredAt,
      category: "identity_nil",
      signalType: `${source}.nil_deal`,
      value: type ?? brand,
      units: null,
      metadata: { brand, type, status, importKind: "nil_deals", selfReported: true },
    });
    result.rowsUsed++;
  });
  return result;
}

// ---------------------------------------------------------------------------
// Generic long format: date, metric, value, unit

const METRIC_ALIASES = {
  date: ["date", "timestamp", "datetime", "time"],
  metric: ["metric", "measurement", "test", "name", "stat"],
  value: ["value", "result", "score", "amount"],
  unit: ["unit", "units"],
} as const;

function importMetricRows(provider: ExternalProviderId, headers: string[], rows: string[][]): ImportResult {
  const { map, unmapped } = mapColumns(headers, METRIC_ALIASES);
  const result: ImportResult = {
    ok: true,
    provider,
    kind: "metric_rows",
    rowsRead: rows.length,
    rowsUsed: 0,
    skipped: [],
    unmappedColumns: unmapped,
    ignoredColumns: [],
    warnings: [],
    observations: [],
  };
  if (map.date === undefined || map.metric === undefined || map.value === undefined) {
    return { ...result, ok: false, error: "The file needs date, metric and value columns." };
  }
  const source = externalSourceKey(provider);
  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    const occurredAt = parseDate(row[map.date!]);
    const metric = cleanText(row[map.metric!], 64);
    const value = parseNumber(row[map.value!]);
    if (!occurredAt) return void result.skipped.push({ row: rowNumber, reason: "unreadable date" });
    if (!metric) return void result.skipped.push({ row: rowNumber, reason: "no metric name" });
    if (value === null) return void result.skipped.push({ row: rowNumber, reason: "value is not a number" });
    const units = map.unit !== undefined ? cleanText(row[map.unit], 16) : null;
    result.observations.push({
      provider,
      sourceRecordId: recordId([occurredAt, metric, value, units]),
      occurredAt,
      category: "performance",
      signalType: `${source}.${slug(metric)}`,
      value,
      units,
      metadata: { metric, importKind: "metric_rows", selfReported: true },
    });
    result.rowsUsed++;
  });
  return result;
}

// ---------------------------------------------------------------------------

export function importExternalFile(input: {
  provider: string;
  kind: string;
  text: string;
}): ImportResult {
  const provider = getExternalProvider(input.provider);
  const kind = (IMPORT_KINDS as readonly string[]).includes(input.kind) ? (input.kind as ImportKind) : null;
  const providerId = (provider?.id ?? "ovr") as ExternalProviderId;
  if (!provider || !provider.houzePaths.includes("file_import")) {
    return emptyResult(providerId, kind ?? "metric_rows", "This app does not take file imports.");
  }
  if (!kind || !PROVIDER_IMPORT_KINDS[provider.id]?.includes(kind)) {
    return emptyResult(provider.id, kind ?? "metric_rows", "This file type is not accepted for this app.");
  }
  if (Buffer.byteLength(input.text, "utf8") > CSV_MAX_BYTES) {
    return emptyResult(provider.id, kind, "The file is larger than 2 MB.");
  }
  const { headers, rows } = parseCsv(input.text);
  if (headers.length === 0 || rows.length === 0) {
    return emptyResult(provider.id, kind, "The file has no rows under its header.");
  }
  switch (kind) {
    case "vbt_sets":
      return importVbtSets(provider.id, headers, rows);
    case "season_stats":
      return importSeasonStats(provider.id, headers, rows);
    case "nil_deals":
      return importNilDeals(provider.id, headers, rows);
    case "metric_rows":
      return importMetricRows(provider.id, headers, rows);
  }
}
