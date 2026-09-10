/**
 * Credential gate and shared fixture steps for the authenticated acceptance
 * run.
 *
 * The suite this supports replaced a `test.skip(true)` placeholder, so the
 * distinction it draws matters: a *required* acceptance run must fail loudly
 * when its credentials are absent, while an ordinary unauthenticated CI run
 * may skip with the precise list of what was missing. Both behaviors come from
 * the same requirement table below, so a skip reason can never drift from what
 * the tests actually need, and a skip is never reported as a passed gate.
 *
 * Set `AH_AUTHENTICATED_ACCEPTANCE=required` to make missing credentials a
 * failure. Nothing here logs an email, a token, a subject, or a key.
 *
 * Credentials load from `e2e/.env.clerk.testing.local` — the same file
 * `playwright.config.ts` reads. See `clerk-testing-env.ts`.
 */
import { clerk } from "@clerk/testing/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { createFreshAuthenticatedContextForExistingUser } from "./fresh-authenticated-context";
import {
  clerkTestingEnvPathForDocs,
  loadClerkTestingEnv,
} from "./clerk-testing-env";

/** Present in the process only when the operator opted into a required run. */
const REQUIRED_FLAG = "AH_AUTHENTICATED_ACCEPTANCE";

export type AcceptanceCapability =
  /** Clerk keys: `clerkSetup()` and the ticket sign-in path both need them. */
  | "clerk"
  /** The athlete who owns the records under test. */
  | "athlete"
  /** A second identity that accepts a parent invitation. */
  | "parent"
  /** A third identity that accepts a coach invitation. */
  | "coach";

interface Requirement {
  capability: AcceptanceCapability;
  what: string;
  /** Any one of these satisfies the requirement. */
  names: readonly string[];
}

