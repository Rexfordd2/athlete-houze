/**
 * Clerk development instances identify the browser with a dev-browser token
 * kept in two cookies, `__clerk_db_jwt` and `__clerk_db_jwt_<suffix>`. Clerk's
 * browser SDK rewrites them after every Frontend API response that carries
 * the token: it deletes both, then sets the suffixed cookie, then the plain
 * one. Each write reaches the browser's cookie store separately, so a page
 * load or fetch sent during that rewrite can carry one cookie or neither.
 *
 * The server then reads the missing cookie, finds no dev-browser token, and
 * either answers a signed-out 404 (APIs) or starts a handshake without a dev
 * browser, which mints a new one and signs the user out (pages).
 *
 * The repair below only restores the token the same browser already holds:
 * from the sibling cookie, or from an app-owned HttpOnly copy that Clerk's SDK
 * never touches. The session token is still verified by Clerk as usual; the
 * dev-browser token only names the browser. Production instances have no dev
 * browser, so this never runs for live keys.
 */

export const DEV_BROWSER_COOKIE = "__clerk_db_jwt";
export const DEV_BROWSER_COPY_COOKIE = "ah_clerk_dev_browser";

export function isDevelopmentPublishableKey(publishableKey: string | undefined): boolean {
  const key = publishableKey?.trim() ?? "";
  return key.startsWith("pk_test_");
}

/** Clerk's cookie suffix: the first 8 base64url characters of SHA-1(publishable key). */
export async function clerkCookieSuffix(publishableKey: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(publishableKey));
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .substring(0, 8);
}

const DEV_BROWSER_COPY_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;
/** Dev-browser tokens are JWTs; anything else is ignored rather than echoed into a cookie. */
const TOKEN_PATTERN = /^[A-Za-z0-9._-]{1,4096}$/;

function readCookie(cookieHeader: string, name: string): string | null {
  for (const part of cookieHeader.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) {
      const value = part.slice(index + 1).trim();
      return TOKEN_PATTERN.test(value) ? value : null;
    }
  }
  return null;
}

/** Set-Cookie value for the app-owned copy. HttpOnly, so Clerk's SDK cannot rewrite it. */
export function devBrowserCopyCookie(token: string, secure: boolean): string {
  return [
    `${DEV_BROWSER_COPY_COOKIE}=${token}`,
    "Path=/",
    `Max-Age=${DEV_BROWSER_COPY_MAX_AGE_SECONDS}`,
    "HttpOnly",
    "SameSite=Lax",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

export type DevBrowserCookieRepair = {
  /** The cookie header Clerk should see. Unchanged unless `repaired` is not "none". */
  cookieHeader: string;
  repaired: "none" | "sibling" | "copy";
  /** The dev-browser token the browser currently holds, when it sent one. */
  currentToken: string | null;
  /** True when the app-owned copy should be (re)written to `currentToken`. */
  refreshCopy: boolean;
};

export function repairDevBrowserCookies(
  cookieHeader: string | null | undefined,
  cookieSuffix: string,
): DevBrowserCookieRepair {
  const header = cookieHeader ?? "";
  const suffixedName = `${DEV_BROWSER_COOKIE}_${cookieSuffix}`;
  const plain = readCookie(header, DEV_BROWSER_COOKIE);
  const suffixed = readCookie(header, suffixedName);
  const copy = readCookie(header, DEV_BROWSER_COPY_COOKIE);
  // The SDK writes the suffixed cookie first, so it is the newer one mid-rewrite.
  const currentToken = suffixed ?? plain;
  const refreshCopy = Boolean(currentToken && currentToken !== copy);

  const append = (pairs: Array<[string, string]>) =>
    [header.trim(), ...pairs.map(([name, value]) => `${name}=${value}`)]
      .filter(Boolean)
      .join("; ");

  if (plain && suffixed) {
    return { cookieHeader: header, repaired: "none", currentToken, refreshCopy };
  }
  if (plain || suffixed) {
    const missing: [string, string] = plain
      ? [suffixedName, plain]
      : [DEV_BROWSER_COOKIE, suffixed!];
    return { cookieHeader: append([missing]), repaired: "sibling", currentToken, refreshCopy };
  }
  if (copy) {
    return {
      cookieHeader: append([
        [suffixedName, copy],
        [DEV_BROWSER_COOKIE, copy],
      ]),
      repaired: "copy",
      currentToken: null,
      refreshCopy: false,
    };
  }
  return { cookieHeader: header, repaired: "none", currentToken: null, refreshCopy: false };
}
