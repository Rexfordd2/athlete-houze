/**
 * Server-only Athlete Houze report sender.
 * Copy or import from source apps (Vanta / NIL Roster). Never bundle into client code.
 */

import { createHmac } from "node:crypto";

export type ReporterConfig = {
  endpoint: string;
  /** Shared bearer token — server env only */
  token?: string;
  /** HMAC secret — preferred when set */
  hmacSecret?: string;
  maxAttempts?: number;
  fetchImpl?: typeof fetch;
};

export type DeliveryResult =
  | {
      ok: true;
      status: number;
      body: unknown;
      attempts: number;
    }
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

export async function sendAppReport(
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
        return { ok: true, status: res.status, body, attempts };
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
    } catch (err) {
      if (attempts >= maxAttempts) {
        return {
          ok: false,
          status: null,
          error: err instanceof Error ? err.name : "network_error",
          permanent: false,
          attempts,
        };
      }
      await sleep(Math.min(8_000, 250 * 2 ** (attempts - 1)));
    }
  }

  return {
    ok: false,
    status: null,
    error: "exhausted",
    permanent: false,
    attempts,
  };
}

export function loadReporterConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): ReporterConfig | null {
  const endpoint = env.ATHLETE_HOUZE_REPORT_URL?.trim();
  const token = env.ATHLETE_HOUZE_REPORT_TOKEN?.trim() || env.APP_REPORT_TOKEN?.trim();
  const hmacSecret = env.ATHLETE_HOUZE_REPORT_HMAC_SECRET?.trim();
  if (!endpoint) return null;
  if (!token && !hmacSecret) return null;
  return { endpoint, token, hmacSecret };
}
