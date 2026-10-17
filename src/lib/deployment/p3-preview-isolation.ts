/**
 * P3 hosted-acceptance isolation contract.
 *
 * Layers on `validatePreviewRuntimeEnv` and `authenticatedE2eSafetyFailures`;
 * it does not replace them. Those guards were written for the Cloudflare
 * football-beta preview and accept the legacy preview database. P3 runs on a
 * Vercel branch preview and must not touch that database either: it already
 * holds athlete and consent rows of unknown provenance.
 *
 * Every function returns failure names only. Connection strings, keys, and
 * secrets are never interpolated.
 */
import { createHash } from "node:crypto";
import { authenticatedE2eDatabaseIsProduction } from "./authenticated-e2e-safety";
import { neonEndpointId } from "./migration-target";
import {
  PREVIEW_WORKERS_DEV_URL_PATTERN,
  databaseHostFingerprint,
  isProductionApexHostname,
  previewDatabaseAssertionAccepted,
} from "./preview-environment";

export const P3_SOURCE_BRANCH = "cursor/p3-authenticated-acceptance-b303";
export const P3_VERCEL_TEAM_SLUG = "athleteledger";
export const P3_VERCEL_PROJECT = "athlete-houze";

/**
 * Neon endpoints P3 must never read, migrate, seed, or reset.
 * `ep-spring-base-atxgcqmq` is the football-beta preview project
 * `broad-smoke-50912630`; it is not empty and its provenance is unknown.
 */
export const P3_FROZEN_DATABASE_ENDPOINTS = [
  "ep-rough-shadow-adoal8x9",
  "ep-spring-base-atxgcqmq",
] as const;

/** Value the operator sets only after proving the target database is empty. */
export const P3_DATABASE_ASSERTION = "confirmed_empty_p3_disposable";

/** Founder attestation that the preview HMAC was generated fresh for P3. */
export const P3_HMAC_PROVENANCE = "generated_fresh_for_p3_preview";

const P3_MIN_HMAC_LENGTH = 32;
const SHA_PATTERN = /^[0-9a-f]{40}$/;
const CLERK_DEVELOPMENT_FRONTEND_SUFFIX = ".clerk.accounts.dev";

/**
 * `loopback` and `p3-neon-schema` are schema-preparation targets.
 * `p3-neon-runtime` is the deployed preview, which may use the pooled host.
 */
export type P3DatabaseTargetMode = "loopback" | "p3-neon-schema" | "p3-neon-runtime";

function refusal(detail: string): string {
  return `P3 refused: ${detail}`;
}

function isLoopbackHost(host: string): boolean {
  return host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "[::1]";
}

export function isFrozenP3DatabaseHost(host: string): boolean {
  const lower = host.trim().toLowerCase();
  const endpoint = neonEndpointId(lower);
  return P3_FROZEN_DATABASE_ENDPOINTS.some(
    (frozen) => endpoint === frozen || lower.includes(frozen),
  );
}

/**
 * Database target rules for the empty-database rehearsal and the P3 preview.
 *
 * `loopback` accepts only a local server. The Neon modes accept only the
 * single endpoint the founder named in `P3_NEON_ENDPOINT_ID`, and never a
 * frozen endpoint.
 */
export function p3DatabaseTargetFailures(
  databaseUrl: string | undefined,
  env: Record<string, string | undefined>,
  mode: P3DatabaseTargetMode,
): string[] {
  const failures: string[] = [];
  const url = databaseUrl?.trim();
  if (!url) return [refusal("DATABASE_URL is missing.")];
  const host = databaseHostFingerprint(url);
  if (!host) return [refusal("DATABASE_URL could not be classified.")];

  if (authenticatedE2eDatabaseIsProduction(url, env.PRODUCTION_DATABASE_HOST_FINGERPRINT)) {
    failures.push(refusal("DATABASE_URL is classified as production."));
  }
  if (isFrozenP3DatabaseHost(host)) {
    failures.push(refusal("DATABASE_URL is a frozen database endpoint."));
  }
  if (host.endsWith(".supabase.co") || host.endsWith(".supabase.com")) {
    failures.push(refusal("DATABASE_URL points at Supabase, not the Houze database."));
  }

  if (mode === "loopback") {
    if (!isLoopbackHost(host)) {
      failures.push(refusal("loopback rehearsal requires a local database host."));
    }
    return failures;
  }

  const expected = env.P3_NEON_ENDPOINT_ID?.trim().toLowerCase();
  const endpoint = neonEndpointId(host);
  if (!expected) {
    failures.push(refusal("P3_NEON_ENDPOINT_ID is missing."));
  } else if (P3_FROZEN_DATABASE_ENDPOINTS.some((frozen) => frozen === expected)) {
    failures.push(refusal("P3_NEON_ENDPOINT_ID names a frozen endpoint."));
  } else if (endpoint !== expected) {
    failures.push(refusal("DATABASE_URL endpoint does not match P3_NEON_ENDPOINT_ID."));
  }
  if (mode === "p3-neon-schema" && /-pooler\./.test(host)) {
    failures.push(refusal("schema preparation requires the direct (unpooled) host."));
  }
  if (env.P3_DATABASE_ASSERTION?.trim() !== P3_DATABASE_ASSERTION) {
    failures.push(refusal(`P3_DATABASE_ASSERTION is not ${P3_DATABASE_ASSERTION}.`));
  }
  return failures;
}

