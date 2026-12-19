/**
 * Pull adapters for OAuth providers. Each turns provider JSON into
 * ExternalObservations; nothing here writes to the database.
 *
 * Only fields documented by the provider are read. Unscored or incomplete
 * records are skipped rather than guessed.
 */

import type { ExternalObservation } from "./importers";
import type { FetchLike } from "./oauth";

const FETCH_TIMEOUT_MS = 15_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** ISO 8601 duration such as PT1H2M30S -> minutes. */
export function isoDurationMinutes(value: unknown): number | null {
  const text = str(value);
  if (!text) return null;
  const match = text.match(/^PT(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?$/);
  if (!match || (!match[1] && !match[2] && !match[3])) return null;
  const minutes = Number(match[1] ?? 0) * 60 + Number(match[2] ?? 0) + Number(match[3] ?? 0) / 60;
  return Math.round(minutes * 10) / 10;
}

function isoFromPolarStart(start: unknown, offsetMinutes: unknown): string | null {
  const text = str(start);
  if (!text) return null;
  // Polar gives local wall time plus an offset in minutes.
  const local = Date.parse(/[zZ]|[+-]\d{2}:?\d{2}$/.test(text) ? text : `${text}Z`);
  if (Number.isNaN(local)) return null;
  const offset = num(offsetMinutes) ?? 0;
  return new Date(local - offset * 60_000).toISOString();
}

export type ProviderFetchResult =
  | { ok: true; observations: ExternalObservation[]; skipped: number }
  | { ok: false; errorCode: "AUTH_EXPIRED" | "PROVIDER_ERROR" | "PROVIDER_UNREACHABLE" | "RESPONSE_INVALID" };

async function getJson(
  fetchImpl: FetchLike,
  url: string,
  accessToken: string,
): Promise<{ ok: true; json: unknown; status: number } | { ok: false; errorCode: "AUTH_EXPIRED" | "PROVIDER_ERROR" | "PROVIDER_UNREACHABLE" | "RESPONSE_INVALID" }> {
  let response: Response;
  try {
    response = await fetchImpl(url, {
      headers: { authorization: `Bearer ${accessToken}`, accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, errorCode: "PROVIDER_UNREACHABLE" };
  }
  if (response.status === 401 || response.status === 403) return { ok: false, errorCode: "AUTH_EXPIRED" };
  if (response.status === 204) return { ok: true, json: null, status: 204 };
  if (!response.ok) return { ok: false, errorCode: "PROVIDER_ERROR" };
  try {
    return { ok: true, json: await response.json(), status: response.status };
  } catch {
    return { ok: false, errorCode: "RESPONSE_INVALID" };
  }
}

// ---------------------------------------------------------------------------
// Polar AccessLink

export const POLAR_API_BASE = "https://www.polaraccesslink.com/v3";

/** Polar requires each user to be registered to the client once after OAuth. 409 means already registered. */
export async function registerPolarUser(input: {
  accessToken: string;
  memberId: string;
  fetchImpl?: FetchLike;
}): Promise<{ ok: true } | { ok: false; errorCode: string }> {
  const fetchImpl = input.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(`${POLAR_API_BASE}/users`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${input.accessToken}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({ "member-id": input.memberId }),
      redirect: "error",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (response.ok || response.status === 409) return { ok: true };
    return { ok: false, errorCode: response.status === 401 ? "AUTH_EXPIRED" : "PROVIDER_ERROR" };
  } catch {
    return { ok: false, errorCode: "PROVIDER_UNREACHABLE" };
  }
}

/** Removes the user from Houze's Polar client; Polar revokes the token. */
export async function deregisterPolarUser(input: {
  accessToken: string;
  polarUserId: string;
  fetchImpl?: FetchLike;
}): Promise<boolean> {
  const fetchImpl = input.fetchImpl ?? fetch;
  if (!/^\d{1,20}$/.test(input.polarUserId)) return false;
  try {
    const response = await fetchImpl(`${POLAR_API_BASE}/users/${input.polarUserId}`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${input.accessToken}` },
      redirect: "error",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    return response.ok || response.status === 404;
  } catch {
    return false;
  }
}

export function polarExercisesToObservations(json: unknown): { observations: ExternalObservation[]; skipped: number } {
  const list = Array.isArray(json) ? json : [];
  const observations: ExternalObservation[] = [];
  let skipped = 0;
  for (const item of list) {
    if (!isRecord(item)) {
      skipped++;
      continue;
    }
    const id = str(item.id) ?? (num(item.id) !== null ? String(item.id) : null);
    const occurredAt = isoFromPolarStart(item.start_time, item.start_time_utc_offset);
    if (!id || !occurredAt) {
      skipped++;
      continue;
    }
    const sport = str(item.detailed_sport_info) ?? str(item.sport) ?? "training";
    const metadata = { sport, importKind: "polar_exercise" };
    const hr = isRecord(item.heart_rate) ? item.heart_rate : {};
    const metrics: Array<[string, number | null, string | null, ExternalObservation["category"]]> = [
      ["session_minutes", isoDurationMinutes(item.duration), "min", "performance"],
      ["distance", num(item.distance), "m", "performance"],
      ["calories", num(item.calories), "kcal", "performance"],
      ["training_load", num(item.training_load), null, "performance"],
      ["heart_rate_avg", num(hr.average), "bpm", "recovery_wellness"],
      ["heart_rate_max", num(hr.maximum), "bpm", "recovery_wellness"],
    ];
    let used = 0;
    for (const [name, value, units, category] of metrics) {
      if (value === null) continue;
      used++;
      observations.push({
        provider: "polar",
        sourceRecordId: id,
        occurredAt,
        category,
        signalType: `ext:polar.${name}`,
        value,
        units,
        metadata,
      });
    }
    if (used === 0) skipped++;
  }
  return { observations, skipped };
}

/** Exercises uploaded to Polar Flow in the last 30 days, after the user connected. */
export async function fetchPolarExercises(input: { accessToken: string; fetchImpl?: FetchLike }): Promise<ProviderFetchResult> {
  const res = await getJson(input.fetchImpl ?? fetch, `${POLAR_API_BASE}/exercises`, input.accessToken);
  if (!res.ok) return res;
  if (res.json !== null && !Array.isArray(res.json)) return { ok: false, errorCode: "RESPONSE_INVALID" };
  return { ok: true, ...polarExercisesToObservations(res.json ?? []) };
}

// ---------------------------------------------------------------------------
// WHOOP

export const WHOOP_API_BASE = "https://api.prod.whoop.com/developer/v2";
const WHOOP_MAX_PAGES = 8; // 25 records a page: about 200 days

export function whoopRecoveriesToObservations(json: unknown): {
  observations: ExternalObservation[];
  skipped: number;
  nextToken: string | null;
} {
  const page = isRecord(json) ? json : {};
  const records = Array.isArray(page.records) ? page.records : [];
  const observations: ExternalObservation[] = [];
  let skipped = 0;
  for (const record of records) {
    if (!isRecord(record) || record.score_state !== "SCORED" || !isRecord(record.score)) {
      skipped++;
      continue;
    }
    const cycleId = num(record.cycle_id) !== null ? String(record.cycle_id) : str(record.cycle_id);
    const occurredAt = str(record.created_at);
    if (!cycleId || !occurredAt || Number.isNaN(Date.parse(occurredAt))) {
      skipped++;
      continue;
    }
    const score = record.score;
    const metrics: Array<[string, number | null, string | null]> = [
      ["recovery_score", num(score.recovery_score), "%"],
      ["resting_heart_rate", num(score.resting_heart_rate), "bpm"],
      ["hrv_rmssd", num(score.hrv_rmssd_milli), "ms"],
    ];
    for (const [name, value, units] of metrics) {
      if (value === null) continue;
      observations.push({
        provider: "whoop",
        sourceRecordId: `cycle-${cycleId}`,
        occurredAt: new Date(occurredAt).toISOString(),
        category: "recovery_wellness",
        signalType: `ext:whoop.${name}`,
        value,
        units,
        metadata: { importKind: "whoop_recovery" },
      });
    }
  }
  const nextToken = str(page.next_token);
  return { observations, skipped, nextToken };
}

export async function fetchWhoopRecoveries(input: {
  accessToken: string;
  since?: Date;
  fetchImpl?: FetchLike;
}): Promise<ProviderFetchResult> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const observations: ExternalObservation[] = [];
  let skipped = 0;
  let nextToken: string | null = null;
  for (let page = 0; page < WHOOP_MAX_PAGES; page++) {
    const url = new URL(`${WHOOP_API_BASE}/recovery`);
    url.searchParams.set("limit", "25");
    if (input.since) url.searchParams.set("start", input.since.toISOString());
    if (nextToken) url.searchParams.set("nextToken", nextToken);
    const res = await getJson(fetchImpl, url.toString(), input.accessToken);
    if (!res.ok) return res;
    const parsed = whoopRecoveriesToObservations(res.json);
    observations.push(...parsed.observations);
    skipped += parsed.skipped;
    nextToken = parsed.nextToken;
    if (!nextToken) break;
  }
  return { ok: true, observations, skipped };
}
