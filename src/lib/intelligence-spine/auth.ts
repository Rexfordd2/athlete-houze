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

export function getGamespeedAppReportToken(): string | null {
  return process.env.APP_REPORT_TOKEN_GAMESPEED?.trim() || null;
}

export function getGamespeedAppReportHmacSecret(): string | null {
  return (
    process.env.APP_REPORT_HMAC_SECRET_GAMESPEED?.trim() ||
    getGamespeedAppReportToken()
  );
}

/** GameSpeed ingest stays disabled until source-scoped credentials exist. */
export function gamespeedIngestConfigured(): boolean {
  return Boolean(
    getGamespeedAppReportToken() ||
      process.env.APP_REPORT_HMAC_SECRET_GAMESPEED?.trim(),
  );
}

export function parseSourceScopeHeader(
  header: string | null | undefined,
): "gamespeed" | "shared" | null {
  const raw = header?.trim().toLowerCase();
  if (!raw) return "shared";
  if (raw === "gamespeed") return "gamespeed";
  if (raw === "vanta" || raw === "nil_roster" || raw === "athlete_houze") {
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
  sourceScope: "gamespeed" | "shared";
};

/**
 * Accept either Bearer token OR valid HMAC.
 * Prefer HMAC when both headers are present.
 * GameSpeed must present `X-AH-Source: gamespeed` and source-scoped secrets.
 * Shared Vanta/NIL credentials never authenticate a GameSpeed report.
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

  const token =
    sourceScope === "gamespeed"
      ? getGamespeedAppReportToken()
      : getAppReportToken();
  const hmacSecret =
    sourceScope === "gamespeed"
      ? getGamespeedAppReportHmacSecret()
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
 * After JSON parse: GameSpeed events must have been authenticated with
 * GameSpeed-scoped credentials. A claimed athleteId is never an auth factor.
 */
export function assertSourceScopeMatchesPayload(opts: {
  sourceScope: "gamespeed" | "shared";
  payloadSourceApp: string;
}): { ok: true } | { ok: false; errorCode: AuthFailureCode } {
  if (opts.payloadSourceApp === "gamespeed") {
    if (opts.sourceScope !== "gamespeed") {
      return { ok: false, errorCode: "SOURCE_SCOPE_REQUIRED" };
    }
    return { ok: true };
  }
  if (opts.sourceScope === "gamespeed") {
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
