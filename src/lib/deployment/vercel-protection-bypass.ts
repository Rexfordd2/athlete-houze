/**
 * Headers for Vercel's Protection Bypass for Automation.
 *
 * The secret is attached only when the request origin is the configured
 * Playwright base URL. Other hosts, including Clerk, never receive it.
 * The secret is never included in error text.
 */
const BYPASS_HEADER = "x-vercel-protection-bypass";
const BYPASS_COOKIE_HEADER = "x-vercel-set-bypass-cookie";

export function vercelProtectionBypassHeaders(
  requestUrl: string,
  env: Record<string, string | undefined>,
): Record<string, string> | undefined {
  const secret = env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim();
  const base = env.PLAYWRIGHT_BASE_URL?.trim();
  if (!secret || !base) return undefined;
  let target: URL;
  let request: URL;
  try {
    target = new URL(base);
    request = new URL(requestUrl, target);
  } catch {
    return undefined;
  }
  if (request.origin !== target.origin) return undefined;
  return {
    [BYPASS_HEADER]: secret,
    [BYPASS_COOKIE_HEADER]: "true",
  };
}

function acceptanceRunIsRequired(env: Record<string, string | undefined>): boolean {
  const flag = env.AH_AUTHENTICATED_ACCEPTANCE?.trim().toLowerCase();
  return flag === "required" || flag === "1" || flag === "true";
}

function isVercelPreviewHost(baseUrl: string | undefined): boolean {
  if (!baseUrl?.trim()) return false;
  try {
    return new URL(baseUrl).hostname.toLowerCase().endsWith(".vercel.app");
  } catch {
    return false;
  }
}

/**
 * A required run against a Vercel preview cannot proceed without the bypass.
 * Deployment Protection itself stays enabled.
 */
export function assertVercelAutomationBypassPresent(
  env: Record<string, string | undefined>,
): void {
  if (!acceptanceRunIsRequired(env)) return;
  if (!isVercelPreviewHost(env.PLAYWRIGHT_BASE_URL)) return;
  if (env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim()) return;
  throw new Error(
    "Authenticated E2E refused: Vercel preview protection bypass is missing.",
  );
}
