/**
 * Cache headers for authenticated HTML and JSON.
 * Prevents Cloudflare / shared caches from storing one user's
 * profile, redirect, or setup status for another user.
 */

import { isApprovedAthleteHouzeOrigin } from "./approved-origins";
import { correlationHeaderName } from "./correlation-id";

export const PRIVATE_NO_STORE_CACHE_CONTROL =
  "private, no-store, no-cache, must-revalidate" as const;

export const PRIVATE_NO_STORE_HEADERS: Record<string, string> = {
  "Cache-Control": PRIVATE_NO_STORE_CACHE_CONTROL,
  "CDN-Cache-Control": "private, no-store",
  "Cloudflare-CDN-Cache-Control": "no-store",
  Pragma: "no-cache",
  Vary: "Cookie, Authorization",
};

export function applyPrivateNoStoreHeaders(headers: {
  set(name: string, value: string): void;
}): void {
  for (const [name, value] of Object.entries(PRIVATE_NO_STORE_HEADERS)) {
    headers.set(name, value);
  }
}

/**
 * Private API headers: no-store plus credentialed CORS only for approved
 * Athlete Houze origins. Never reflects an unknown Origin.
 */
export function applyPrivateApiResponseHeaders(
  headers: { set(name: string, value: string): void },
  request?: Request,
  correlationId?: string,
): void {
  applyPrivateNoStoreHeaders(headers);
  if (correlationId) {
    headers.set(correlationHeaderName(), correlationId);
  }
  const origin = request?.headers.get("origin")?.trim() ?? "";
  if (origin && isApprovedAthleteHouzeOrigin(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.set(
      "Access-Control-Allow-Headers",
      "Authorization, Content-Type, X-Correlation-Id",
    );
    headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    headers.set("Vary", "Origin, Cookie, Authorization");
  }
}
