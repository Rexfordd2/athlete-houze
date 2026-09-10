/**
 * Fresh Playwright browser context authenticated as an existing Clerk test user.
 * Harness-only — never logs email, subject, tokens, or session values.
 */
import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import type { Browser, BrowserContext, Page } from "@playwright/test";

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
  const context = await browser.newContext({
    baseURL: PREVIEW_BASE,
  });
  const page = await context.newPage();

  // Token must be registered before any Clerk or application navigation.
  await setupClerkTestingToken({ context });
  await setupClerkTestingToken({ page });

  // Sign-in route always mounts Clerk; marketing /football can win the race
  // where setActive succeeds in JS but the next private document still 302s.
  await page.goto("/sign-in", {
    waitUntil: "domcontentloaded",
    timeout: 120_000,
  });
  await page.waitForFunction(
    () => Boolean((window as { Clerk?: unknown }).Clerk),
    null,
    { timeout: 60_000 },
  );

  // Supported testing API: finds user by email, creates a sign-in token, ticket strategy.
  // Does not drive the client-trust OTP UI.
  await clerk.signIn({ page, emailAddress });
  await page.waitForFunction(
    () => Boolean((window as { Clerk?: { session?: unknown } }).Clerk?.session),
    null,
    { timeout: 30_000 },
  );

  const auth = await page.request.get("/api/auth/check");
  if (auth.status() !== 200) {
    await context.close().catch(() => undefined);
    throw new Error(`fresh-context auth/check expected 200, got ${auth.status()}`);
  }
  const body = (await auth.json()) as { authenticated?: boolean };
  if (!body.authenticated) {
    await context.close().catch(() => undefined);
    throw new Error("fresh-context auth/check not authenticated");
  }

  await page.goto("/dashboard/auth-check", { waitUntil: "domcontentloaded" });
  if (/\/sign-in/i.test(page.url())) {
    await clerk.signIn({ page, emailAddress }).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      if (!/already signed in/i.test(message)) throw error;
    });
    await page.goto("/dashboard/auth-check", { waitUntil: "domcontentloaded" });
  }
  if (/\/sign-in/i.test(page.url())) {
    const cookieNames = (await context.cookies())
      .map((cookie) => cookie.name)
      .filter((name) => /clerk|session|client_uat/i.test(name));
    await context.close().catch(() => undefined);
    throw new Error(
      `fresh-context HTML auth-check redirected to Sign in (api/auth/check was 200; cookie names: ${cookieNames.join(",") || "none"}).`,
    );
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
