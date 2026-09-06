/**
 * Same-origin relative redirect resolver for post-auth destinations.
 * Rejects external, protocol-relative, javascript:, and malformed values.
 */

/** Landing after sign-in; the athlete gateway then sends NO_ATHLETE_LINK to Setup. */
export const DEFAULT_POST_AUTH_PATH = "/dashboard";

/** Athlete-facing routes allowed as post-auth return destinations. */
const ATHLETE_FACING_PREFIXES = [
  "/dashboard",
  "/football",
  "/opportunity-scan",
] as const;

const BLOCKED_EXACT = new Set([
  "/dashboard/demo",
  "/dashboard/deployment",
  "/dashboard/pilot-proof",
  "/dashboard/gtm-proof",
  "/founder",
]);

const BLOCKED_PREFIXES = [
  "/founder/",
  "/api/",
  "/investors",
  "/investor-package",
] as const;

function stripHashAndDecode(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return null;
  }
  const withoutHash = decoded.split("#")[0] ?? "";
  return withoutHash.trim() || null;
}

/**
 * Returns a safe relative path+query for in-app redirects, or null if rejected.
 */
export function sanitizeReturnPath(
  raw: string | null | undefined,
): string | null {
  if (raw == null) return null;
  const value = stripHashAndDecode(raw);
  if (!value) return null;

  // Absolute / protocol-relative / dangerous schemes
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) return null;
  if (value.startsWith("//")) return null;
  if (!value.startsWith("/")) return null;
  if (value.startsWith("/\\") || value.includes("\\")) return null;
  if (value.includes("://")) return null;

  const pathOnly = value.split("?")[0] ?? value;
  if (!pathOnly.startsWith("/")) return null;
  if (pathOnly.includes("..")) return null;

  if (BLOCKED_EXACT.has(pathOnly)) return null;
  for (const prefix of BLOCKED_PREFIXES) {
    if (pathOnly === prefix.replace(/\/$/, "") || pathOnly.startsWith(prefix)) {
      return null;
    }
  }

  const allowed = ATHLETE_FACING_PREFIXES.some(
    (prefix) => pathOnly === prefix || pathOnly.startsWith(`${prefix}/`),
  );
  if (!allowed) return null;

  // Cap length to avoid abuse
  if (value.length > 512) return null;

  return value;
}

export type ResolvePostAuthRedirectInput = {
  /** Explicit return path from query (redirect / returnTo / redirect_url). */
  requestedPath?: string | null;
  /** True when anonymous Save Board / claim handoff should resume on /football. */
  hasPendingSaveBoard?: boolean;
  pendingSaveBoardPath?: string | null;
};

/**
 * Priority:
 * 1. Valid pending Save Board / claim destination
 * 2. Valid requested athlete-facing route
 * 3. /dashboard (gateway maps missing profile to Setup)
 */
export function resolvePostAuthRedirect(
  input: ResolvePostAuthRedirectInput = {},
): string {
  if (input.hasPendingSaveBoard) {
    const pending =
      sanitizeReturnPath(input.pendingSaveBoardPath) ?? "/football";
    return pending;
  }

  const requested = sanitizeReturnPath(input.requestedPath);
  if (requested) return requested;

  return DEFAULT_POST_AUTH_PATH;
}

/** Build /sign-in or /sign-up href with a validated return destination. */
export function buildAuthEntryHref(
  kind: "sign-in" | "sign-up",
  returnTo?: string | null,
): string {
  const base = kind === "sign-in" ? "/sign-in" : "/sign-up";
  const safe = sanitizeReturnPath(returnTo);
  if (!safe || safe === DEFAULT_POST_AUTH_PATH) return base;
  const param = encodeURIComponent(safe);
  return `${base}?redirect=${param}`;
}

/** Read redirect candidate from URLSearchParams (first match). */
export function readRedirectSearchParam(
  searchParams: URLSearchParams | { get(name: string): string | null },
): string | null {
  return (
    searchParams.get("redirect") ??
    searchParams.get("returnTo") ??
    searchParams.get("redirect_url")
  );
}
