/**
 * Fresh Playwright browser context authenticated as an existing Clerk test user.
 * Harness-only — never logs email, subject, tokens, or session values.
 */
import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { enforceAuthenticatedE2ePreviewSafety } from "../../src/lib/deployment/authenticated-e2e-safety";
import { assertVercelAutomationBypassPresent } from "../../src/lib/deployment/vercel-protection-bypass";
import { closeApiConnectionAfterEachResponse } from "./api-connection";
import { installVercelProtectionBypass } from "./vercel-protection-bypass";

const PREVIEW_BASE =
  process.env.PLAYWRIGHT_BASE_URL?.trim() ||
  "https://athlete-houze-football-beta-preview.athlete-houze.workers.dev";

export type FreshAuthenticatedContext = {
  context: BrowserContext;
  page: Page;
};

/**
 * Create a genuinely empty browser context, apply Clerk Testing Token support
 * before any navigation, then authenticate the existing synthetic User A with
 * the supported `@clerk/testing` ticket helper (no client-trust OTP UI).
 *
 * Required order:
 * 1. newContext
 * 2. newPage
 * 3. setupClerkTestingToken (before any route)
 * 4. public page that loads Clerk
 * 5. clerk.signIn({ emailAddress }) ticket path
 * 6. confirm /api/auth/check
 */
export async function createFreshAuthenticatedContextForExistingUser(
  browser: Browser,
  emailAddress: string,
): Promise<FreshAuthenticatedContext> {
  enforceAuthenticatedE2ePreviewSafety(process.env);
  assertVercelAutomationBypassPresent(process.env);
  const context = await browser.newContext({
    baseURL: PREVIEW_BASE,
  });
  const page = await context.newPage();

  // Token must be registered before any Clerk or application navigation.
  // The preview bypass is a host-scoped cookie, not a header on Clerk requests.
  await setupClerkTestingToken({ context });
  await setupClerkTestingToken({ page });
  await installVercelProtectionBypass(context);
  closeApiConnectionAfterEachResponse(context.request);

  // Public surface that boots Clerk without private board data.
  await page.goto("/football", {
    waitUntil: "domcontentloaded",
    timeout: 120_000,
  });

  // Supported testing API: finds user by email, creates a sign-in token, ticket strategy.
  // Does not drive the client-trust OTP UI.
  await clerk.signIn({ page, emailAddress });

  // The browser fetch uses the same path that rendered the page. The Node
  // API client has stalled for 30s with no response on this check while the
  // page itself loaded, so sign-in does not depend on that client.
  const auth = await page.evaluate(async (url) => {
    const response = await fetch(url, { headers: { accept: "application/json" } });
    const body = (await response.json().catch(() => null)) as { authenticated?: boolean } | null;
    return { status: response.status, authenticated: body?.authenticated === true };
  }, `${PREVIEW_BASE}/api/auth/check`);
  if (auth.status !== 200) {
    await context.close().catch(() => undefined);
    throw new Error(`fresh-context auth/check expected 200, got ${auth.status}`);
  }
  if (!auth.authenticated) {
    await context.close().catch(() => undefined);
    throw new Error("fresh-context auth/check not authenticated");
  }

  // Fail fast if Clerk fell back to a client-trust challenge despite testing helpers.
  const clientTrust = await page
    .getByText(/signing in from a new device|client-trust|Check your email/i)
    .isVisible()
    .catch(() => false);
  if (clientTrust && /client-trust/i.test(page.url())) {
    await context.close().catch(() => undefined);
    throw new Error(
      "fresh-context reauth triggered client-trust OTP UI; expected clerk.signIn ticket path",
    );
  }

  return { context, page };
}

/**
 * Assert the current page is not stuck on a client-trust / manual OTP challenge.
 */
export async function assertNoClientTrustOtpUi(page: Page): Promise<void> {
  const onTrust = /client-trust/i.test(page.url());
  const trustCopy = await page
    .getByText(/You're signing in from a new device/i)
    .isVisible()
    .catch(() => false);
  if (onTrust || trustCopy) {
    throw new Error("client-trust OTP UI is visible");
  }
}
