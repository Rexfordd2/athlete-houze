/**
 * Server-only Athlete Houze reporter for NIL Roster-compatible apps
 * (Monster Collective / NIL Roster product surface).
 * Never import from client bundles.
 */

import { createHmac, createHash, randomUUID } from "node:crypto";

export type ReporterConfig = {
  endpoint: string;
  token?: string;
  hmacSecret?: string;
  maxAttempts?: number;
  fetchImpl?: typeof fetch;
};

export type DeliveryResult =
  | { ok: true; status: number; body: unknown; attempts: number }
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
      if (res.ok) return { ok: true, status: res.status, body, attempts };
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
  return { ok: false, status: null, error: "exhausted", permanent: false, attempts };
}

export function loadReporterConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): ReporterConfig | null {
  const endpoint = env.ATHLETE_HOUZE_REPORT_URL?.trim();
  const token =
    env.ATHLETE_HOUZE_REPORT_TOKEN?.trim() || env.APP_REPORT_TOKEN?.trim();
  const hmacSecret = env.ATHLETE_HOUZE_REPORT_HMAC_SECRET?.trim();
  if (!endpoint || (!token && !hmacSecret)) return null;
  return { endpoint, token, hmacSecret };
}

export type NilRosterReportInput = {
  eventType:
    | "athlete.profile.updated"
    | "recruiting.achievement.added"
    | "recruiting.interest.updated"
    | "portfolio.asset.added"
    | "brand.metric.updated"
    | "nil.opportunity.updated"
    | "nil.readiness.updated";
  nilAthleteId: string;
  canonicalAthleteId?: string;
  occurredAt: string;
  summary?: string;
  title?: string;
  metrics?: Record<string, number | string | boolean>;
  idempotencyKey?: string;
  environment?: "local" | "test" | "staging" | "preview" | "production";
};

/** Call only after the NIL Roster source write has committed. */
export async function reportNilRosterEventToAthleteHouze(
  input: NilRosterReportInput,
): Promise<DeliveryResult | { ok: false; skipped: true; reason: string }> {
  const config = loadReporterConfigFromEnv();
  if (!config) {
    return { ok: false, skipped: true, reason: "reporter_env_not_configured" };
  }

  const eventId = `nil-${input.eventType}-${randomUUID()}`;
  const idempotencyKey =
    input.idempotencyKey ??
    createHash("sha256")
      .update(
        [input.eventType, input.nilAthleteId, input.occurredAt, input.summary ?? ""].join(
          "|",
        ),
      )
      .digest("hex")
      .slice(0, 40);

  const report = {
    schemaVersion: "1.0.0",
    eventId,
    eventType: input.eventType,
    sourceApp: "nil_roster",
    sourceEnvironment: input.environment ?? "local",
    externalAthleteId: input.nilAthleteId,
    athleteId: input.canonicalAthleteId,
    occurredAt: input.occurredAt,
    reportedAt: new Date().toISOString(),
    idempotencyKey: `nil:${idempotencyKey}`,
    payload: {
      title: input.title,
      summary: input.summary,
      metrics: input.metrics,
      domainHints: ["opportunity_identity"],
    },
    units: {},
    provenance: {
      sourceReferences: [{ type: "nil_roster_event", id: eventId }],
      deviceOrSystem: "nil_roster",
    },
    confidence: { dataQuality: "medium" as const },
    consent: { sharingScope: "share_safe" as const },
  };

  return sendAppReport(report, config);
}
