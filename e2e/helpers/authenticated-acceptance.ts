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
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { enforceAuthenticatedE2ePreviewSafety } from "../../src/lib/deployment/authenticated-e2e-safety";
import { CUSTOMER_SPORTS } from "../../src/lib/athlete-houze/customer-sports";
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
  /**
   * Separate incomplete synthetic used only for the live below-threshold
   * denial. Must not reuse or lower Preview Athlete Reed's eligible Passport.
   * Reviewer is Reed as guardian: coaches cannot open Passport.
   */
  incompleteAthlete: {
    displayName: "Preview Parent Cole",
  },
} as const;

export function loadTestingEnv(): void {
  loadClerkTestingEnv();
  // Refuse production before a spec can sign in or write. Unsafe targets throw
  // even when the run is not marked required; a skip must not become a write.
  enforceAuthenticatedE2ePreviewSafety(process.env);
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
  await settleAthleteGateway(page, fixtureNameForEmail(email));
  await selectFixtureAthleteIfNeeded(page, fixtureNameForEmail(email));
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
export type SetupFixture = {
  code: string;
  position?: string;
  relationship?: "athlete_self" | "parent_or_guardian";
  classification?: "adult" | "high_school";
  additionalSports?: readonly string[];
};

/** Setup answers for an identity whose spec did not pass its own. */
const DEFAULT_SETUP: SetupFixture = { code: "football", position: "QB" };

export async function completeSetupIfOffered(
  page: Page,
  displayName: string,
  sport: SetupFixture = DEFAULT_SETUP,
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
      : /create athlete profile|save profile|add athlete/i,
  });
  if (!(await submit.isVisible().catch(() => false))) return false;

  // Consent-update keeps the existing athlete record. Do not re-run intake.
  if (!consentUpdate) {
    await fillSetupIntake(page, displayName, sport);
  }

  // Check the native inputs only. The legal label wraps Privacy/Terms links, so
  // clicking the label can miss the box or toggle it back off. Additional-sport
  // boxes are intake answers and are set by fillSetupIntake, never here.
  const legal = form.getByRole("checkbox", {
    name: "I acknowledge the Privacy and Terms notices",
  });
  if (await legal.isVisible().catch(() => false)) {
    await legal.setChecked(true);
  }
  const guardianAck = form.getByRole("checkbox", {
    name: /parent or guardian will supervise/i,
  });
  if (await guardianAck.isVisible().catch(() => false)) {
    await guardianAck.setChecked(true);
  }

  await expect(submit).toBeEnabled({ timeout: 10_000 });
  await submit.click();
  await page.waitForURL(/\/dashboard(?!\/setup)/, { timeout: 60_000 });
  return true;
}

/**
 * Answer the canonical Setup intake with exactly the given fixture. Locked
 * relationship radios (edit and add-athlete modes) are left as rendered.
 */
export async function fillSetupIntake(
  page: Page,
  displayName: string,
  sport: SetupFixture,
): Promise<void> {
  const form = page.locator('[data-testid="canonical-setup-form"]');
  await waitForReactHydration(form);
  const relationship = form.getByRole("radio", {
    name:
      (sport.relationship ?? "athlete_self") === "parent_or_guardian"
        ? "I am the parent or guardian"
        : "I am the athlete",
    exact: true,
  });
  if (await relationship.isEnabled().catch(() => false)) {
    await relationship.check();
  }
  await form.getByLabel(/^Athlete name/).fill(displayName);
  await form
    .getByLabel(/^Classification/)
    .selectOption(sport.classification ?? "adult");
  await form.getByLabel(/^Primary sport/).selectOption(sport.code);
  if (sport.position) {
    const roleSelect = form
      .locator("select")
      .filter({ has: page.locator(`option[value="${sport.position}"]`) });
    await expect(
      roleSelect,
      `${sport.code} offers the ${sport.position} role`,
    ).toHaveCount(1);
    await roleSelect.selectOption(sport.position);
  }
  // The page scrolls smoothly, so a checkbox can still be moving here. Never
  // force these clicks: Playwright must wait for the box to settle and confirm
  // the box itself receives the click.
  for (const extra of sport.additionalSports ?? []) {
    const label = CUSTOMER_SPORT_LABELS[extra] ?? extra;
    const box = form.getByRole("checkbox", { name: label, exact: true });
    await box.setChecked(true);
    await expect(box, `${label} stays selected`).toBeChecked();
  }
}

/**
 * Input typed into server-rendered HTML before React attaches is reset on
 * hydration, so fixture answers wait until React owns the element.
 */
export async function waitForReactHydration(element: Locator): Promise<void> {
  await expect
    .poll(
      () =>
        element.evaluate((node) =>
          Object.keys(node).some((key) => key.startsWith("__reactFiber$")),
        ),
      { message: "React has hydrated the form", timeout: 30_000 },
    )
    .toBe(true);
}

const CUSTOMER_SPORT_LABELS: Record<string, string> = Object.fromEntries(
  CUSTOMER_SPORTS.map((sport) => [sport.code, sport.label]),
);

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

export async function readAthleteGateway(page: Page): Promise<{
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
 * Put this page on the named fixture athlete when a selector is present.
 *
 * Repeat runs can leave a parent or coach on the last invited athlete. The
 * starting state for each test is explicit.
 */
export async function selectFixtureAthleteIfNeeded(
  page: Page,
  displayName: string,
): Promise<void> {
  // Coach/trainer Home redirects away from /dashboard; wait for the shell.
  await page.waitForLoadState("domcontentloaded");
  await expect
    .poll(async () => page.locator("[data-active-athlete]").count(), {
      timeout: 30_000,
    })
    .toBeGreaterThan(0);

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

  // selectOption before hydration changes the DOM and never reaches onChange.
  await waitForReactHydration(selector);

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
  await expect(page.locator("[data-invite-hydrated='true']")).toBeVisible();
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
