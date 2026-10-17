/**
 * P3 acceptance Preview: restrict authenticated private writes to an explicit
 * allowlist of Clerk subjects (from auth() only — never emails or headers).
 *
 * Active on the isolated P3 branch preview (`APP_ENV=preview` + branch ref or
 * P3-shaped SITE_URL when branch metadata is absent). Production and other
 * previews are unchanged. Misconfiguration on P3 fails closed.
 */
import "server-only";

import {
  P3_SOURCE_BRANCH,
  isP3VercelPreviewHost,
  p3PreviewSiteOriginHost,
} from "./p3-preview-isolation";

export const P3_SYNTHETIC_WRITE_GUARD_ENV = "AH_P3_SYNTHETIC_WRITE_GUARD";
export const P3_ALLOWED_CLERK_SUBJECTS_ENV = "P3_ALLOWED_CLERK_SUBJECTS";
export const P3_ACCEPTANCE_BRANCH_ENV = "P3_ACCEPTANCE_BRANCH";
export const P3_EXPECTED_SYNTHETIC_SUBJECT_COUNT = 5;

/** Hostname fragment for the P3 acceptance Vercel alias (fail-closed SITE_URL id). */
export const P3_ACCEPTANCE_SITE_HOST_MARKER = "cursor-p3-authenticated";

const GENERIC_DENIED_MESSAGE = "Access denied.";
const CLERK_SUBJECT_PATTERN = /^user_[A-Za-z0-9]+$/;

export type P3SyntheticWriteGuardEnv = Record<string, string | undefined>;

export class P3SyntheticWriteAccessDeniedError extends Error {
  readonly status = 403 as const;

  constructor(message = GENERIC_DENIED_MESSAGE) {
    super(message);
    this.name = "P3SyntheticWriteAccessDeniedError";
  }
}

export function isP3SyntheticWriteAccessDeniedError(
  err: unknown,
): err is P3SyntheticWriteAccessDeniedError {
  return err instanceof P3SyntheticWriteAccessDeniedError;
}

function siteUrlIdentifiesP3AcceptancePreview(env: P3SyntheticWriteGuardEnv): boolean {
  const host = p3PreviewSiteOriginHost(env.SITE_URL);
  if (!host) return false;
  if (!isP3VercelPreviewHost(host)) return false;
  return host.includes(P3_ACCEPTANCE_SITE_HOST_MARKER);
}

/** True when this deployment is the Athlete Houze P3 acceptance branch preview. */
export function isP3AcceptancePreviewDeployment(
  env: P3SyntheticWriteGuardEnv = process.env,
): boolean {
  if (env.APP_ENV?.trim() !== "preview") return false;

  const branch =
    env.VERCEL_GIT_COMMIT_REF?.trim() ||
    env.P3_ACCEPTANCE_BRANCH?.trim() ||
    "";

  if (branch === P3_SOURCE_BRANCH) return true;
  if (branch) return false;

  return siteUrlIdentifiesP3AcceptancePreview(env);
}

/** Isolation applies to every authenticated private write on the P3 preview. */
export function p3SyntheticWriteIsolationActive(
  env: P3SyntheticWriteGuardEnv = process.env,
): boolean {
  return isP3AcceptancePreviewDeployment(env);
}

export function p3SyntheticWriteGuardFlagReady(
  env: P3SyntheticWriteGuardEnv = process.env,
): boolean {
  return env.AH_P3_SYNTHETIC_WRITE_GUARD?.trim().toLowerCase() === "required";
}

export type ParsedP3SyntheticAllowlist =
  | { ok: true; subjects: ReadonlySet<string> }
  | { ok: false; reason: "missing" | "malformed" | "wrong_count" };

/** Parse allowlist env — never logs or returns raw config in errors. */
export function parseP3SyntheticClerkSubjectAllowlist(
  env: P3SyntheticWriteGuardEnv = process.env,
): ParsedP3SyntheticAllowlist {
  const raw = env.P3_ALLOWED_CLERK_SUBJECTS?.trim();
  if (!raw) return { ok: false, reason: "missing" };

  const parts = raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length !== P3_EXPECTED_SYNTHETIC_SUBJECT_COUNT) {
    return { ok: false, reason: "wrong_count" };
  }

  const subjects = new Set<string>();
  for (const part of parts) {
    if (!CLERK_SUBJECT_PATTERN.test(part)) {
      return { ok: false, reason: "malformed" };
    }
    if (subjects.has(part)) {
      return { ok: false, reason: "malformed" };
    }
    subjects.add(part);
  }

  return { ok: true, subjects };
}

/** True when guard flag and five-subject allowlist are both valid (P3 only). */
export function p3SyntheticWriteConfigurationReady(
  env: P3SyntheticWriteGuardEnv = process.env,
): boolean {
  if (!p3SyntheticWriteIsolationActive(env)) return true;
  if (!p3SyntheticWriteGuardFlagReady(env)) return false;
  return parseP3SyntheticClerkSubjectAllowlist(env).ok;
}

function logDenied(): void {
  console.info("[p3-write-guard] access denied");
}

function logMisconfigured(): void {
  console.info("[p3-write-guard] isolation misconfigured");
}

/**
 * Call with the verified Clerk subject from auth() before any internal user
 * provisioning or ownership mutation.
 */
export function assertP3SyntheticWriteSubjectAllowed(
  clerkSubject: string,
  env: P3SyntheticWriteGuardEnv = process.env,
): void {
  if (!p3SyntheticWriteIsolationActive(env)) return;

  if (!p3SyntheticWriteGuardFlagReady(env)) {
    logMisconfigured();
    throw new P3SyntheticWriteAccessDeniedError();
  }

  const allowlist = parseP3SyntheticClerkSubjectAllowlist(env);
  if (!allowlist.ok) {
    logMisconfigured();
    throw new P3SyntheticWriteAccessDeniedError();
  }

  const subject = clerkSubject.trim();
  if (!subject || !CLERK_SUBJECT_PATTERN.test(subject)) {
    logDenied();
    throw new P3SyntheticWriteAccessDeniedError();
  }

  if (!allowlist.subjects.has(subject)) {
    logDenied();
    throw new P3SyntheticWriteAccessDeniedError();
  }
}