const REQUIREMENTS: readonly Requirement[] = [
  {
    capability: "clerk",
    what: "Clerk server key",
    names: ["CLERK_SECRET_KEY"],
  },
  {
    capability: "clerk",
    what: "Clerk publishable key",
    names: ["NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "CLERK_PUBLISHABLE_KEY"],
  },
  {
    capability: "athlete",
    what: "athlete test identity",
    names: ["E2E_USER_A_EMAIL", "CLERK_TEST_USER_A_EMAIL"],
  },
  {
    capability: "parent",
    what: "parent test identity",
    names: ["E2E_USER_B_EMAIL", "CLERK_TEST_USER_B_EMAIL"],
  },
  {
    capability: "coach",
    what: "coach test identity",
    names: ["E2E_USER_C_EMAIL", "CLERK_TEST_USER_C_EMAIL"],
  },
];

/**
 * Distinct synthetic names. Parent-invitation requires the two active names
 * to differ; reusing one label for every new account made that impossible.
 */
export const FIXTURE_IDENTITY = {
  athlete: {
    displayName: "Preview Athlete Reed",
    position: "QB",
    /**
     * Canonical current school for this fixture. Setup does not attach a
     * team record, so Passport must show the honest empty value — not any
     * nonempty fallback.
     */
    currentSchool: "Not recorded",
    heightIn: "70",
    heightUnit: "in",
    heightSource: "Reported by athlete",
  },
  parent: {
    displayName: "Preview Parent Cole",
  },
  coach: {
    displayName: "Preview Coach Hayes",
  },
} as const;

export function loadTestingEnv(): void {
  loadClerkTestingEnv();
}

function present(name: string): boolean {
  return Boolean(process.env[name]?.trim());
}

/** Names the run is missing, in the order a reader would fix them. */
export function missingAcceptanceCredentials(
  capabilities: readonly AcceptanceCapability[],
): string[] {
  loadTestingEnv();
  const wanted = new Set(capabilities);
  return REQUIREMENTS.filter(
    (requirement) =>
      wanted.has(requirement.capability) &&
      !requirement.names.some((name) => present(name)),
  ).map(
    (requirement) => `${requirement.what} (${requirement.names.join(" or ")})`,
  );
}

export function acceptanceRunIsRequired(): boolean {
  const flag = process.env[REQUIRED_FLAG]?.trim().toLowerCase();
  return flag === "required" || flag === "1" || flag === "true";
}

/**
 * Gate a test on the credentials it actually uses.
 *
 * Call it first in the test body. When the run is marked required this throws,
 * so the report shows a failure naming the missing variables. Otherwise the
 * test is skipped with the same list — an honest "not run", not a pass.
 */
export function gateAuthenticatedAcceptance(
  capabilities: readonly AcceptanceCapability[],
): void {
  const missing = missingAcceptanceCredentials(capabilities);
  if (missing.length === 0) return;

  const detail = missing.join("; ");
  if (acceptanceRunIsRequired()) {
    throw new Error(
      `Authenticated acceptance was required but cannot run. Missing: ${detail}. ` +
        `Provide them in ${clerkTestingEnvPathForDocs()} or the run environment.`,
    );
  }
  test.skip(
    true,
    `Not an authenticated gate: skipped because this run has no ${detail}. ` +
      `Re-run with ${REQUIRED_FLAG}=required once those exist.`,
  );
}

function emailFor(capability: "athlete" | "parent" | "coach"): string {
  loadTestingEnv();
  const requirement = REQUIREMENTS.find(
    (item) => item.capability === capability && item.what.endsWith("identity"),
  )!;
  for (const name of requirement.names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  throw new Error(`Missing ${requirement.names.join(" or ")}.`);
}

export const athleteEmail = () => emailFor("athlete");
export const parentEmail = () => emailFor("parent");
export const coachEmail = () => emailFor("coach");

export function fixtureNameForEmail(email: string): string {
  if (email === parentEmail()) return FIXTURE_IDENTITY.parent.displayName;
  if (email === coachEmail()) return FIXTURE_IDENTITY.coach.displayName;
  return FIXTURE_IDENTITY.athlete.displayName;
}

async function isClerkSignInScreen(page: Page): Promise<boolean> {
  if (/\/sign-in(?:\/|$|\?)/i.test(page.url())) return true;
  return (
    (await page.getByRole("heading", { name: /^sign in$/i }).count()) > 0
  );
}

async function clerkBrowserSessionPresent(page: Page): Promise<boolean> {
  return page
    .evaluate(() =>
      Boolean((window as { Clerk?: { session?: unknown } }).Clerk?.session),
    )
    .catch(() => false);
}

/**
 * Ticket sign-in can complete `/api/auth/check` on a public page while the
 * following `/dashboard` document still lands on Clerk's Sign in screen.
 * Retry the supported ticket helper on that screen before treating the
 * identity as ready. If Clerk already has a session, just leave Sign in.
 */
async function recoverDashboardSession(page: Page, email: string): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (await clerkBrowserSessionPresent(page)) {
      if (await isClerkSignInScreen(page)) {
        await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      }
      await page.waitForTimeout(1_500);
      if (await isClerkSignInScreen(page)) continue;
      return;
    }
    if (!(await isClerkSignInScreen(page))) return;
    await page.waitForFunction(
      () => Boolean((window as { Clerk?: unknown }).Clerk),
      null,
      { timeout: 30_000 },
    );
    try {
      await clerk.signIn({ page, emailAddress: email });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/already signed in/i.test(message)) throw error;
    }
    await expect
      .poll(async () => (await page.request.get("/api/auth/check")).status(), {
        timeout: 30_000,
      })
      .toBe(200);
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
  }
  if (await isClerkSignInScreen(page)) {
    throw new Error(
      `Expected an authenticated dashboard after ticket sign-in; still on ${page.url()}.`,
    );
  }
}

/**
 * Sign in and open a dashboard surface, resolving the athlete gateway first.
 *
 * A synthetic identity that has never completed Setup lands on
 * `/dashboard/setup`; every scenario needs a saved athlete before it can
 * assert anything, so the fixture completes Setup through the real form rather
 * than inserting a row behind the application.
 */
export async function signInWithAthleteRecord(
  browser: Browser,
  email: string,
): Promise<{ context: Awaited<ReturnType<Browser["newContext"]>>; page: Page }> {
  const { context, page } = await createFreshAuthenticatedContextForExistingUser(
    browser,
    email,
  );
  await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
  await recoverDashboardSession(page, email);
  await settleAthleteGateway(page, fixtureNameForEmail(email));
  await selectFixtureAthleteIfNeeded(page, fixtureNameForEmail(email), email);
  return { context, page };
}

/**
 * Complete canonical Setup when the gateway sends the viewer there.
 *
 * Deliberately a no-op for a viewer who already has a record: Setup redirects
 * away from itself once a profile is complete, so this only ever runs on a
 * genuinely new synthetic identity. Each capability gets its own name so two
 * linked athletes cannot collapse into one label.
 */
