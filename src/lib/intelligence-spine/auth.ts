import { createHmac, timingSafeEqual, createHash } from "node:crypto";

const DEFAULT_REPLAY_WINDOW_SECONDS = 300;

export type AuthFailureCode =
  | "AUTH_MISSING"
  | "AUTH_INVALID"
  | "AUTH_REPLAY"
  | "AUTH_NOT_CONFIGURED"
  | "SOURCE_SCOPE_REQUIRED"
  | "ORIGIN_DENIED"
  | "RATE_LIMITED"
  | "PAYLOAD_TOO_LARGE";

function safeEqualStrings(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, "utf8");
  const bBuf = Buffer.from(b, "utf8");
  if (aBuf.length !== bBuf.length) {
    // Compare against self to keep timing roughly constant on length mismatch.
    timingSafeEqual(aBuf, aBuf);
    return false;
  }
  return timingSafeEqual(aBuf, bBuf);
}

export function extractBearerToken(
  authorizationHeader: string | null | undefined,
): string | null {
  if (!authorizationHeader?.startsWith("Bearer ")) return null;
  const token = authorizationHeader.slice("Bearer ".length).trim();
  return token || null;
}

export function getAppReportToken(): string | null {
  const token = process.env.APP_REPORT_TOKEN?.trim();
  return token || null;
}

export function getAppReportHmacSecret(): string | null {
  const secret =
    process.env.APP_REPORT_HMAC_SECRET?.trim() ||
    process.env.APP_REPORT_TOKEN?.trim();
  return secret || null;
}

export function getNilRosterAppReportToken(): string | null {
  return process.env.APP_REPORT_TOKEN_NIL_ROSTER?.trim() || null;
}

export function getNilRosterAppReportHmacSecret(): string | null {
  return (
    process.env.APP_REPORT_HMAC_SECRET_NIL_ROSTER?.trim() ||
    getNilRosterAppReportToken() ||
    getAppReportHmacSecret()
  );
}

export function getGameSpeedAppReportToken(): string | null {
  return process.env.APP_REPORT_TOKEN_GAMESPEED?.trim() || null;
}

/**
 * GameSpeed-scoped HMAC. Falls back to the shared secret when the source
 * secret is unset, so an existing shared sender keeps working.
 */
export function getGameSpeedAppReportHmacSecret(): string | null {
  return (
    process.env.APP_REPORT_HMAC_SECRET_GAMESPEED?.trim() ||
    getGameSpeedAppReportToken() ||
    getAppReportHmacSecret()
  );
}

export function nilRosterIngestConfigured(): boolean {
  return Boolean(
    getNilRosterAppReportToken() ||
      process.env.APP_REPORT_HMAC_SECRET_NIL_ROSTER?.trim() ||
      getAppReportToken() ||
      process.env.APP_REPORT_HMAC_SECRET?.trim(),
  );
}

export type AppReportSourceScope = "nil_roster" | "gamespeed" | "shared";

export function parseSourceScopeHeader(
  header: string | null | undefined,
): AppReportSourceScope | null {
  const raw = header?.trim().toLowerCase();
  if (!raw) return "shared";
  if (raw === "nil_roster") return "nil_roster";
  if (raw === "gamespeed") return "gamespeed";
  if (raw === "vanta" || raw === "athlete_houze" || raw === "secrets_to_athleticism") {
    return "shared";
  }
  return null;
}

export function verifyBearerToken(
  authorizationHeader: string | null | undefined,
  expectedToken: string | null = getAppReportToken(),
): { ok: true } | { ok: false; errorCode: AuthFailureCode } {
  if (!expectedToken) {
    return { ok: false, errorCode: "AUTH_NOT_CONFIGURED" };
  }
  const presented = extractBearerToken(authorizationHeader);
  if (!presented) {
    return { ok: false, errorCode: "AUTH_MISSING" };
  }
  if (!safeEqualStrings(presented, expectedToken)) {
    return { ok: false, errorCode: "AUTH_INVALID" };
  }
  return { ok: true };
}

export function signAppReportBody(
  rawBody: string,
  timestampSeconds: number,
  secret: string,
): string {
  const mac = createHmac("sha256", secret);
  mac.update(`${timestampSeconds}.`);
  mac.update(rawBody);
  return mac.digest("hex");
}

export function verifyHmacSignature(opts: {
  rawBody: string;
  signatureHeader: string | null | undefined;
  timestampHeader: string | null | undefined;
  secret?: string | null;
  nowMs?: number;
  replayWindowSeconds?: number;
}): { ok: true } | { ok: false; errorCode: AuthFailureCode } {
  const secret = opts.secret ?? getAppReportHmacSecret();
  if (!secret) {
    return { ok: false, errorCode: "AUTH_NOT_CONFIGURED" };
  }

  const sigHeader = opts.signatureHeader?.trim() ?? "";
  const match = /^sha256=([a-fA-F0-9]{64})$/.exec(sigHeader);
  if (!match) {
    return { ok: false, errorCode: "AUTH_MISSING" };
  }

  const tsRaw = opts.timestampHeader?.trim() ?? "";
  const ts = Number(tsRaw);
  if (!Number.isFinite(ts) || ts <= 0) {
    return { ok: false, errorCode: "AUTH_INVALID" };
  }

  const nowSec = Math.floor((opts.nowMs ?? Date.now()) / 1000);
  const window = opts.replayWindowSeconds ?? DEFAULT_REPLAY_WINDOW_SECONDS;
  if (Math.abs(nowSec - ts) > window) {
    return { ok: false, errorCode: "AUTH_REPLAY" };
  }

  const expected = signAppReportBody(opts.rawBody, ts, secret);
  if (!safeEqualStrings(expected.toLowerCase(), match[1]!.toLowerCase())) {
    return { ok: false, errorCode: "AUTH_INVALID" };
  }
  return { ok: true };
}