/**
 * Frontend API host encoded in a Clerk publishable key, or null.
 * The publishable key is public; this never touches the secret key.
 */
export function clerkFrontendApiFromPublishableKey(key: string | undefined): string | null {
  const match = /^pk_(test|live)_([A-Za-z0-9+/=_-]+)$/.exec(key?.trim() ?? "");
  if (!match) return null;
  try {
    const decoded = Buffer.from(match[2], "base64").toString("utf8");
    const host = decoded.replace(/\$$/, "").trim().toLowerCase();
    return /^[a-z0-9.-]+$/.test(host) ? host : null;
  } catch {
    return null;
  }
}

/** Short non-reversible fingerprint for comparing two apps' shared secret. */
export function p3SecretFingerprint(secret: string): string {
  return createHash("sha256").update(secret.trim()).digest("hex").slice(0, 12);
}

export function p3PreviewSiteOriginHost(raw: string | undefined): string | null {
  if (!raw?.trim()) return null;
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "https:") return null;
    if (url.pathname !== "/" || url.search || url.hash) return null;
    return url.hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function isP3VercelPreviewHost(host: string): boolean {
  return (
    host.startsWith(`${P3_VERCEL_PROJECT}-`) &&
    host.endsWith(`-${P3_VERCEL_TEAM_SLUG}.vercel.app`)
  );
}

const LEGACY_PREVIEW_HOSTS = new Set([
  new URL(PREVIEW_WORKERS_DEV_URL_PATTERN).hostname,
  "beta.athletehouze.com",
]);

function siteOriginFailures(name: string, raw: string | undefined): string[] {
  const host = p3PreviewSiteOriginHost(raw);
  if (!host) return [refusal(`${name} must be an https origin with no path.`)];
  if (isProductionApexHostname(host)) return [refusal(`${name} is the production site.`)];
  if (LEGACY_PREVIEW_HOSTS.has(host)) {
    return [refusal(`${name} is the legacy football-beta preview.`)];
  }
  if (!isP3VercelPreviewHost(host)) {
    return [refusal(`${name} is not an ${P3_VERCEL_PROJECT} Vercel preview for team ${P3_VERCEL_TEAM_SLUG}.`)];
  }
  return [];
}

/**
 * Branch-scoped Preview variables for the Athlete Houze P3 deployment.
 * Run against a private copy of the values before they are entered in Vercel.
 */