export async function completeSetupIfOffered(
  page: Page,
  displayName: string,
): Promise<boolean> {
  if (!/\/dashboard\/setup/.test(page.url())) return false;

  const form = page.locator('[data-testid="canonical-setup-form"]');
  const formVisible = await form
    .waitFor({ state: "visible", timeout: 15_000 })
    .then(() => true)
    .catch(() => false);
  if (!formVisible) return false;

  const consentUpdate =
    (await form.getAttribute("data-mode")) === "consent_update" ||
    (await page
      .getByRole("button", { name: /accept updated notices/i })
      .isVisible()
      .catch(() => false));

  const submit = page.getByRole("button", {
    name: consentUpdate
      ? /accept updated notices/i
      : /create athlete profile|save profile/i,
  });
  if (!(await submit.isVisible().catch(() => false))) return false;

  // Consent-update keeps the existing athlete record. Do not re-run intake.
  if (!consentUpdate) {
    const name = page
      .getByLabel(/display name|^name$/i)
      .first();
    if (await name.isVisible().catch(() => false)) {
      await name.fill(displayName);
    }
  }

  // Check the native inputs only. The legal label wraps Privacy/Terms links, so
  // clicking the label can miss the box or toggle it back off.
  const boxes = form.locator('input[type="checkbox"]');
  const boxCount = await boxes.count();
  for (let index = 0; index < boxCount; index += 1) {
    await boxes.nth(index).setChecked(true, { force: true });
  }

  await expect(submit).toBeEnabled({ timeout: 10_000 });
  await submit.click();
  await page.waitForURL(/\/dashboard(?!\/setup)/, { timeout: 60_000 });
  return true;
}

async function settleAthleteGateway(page: Page, displayName: string): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.waitForLoadState("domcontentloaded");
    const alreadyOnSetup = /\/dashboard\/setup/.test(page.url());
    const setupRedirect =
      alreadyOnSetup ||
      (await page
        .waitForURL(/\/dashboard\/setup/, { timeout: 3_000 })
        .then(() => true)
        .catch(() => false));
    if (!setupRedirect) return;
    const completed = await completeSetupIfOffered(page, displayName);
    if (!completed) {
      await page
        .locator('[data-testid="canonical-setup-form"]')
        .waitFor({ state: "visible", timeout: 5_000 })
        .catch(() => undefined);
      continue;
    }
  }
}

async function readAthleteGateway(page: Page): Promise<{
  httpStatus: number;
  status: string;
  reasonCode: string;
}> {
  const res = await page.request.get("/api/athlete-context", {
    headers: { Accept: "application/json" },
  });
  const body = (await res.json().catch(() => ({}))) as {
    status?: unknown;
    reasonCode?: unknown;
  };
  return {
    httpStatus: res.status(),
    status: typeof body.status === "string" ? body.status : "unknown",
    reasonCode: typeof body.reasonCode === "string" ? body.reasonCode : "unknown",
  };
}

/**
 * The first `/dashboard` document can stream chrome before the athlete
 * gateway is ready: Clerk's user menu is present, the loading slot is still
 * the page, and `[data-active-athlete]` is missing. Follow the gateway
 * (setup, reload, or ticket recovery) instead of treating an empty shell as
 * success.
 */
async function waitForActiveAthleteBadge(
  page: Page,
  displayName: string,
  emailForRecovery?: string,
): Promise<void> {
  const badge = page.locator("[data-active-athlete]").first();
  const appeared = async (timeout: number) =>
    badge
      .waitFor({ state: "visible", timeout })
      .then(() => true)
      .catch(() => false);

  let gateway = {
    httpStatus: 0,
    status: "unknown",
    reasonCode: "unknown",
  };

  for (let attempt = 0; attempt < 5; attempt += 1) {
    if (await appeared(8_000)) return;
    gateway = await readAthleteGateway(page);

    const authCheckOk =
      (await page.request.get("/api/auth/check")).status() === 200;

    if (
      (gateway.status === "SIGNED_OUT" || (await isClerkSignInScreen(page))) &&
      !authCheckOk
    ) {
      if (!emailForRecovery) {
        throw new Error(
          `Expected the dashboard athlete shell; landed on Sign in (${page.url()}).`,
        );
      }
      await recoverDashboardSession(page, emailForRecovery);
      continue;
    }

    if ((await isClerkSignInScreen(page)) && authCheckOk) {
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      continue;
    }

    if (
      gateway.status === "NO_ATHLETE_LINK" ||
      gateway.status === "PROFILE_INCOMPLETE" ||
      gateway.status === "CONSENT_UPDATE_REQUIRED"
    ) {
      await page.goto("/dashboard/setup", { waitUntil: "domcontentloaded" });
      await completeSetupIfOffered(page, displayName);
      await settleAthleteGateway(page, displayName);
      continue;
    }

    if (gateway.status === "SERVER_ERROR") {
      await page.reload({ waitUntil: "domcontentloaded" });
      continue;
    }

    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    if (await appeared(12_000)) return;
  }

  throw new Error(
    `Expected [data-active-athlete] for "${displayName}" on ${page.url()} (athlete-context ${gateway.httpStatus} ${gateway.status}/${gateway.reasonCode}; auth/check ${(await page.request.get("/api/auth/check")).status()}).`,
  );
}