export type AppReportAuthSuccess = {
  ok: true;
  mode: "hmac" | "bearer";
  sourceScope: AppReportSourceScope;
};

/**
 * Accept either Bearer token OR valid HMAC.
 * Prefer HMAC when both headers are present.
 *
 * Existing Vanta/canary senders omit X-AH-Source and keep using shared secrets.
 * NIL Roster production enrollment may send `X-AH-Source: nil_roster`. When
 * scoped NIL secrets exist they are required for that header; otherwise the
 * shared secret is accepted so the synthetic canary path still works.
 */
export function authenticateAppReportRequest(opts: {
  authorizationHeader: string | null | undefined;
  signatureHeader: string | null | undefined;
  timestampHeader: string | null | undefined;
  rawBody: string;
  sourceHeader?: string | null | undefined;
  nowMs?: number;
}): AppReportAuthSuccess | { ok: false; errorCode: AuthFailureCode } {
  const sourceScope = parseSourceScopeHeader(opts.sourceHeader);
  if (sourceScope === null) {
    return { ok: false, errorCode: "AUTH_INVALID" };
  }

  const scopedNilSecretsConfigured = Boolean(
    process.env.APP_REPORT_TOKEN_NIL_ROSTER?.trim() ||
      process.env.APP_REPORT_HMAC_SECRET_NIL_ROSTER?.trim(),
  );
  const scopedGameSpeedSecretsConfigured = Boolean(
    getGameSpeedAppReportToken() || process.env.APP_REPORT_HMAC_SECRET_GAMESPEED?.trim(),
  );
  const token =
    sourceScope === "nil_roster" && scopedNilSecretsConfigured
      ? getNilRosterAppReportToken()
      : sourceScope === "gamespeed" && scopedGameSpeedSecretsConfigured
        ? getGameSpeedAppReportToken()
        : getAppReportToken();
  const hmacSecret =
    sourceScope === "nil_roster"
      ? getNilRosterAppReportHmacSecret()
      : sourceScope === "gamespeed"
        ? getGameSpeedAppReportHmacSecret()
        : getAppReportHmacSecret();

  const hasHmacHeaders =
    Boolean(opts.signatureHeader?.trim()) ||
    Boolean(opts.timestampHeader?.trim());

  if (hasHmacHeaders) {
    const hmac = verifyHmacSignature({
      rawBody: opts.rawBody,
      signatureHeader: opts.signatureHeader,
      timestampHeader: opts.timestampHeader,
      secret: hmacSecret,
      nowMs: opts.nowMs,
    });
    if (hmac.ok) return { ok: true, mode: "hmac", sourceScope };
    const bearer = verifyBearerToken(opts.authorizationHeader, token);
    if (bearer.ok) return { ok: true, mode: "bearer", sourceScope };
    return hmac;
  }

  const bearer = verifyBearerToken(opts.authorizationHeader, token);
  if (!bearer.ok) return bearer;
  return { ok: true, mode: "bearer", sourceScope };
}

/**
 * A claimed athleteId is never an auth factor. Shared credentials may ingest
 * nil_roster canary events. Production enrollment should send X-AH-Source.
 */
export function assertSourceScopeMatchesPayload(opts: {
  sourceScope: AppReportSourceScope;
  payloadSourceApp: string;
}): { ok: true } | { ok: false; errorCode: AuthFailureCode } {
  if (opts.sourceScope === "nil_roster" && opts.payloadSourceApp !== "nil_roster") {
    return { ok: false, errorCode: "AUTH_INVALID" };
  }
  if (opts.sourceScope === "gamespeed" && opts.payloadSourceApp !== "gamespeed") {
    return { ok: false, errorCode: "AUTH_INVALID" };
  }
  return { ok: true };
}

export function hashRawBody(rawBody: string): string {
  return createHash("sha256").update(rawBody, "utf8").digest("hex");
}

export function parseAllowedOrigins(
  envValue: string | undefined = process.env.APP_REPORT_ALLOWED_ORIGINS,
): string[] {
  if (!envValue?.trim()) return [];
  return envValue
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Browser Origin allowlist. Server-to-server callers typically omit Origin —
 * those are allowed. When Origin is present, it must match the allowlist
 * (if configured).
 */
export function checkOriginAllowed(
  originHeader: string | null | undefined,
  allowlist: string[] = parseAllowedOrigins(),
): { ok: true } | { ok: false; errorCode: AuthFailureCode } {
  const origin = originHeader?.trim();
  if (!origin) return { ok: true };
  if (allowlist.length === 0) return { ok: true };
  if (allowlist.includes(origin)) return { ok: true };
  return { ok: false, errorCode: "ORIGIN_DENIED" };
}
