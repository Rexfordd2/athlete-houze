/**
 * Install Vercel Protection Bypass for Automation on one browser context.
 *
 * Browser requests to any other origin fall through, so Clerk's own route
 * still runs. API requests made through the context receive the headers only
 * when their URL is the configured Playwright origin. The secret is never logged.
 */
import type { APIRequestContext, BrowserContext } from "@playwright/test";
import { vercelProtectionBypassHeaders } from "../../src/lib/deployment/vercel-protection-bypass";

const API_METHODS = ["get", "post", "put", "patch", "delete", "head", "fetch"] as const;

export async function installVercelProtectionBypass(
  context: BrowserContext,
): Promise<void> {
  const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim();
  const base = process.env.PLAYWRIGHT_BASE_URL?.trim();
  if (!secret || !base) return;

  const target = new URL(base);
  const response = await fetch(target.origin, {
    headers: {
      "x-vercel-protection-bypass": secret,
      "x-vercel-set-bypass-cookie": "true",
    },
    redirect: "manual",
  });
  const setCookies = typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie()
    : [];
  const cookies = setCookies
    .map((header) => parseBypassCookie(header, target.hostname))
    .filter((cookie): cookie is NonNullable<typeof cookie> => cookie !== null);
  if (cookies.length > 0) await context.addCookies(cookies);

  // The document cookie covers browser navigations. API calls send only the
  // bypass secret: asking Vercel to set the cookie again turns those calls
  // into redirects and can leave Playwright waiting until the action timeout.
  patchApiRequests(context.request);
}

function parseBypassCookie(header: string, fallbackDomain: string) {
  const [pair, ...attributes] = header.split(";").map((part) => part.trim());
  const splitAt = pair.indexOf("=");
  if (splitAt <= 0) return null;
  const name = pair.slice(0, splitAt);
  const value = pair.slice(splitAt + 1);
  let path = "/";
  let domain = fallbackDomain;
  let httpOnly = false;
  let secure = true;
  let sameSite: "Lax" | "Strict" | "None" = "Lax";
  for (const attribute of attributes) {
    const [rawKey, rawValue] = attribute.split("=");
    const key = rawKey.toLowerCase();
    if (key === "path" && rawValue) path = rawValue;
    if (key === "domain" && rawValue) domain = rawValue.replace(/^\./, "");
    if (key === "httponly") httpOnly = true;
    if (key === "secure") secure = true;
    if (key === "samesite" && rawValue) {
      const site = rawValue.toLowerCase();
      sameSite = site === "strict" ? "Strict" : site === "none" ? "None" : "Lax";
    }
  }
  return { name, value, domain, path, httpOnly, secure, sameSite };
}

function patchApiRequests(request: APIRequestContext): void {
  for (const method of API_METHODS) {
    const original = request[method].bind(request) as (
      ...args: unknown[]
    ) => Promise<unknown>;
    const wrapped = (...args: unknown[]): Promise<unknown> => {
      const url = args[0];
      if (typeof url !== "string") return original(...args);
      const options = (args[1] ?? {}) as { headers?: Record<string, string> };
      const extra = vercelProtectionBypassHeaders(url, process.env);
      if (!extra) return original(url, options);
      return original(url, {
        ...options,
        headers: { ...options.headers, ...extra },
      });
    };
    (request as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>)[method] =
      wrapped;
  }
}
