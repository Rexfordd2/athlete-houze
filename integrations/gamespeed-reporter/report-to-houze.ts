/**
 * Server-only GameSpeed → Athlete Houze reporter.
 * Copy into GameSpeed server/Edge functions. Never import from client bundles.
 */

import { createHmac } from "node:crypto";
import {
  buildGamespeedRoundReport,
  type SavedGamespeedRound,
} from "../../src/lib/intelligence-spine/gamespeed-round-payload";

export { buildGamespeedRoundReport };
export type { SavedGamespeedRound };

export type ReporterConfig = {
  endpoint: string;
  token?: string;
  hmacSecret?: string;
  maxAttempts?: number;
  fetchImpl?: typeof fetch;
};

export type DeliveryResult =
  | { ok: true; status: number; body: unknown; attempts: number; duplicate?: boolean }
  | {
      ok: false;
      status: number | null;
      error: string;
      permanent: boolean;
      attempts: number;
    };

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function signBody(rawBody: string, timestampSeconds: number, secret: string) {
  return createHmac("sha256", secret)
    .update(`${timestampSeconds}.`)
    .update(rawBody)
    .digest("hex");
}

function isPermanentStatus(status: number): boolean {
  return status === 400 || status === 401 || status === 403 || status === 413;
}

export async function sendGamespeedAppReport(
  report: Record<string, unknown>,
  config: ReporterConfig,
): Promise<DeliveryResult> {
  const maxAttempts = config.maxAttempts ?? 4;
  const fetchImpl = config.fetchImpl ?? fetch;
  const rawBody = JSON.stringify(report);
  let attempts = 0;

  while (attempts < maxAttempts) {
    attempts += 1;
    const headers: Record<string, string> = {
      "content-type": "application/json",
      accept: "application/json",
      "x-ah-source": "gamespeed",
    };
    if (config.hmacSecret) {
      const ts = Math.floor(Date.now() / 1000);
      headers["x-ah-timestamp"] = String(ts);
      headers["x-ah-signature"] = `sha256=${signBody(rawBody, ts, config.hmacSecret)}`;
    }
    if (config.token) {
      headers.authorization = `Bearer ${config.token}`;
    }
    try {
      const res = await fetchImpl(config.endpoint, {
        method: "POST",
        headers,
        body: rawBody,
      });
      const text = await res.text();
      let body: unknown = null;
      try {
        body = text ? JSON.parse(text) : null;
      } catch {
        body = { raw: text.slice(0, 200) };
      }
      if (res.ok) {
        const duplicate =
          Boolean(body && typeof body === "object" && "duplicate" in body
            ? (body as { duplicate?: boolean }).duplicate
            : false);
        return { ok: true, status: res.status, body, attempts, duplicate };
      }
      if (isPermanentStatus(res.status)) {
        return {
          ok: false,
          status: res.status,
          error: `permanent_${res.status}`,
          permanent: true,
          attempts,
        };
      }
      if (attempts >= maxAttempts) {
        return {
          ok: false,
          status: res.status,
          error: `temporary_${res.status}`,
          permanent: false,
          attempts,
        };
      }
      await sleep(Math.min(8_000, 250 * 2 ** (attempts - 1)));
    } catch {
      if (attempts >= maxAttempts) {
        return {
          ok: false,
          status: null,
          error: "network_error",
          permanent: false,
          attempts,
        };
      }
      await sleep(Math.min(8_000, 250 * 2 ** (attempts - 1)));
    }
  }
  return { ok: false, status: null, error: "exhausted", permanent: false, attempts };
}

export function loadGamespeedReporterConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): ReporterConfig | null {
  const endpoint = env.ATHLETE_HOUZE_REPORT_URL?.trim();
  const token =
    env.ATHLETE_HOUZE_REPORT_TOKEN?.trim() ||
    env.APP_REPORT_TOKEN_GAMESPEED?.trim();
  const hmacSecret =
    env.ATHLETE_HOUZE_REPORT_HMAC_SECRET?.trim() ||
    env.APP_REPORT_HMAC_SECRET_GAMESPEED?.trim();
  if (!endpoint || (!token && !hmacSecret)) return null;
  return { endpoint, token, hmacSecret };
}

/** Call only after the GameSpeed user_rounds row has been committed. */
export async function reportGamespeedRoundToAthleteHouze(
  row: SavedGamespeedRound,
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl?: typeof fetch,
): Promise<DeliveryResult | { ok: false; skipped: true; reason: string }> {
  const config = loadGamespeedReporterConfigFromEnv(env);
  if (!config) {
    return { ok: false, skipped: true, reason: "reporter_env_not_configured" };
  }
  if (fetchImpl) config.fetchImpl = fetchImpl;
  const report = buildGamespeedRoundReport(row, {
    reportedAt: new Date().toISOString(),
    environment: (env.ATHLETE_HOUZE_REPORT_ENV?.trim() as
      | "local"
      | "test"
      | "staging"
      | "preview"
      | "production") ?? "production",
  });
  return sendGamespeedAppReport(report, config);
}