/**
 * Put this page on the named fixture athlete when a selector is present.
 *
 * Repeat runs can leave a parent or coach on the last invited athlete. The
 * starting state for each test is explicit.
 */
export async function selectFixtureAthleteIfNeeded(
  page: Page,
  displayName: string,
  emailForRecovery?: string,
): Promise<void> {
  // Coach/trainer Home redirects away from /dashboard; wait for the shell.
  await page.waitForLoadState("domcontentloaded");
  await waitForActiveAthleteBadge(page, displayName, emailForRecovery);

  const selector = page.locator("#active-athlete-select");
  // Hydration can briefly render the single-athlete badge before the selector.
  const selectorVisible = await selector
    .waitFor({ state: "visible", timeout: 5_000 })
    .then(() => true)
    .catch(() => false);
  if (!selectorVisible) {
    // No selector means a single active athlete — assert it is the fixture.
    const current = await activeAthleteName(page).catch(() => "");
    if (current && current !== displayName) {
      throw new Error(
        `Expected fixture athlete "${displayName}" but workspace is scoped to "${current}" with no athlete selector.`,
      );
    }
    return;
  }

  const option = selector.locator("option", { hasText: displayName }).first();
  if (!(await option.count().catch(() => 0))) {
    throw new Error(
      `Athlete selector has no option for fixture "${displayName}".`,
    );
  }
  const value = await option.getAttribute("value");
  if (!value) return;
  const current = await selector.inputValue().catch(() => "");
  if (current === value) {
    await expect(page.locator("[data-active-athlete]").first()).toHaveAttribute(
      "data-active-athlete",
      displayName,
    );
    return;
  }

  // Use Playwright's trusted selectOption so React's controlled onChange runs.
  // Synthetic change events from evaluate() do not update ActiveAthleteBadge.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await selector.selectOption(value);
      break;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/Execution context was destroyed|Target closed/i.test(message) || attempt === 2) {
        throw error;
      }
      await page.waitForLoadState("domcontentloaded");
    }
  }

  await expect(page.locator("[data-active-athlete]").first()).toHaveAttribute(
    "data-active-athlete",
    displayName,
    { timeout: 45_000 },
  );
}

/** The athlete name the workspace badge is currently scoped to. */
export async function activeAthleteName(page: Page): Promise<string> {
  const badge = page.locator("[data-active-athlete]").first();
  await expect(badge).toBeVisible();
  return ((await badge.getAttribute("data-active-athlete")) ?? "").trim();
}

/** Authorized athlete id from the workspace badge, when the selector exists. */
export async function activeAthleteId(page: Page): Promise<string> {
  const badge = page.locator("[data-active-athlete-id]").first();
  if (!(await badge.count())) return "";
  return ((await badge.getAttribute("data-active-athlete-id")) ?? "").trim();
}

export async function expectNoLoadOrDenial(page: Page, label: string): Promise<void> {
  await expect(
    page.getByRole("heading", { name: /access denied/i }),
    `${label} is not a denial`,
  ).toHaveCount(0);
  await expect(
    page.getByText(/could not load|temporary problem|server error/i),
    `${label} is not a load-error screen`,
  ).toHaveCount(0);
  expect(page.url(), `${label} destination`).not.toMatch(
    /access-denied|sign-in|dashboard\/setup/,
  );
}

/**
 * Mint a support-team invitation as the athlete and return its path.
 *
 * Driven through the members panel rather than the action, so the test covers
 * the control an athlete actually uses and the link they are actually shown.
 */
