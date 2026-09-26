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
  if (!process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim()) return;
  if (!process.env.PLAYWRIGHT_BASE_URL?.trim()) return;

  await context.route("**/*", async (route) => {
    const extra = vercelProtectionBypassHeaders(route.request().url(), process.env);
    if (!extra) {
      await route.fallback();
      return;
    }
    await route.continue({
      headers: {
        ...route.request().headers(),
        ...extra,
      },
    });
  });

  patchApiRequests(context.request);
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