export function p3PreviewEnvFailures(env: Record<string, string | undefined>): string[] {
  const failures: string[] = [];

  const appEnv = env.APP_ENV?.trim();
  if (appEnv !== "preview") {
    failures.push(
      refusal(appEnv === "production" ? "APP_ENV is production." : "APP_ENV must be preview."),
    );
  }
  if (!previewDatabaseAssertionAccepted(env.PREVIEW_DATABASE_ASSERTION)) {
    failures.push(refusal("PREVIEW_DATABASE_ASSERTION is not confirmed_non_production."));
  }
  if (!env.PRODUCTION_DATABASE_HOST_FINGERPRINT?.trim()) {
    failures.push(refusal("PRODUCTION_DATABASE_HOST_FINGERPRINT is missing."));
  }
  failures.push(...p3DatabaseTargetFailures(env.DATABASE_URL, env, "p3-neon-runtime"));

  const secret = env.CLERK_SECRET_KEY?.trim() ?? "";
  const publishable = env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() ?? "";
  if (!secret.startsWith("sk_test_")) failures.push(refusal("CLERK_SECRET_KEY is not a test key."));
  if (!publishable.startsWith("pk_test_")) {
    failures.push(refusal("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is not a test key."));
  }
  const frontendApi = clerkFrontendApiFromPublishableKey(publishable);
  if (!frontendApi || !frontendApi.endsWith(CLERK_DEVELOPMENT_FRONTEND_SUFFIX)) {
    failures.push(refusal("Clerk publishable key is not a development instance."));
  }
  const productionFrontendApi = env.PRODUCTION_CLERK_FRONTEND_API?.trim().toLowerCase();
  if (frontendApi && productionFrontendApi && frontendApi === productionFrontendApi) {
    failures.push(refusal("Clerk publishable key belongs to the production instance."));
  }
  const alternate = env.CLERK_PUBLISHABLE_KEY?.trim();
  if (alternate && alternate !== publishable) {
    failures.push(refusal("CLERK_PUBLISHABLE_KEY differs from NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY."));
  }

  failures.push(...siteOriginFailures("SITE_URL", env.SITE_URL));

  const hmac = env.APP_REPORT_HMAC_SECRET?.trim() ?? "";
  if (hmac.length < P3_MIN_HMAC_LENGTH) {
    failures.push(refusal(`APP_REPORT_HMAC_SECRET must be at least ${P3_MIN_HMAC_LENGTH} characters.`));
  }
  if (env.P3_HMAC_PROVENANCE?.trim() !== P3_HMAC_PROVENANCE) {
    failures.push(refusal(`P3_HMAC_PROVENANCE is not ${P3_HMAC_PROVENANCE}.`));
  }

  for (const flag of [
    "ENABLE_DEMO_MUTATIONS",
    "ENABLE_DEMO_RESET",
    "ENABLE_OPERATOR_UI",
    "NEXT_PUBLIC_DEMO_MODE",
  ]) {
    const value = env[flag]?.trim().toLowerCase();
    if (value === "true" || value === "1") failures.push(refusal(`${flag} is enabled.`));
  }

  return failures;
}

/** Target rules for a required P3 Playwright run, checked before a browser starts. */
export function p3PlaywrightTargetFailures(env: Record<string, string | undefined>): string[] {
  const failures = siteOriginFailures("PLAYWRIGHT_BASE_URL", env.PLAYWRIGHT_BASE_URL);
  if (!env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim()) {
    failures.push(refusal("VERCEL_AUTOMATION_BYPASS_SECRET is missing."));
  }
  if (!SHA_PATTERN.test(env.P3_EXPECTED_RELEASE_SHA?.trim() ?? "")) {
    failures.push(refusal("P3_EXPECTED_RELEASE_SHA must be a full 40-character commit SHA."));
  }
  return failures;
}

export function p3AcceptanceRunIsRequired(env: Record<string, string | undefined>): boolean {
  return env.AH_P3_ACCEPTANCE?.trim().toLowerCase() === "required";
}

export function enforceP3PlaywrightTarget(env: Record<string, string | undefined>): void {
  if (!p3AcceptanceRunIsRequired(env)) return;
  const failures = p3PlaywrightTargetFailures(env);
  if (failures.length > 0) throw new Error(failures.join("\n"));
}

/**
 * Unauthenticated `/api/healthz` read from the isolated preview, fetched with
 * the automation bypass header. A 302 to Vercel SSO never reaches this check.
 */
export function p3HostedHealthFailures(
  payload: unknown,
  expectedReleaseSha: string,
): string[] {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return [refusal("health payload is not a JSON object.")];
  }
  const health = payload as Record<string, unknown>;
  const failures: string[] = [];
  if (health.appMode !== "preview") failures.push(refusal("appMode is not preview."));
  if (health.dbConfigured !== true) failures.push(refusal("dbConfigured is not true."));
  if (health.dbReachable !== true) failures.push(refusal("dbReachable is not true."));
  const expected = expectedReleaseSha.trim().toLowerCase();
  if (!SHA_PATTERN.test(expected)) {
    failures.push(refusal("expected release SHA is not a full commit SHA."));
  } else if (typeof health.releaseSha !== "string" || health.releaseSha.toLowerCase() !== expected) {
    failures.push(refusal("releaseSha does not match the candidate."));
  }
  const legal = health.legalConfiguration as Record<string, unknown> | undefined;
  if (legal?.ready !== true) failures.push(refusal("legalConfiguration.ready is not true."));
  if (health.authenticatedWorkflowReady !== true) {
    failures.push(refusal("authenticatedWorkflowReady is not true."));
  }
  if (health.launchReady !== true) failures.push(refusal("launchReady is not true."));
  return failures;
}
