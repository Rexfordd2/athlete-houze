/**
 * Public-page Link prefetch policy.
 *
 * Anonymous RSC prefetches of auth-gated destinations follow Clerk's
 * cross-origin redirect to accounts.* and surface as CORS console errors on
 * public mobile surfaces. Prefetch stays enabled for same-origin public routes.
 */

const AUTH_GATED_EXACT = new Set([
  "/dashboard",
  "/recruiting-board",
  "/founder",
  "/founder/demand-crm",
]);

const AUTH_GATED_PREFIXES = [
  "/dashboard/",
  "/recruiting-board?",
  "/recruiting-board/",
  "/founder/",
  "/api/recruiting-board/",
  "/api/passport/",
  "/api/athletes/",
  "/api/orchestration/",
  "/api/agents/",
  "/api/autopilot-actions/",
  "/api/ai/",
  "/api/ownership/",
] as const;

/** Soft-gated operator demos — not Clerk-protected; safe to prefetch. */
const PREFETCH_ALLOWED_DASHBOARD = new Set([
  "/dashboard/demo",
]);

function pathOnly(href: string): string {
  const trimmed = href.trim();
  if (!trimmed) return "";
  const withoutHash = trimmed.split("#")[0] ?? "";
  const path = withoutHash.split("?")[0] ?? withoutHash;
  return path || "";
}

/**
 * Returns whether Next.js should prefetch `href` from an anonymous public page.
 * Explicit `prefetch={false}` on a Link still wins when callers pass it.
 */
export function shouldPrefetchPublicHref(href: string): boolean {
  const path = pathOnly(href);
  if (!path.startsWith("/")) return false;
  if (PREFETCH_ALLOWED_DASHBOARD.has(path)) return true;
  if (AUTH_GATED_EXACT.has(path)) return false;
  for (const prefix of AUTH_GATED_PREFIXES) {
    if (path.startsWith(prefix) || href.trim().startsWith(prefix)) {
      return false;
    }
  }
  return true;
}