export async function createSupportInvite(
  athletePage: Page,
  role: "guardian" | "coach" | "trainer",
): Promise<string> {
  await athletePage.goto("/dashboard/support-team?tab=members", {
    waitUntil: "domcontentloaded",
  });
  await expectNoLoadOrDenial(athletePage, "members tab");

  const roleSelect = athletePage.getByRole("combobox", { name: /^Role$/i });
  await expect(
    roleSelect,
    "athlete member managers see the invite Role control",
  ).toBeVisible();
  await roleSelect.selectOption(role);
  await athletePage.getByRole("button", { name: /create secure invite/i }).click();

  const link = athletePage.getByLabel("Invite link");
  await expect(link).toBeVisible();
  const value = await link.inputValue();
  const url = new URL(value);
  expect(url.pathname, "invite path").toMatch(/^\/invite\//);
  return `${url.pathname}${url.search}`;
}

/**
 * Accept an invitation as the invitee and land on the Parent/Coach Board.
 *
 * Acceptance is the step that also switches the invitee's active athlete, so
 * the returned page is already scoped to the inviting athlete. A resumable
 * continuation uses Continue, never "already used".
 */
export async function acceptSupportInvite(
  page: Page,
  invitePath: string,
): Promise<void> {
  await page.goto(invitePath, { waitUntil: "domcontentloaded" });
  const accept = page.getByRole("button", {
    name: /^(accept invitation|continue)$/i,
  });
  await expect(
    accept,
    "the invite page offers Accept or Continue — not a dead already-used screen",
  ).toBeVisible();
  await accept.click();
  // Pending disables the control while the server action runs.
  await expect(accept).toBeDisabled({ timeout: 5_000 }).catch(() => undefined);
  try {
    await page.waitForURL(/\/dashboard\/support-team/, {
      timeout: 60_000,
      waitUntil: "domcontentloaded",
    });
  } catch (error) {
    const alertText = (
      (await page.getByRole("alert").first().textContent().catch(() => null)) ??
      ""
    ).trim();
    if (alertText) {
      throw new Error(`invite acceptance failed: ${alertText}`);
    }
    // One retry if the first click never left the invite page (hydration race).
    if (/\/invite\//.test(page.url()) && (await accept.isEnabled().catch(() => false))) {
      await accept.click();
      try {
        await page.waitForURL(/\/dashboard\/support-team/, {
          timeout: 60_000,
          waitUntil: "domcontentloaded",
        });
        return;
      } catch (retryError) {
        const retryAlert = (
          (await page.getByRole("alert").first().textContent().catch(() => null)) ??
          ""
        ).trim();
        if (retryAlert) {
          throw new Error(`invite acceptance failed: ${retryAlert}`);
        }
        throw retryError;
      }
    }
    throw error;
  }
}

/**
 * Reload the invite as the same user and finish from the UI if needed.
 */
export async function resumeSupportInviteIfOffered(
  page: Page,
  invitePath: string,
): Promise<void> {
  await page.goto(invitePath, { waitUntil: "domcontentloaded" });
  const continueButton = page.getByRole("button", {
    name: /^(accept invitation|continue)$/i,
  });
  if (await continueButton.isVisible().catch(() => false)) {
    await continueButton.click();
    try {
      await page.waitForURL(/\/dashboard\/support-team/, {
        timeout: 60_000,
        waitUntil: "domcontentloaded",
      });
    } catch (error) {
      const alertText = (
        (await page.getByRole("alert").first().textContent().catch(() => null)) ??
        ""
      ).trim();
      if (alertText) {
        throw new Error(`invite resume failed: ${alertText}`);
      }
      throw error;
    }
    return;
  }
  await expect(
    page.getByRole("heading", { level: 1, name: /already used/i }),
  ).toHaveCount(0);
}

/**
 * Every destination the tool rail offers this viewer.
 *
 * The rail renders the server's authorized projection, so this is the set of
 * tools the viewer's role may actually open — which is what a "no menu click
 * ends at Access denied" claim has to be checked against.
 */
export async function offeredToolNames(page: Page): Promise<string[]> {
  // Prefer the desktop sidebar: the compact drawer keeps the same aria name
  // but only exposes links while its dialog is open.
  const sidebar = page.locator("[data-athlete-tool-sidebar='true']");
  if (await sidebar.isVisible().catch(() => false)) {
    const names = await sidebar.getByRole("link").allTextContents();
    return names.map((name) => name.trim()).filter(Boolean);
  }

  const nav = page.getByRole("navigation", { name: "Athlete tools" }).first();
  await expect(nav).toBeVisible();
  const names = await nav.getByRole("link").allTextContents();
  return names.map((name) => name.trim()).filter(Boolean);
}
