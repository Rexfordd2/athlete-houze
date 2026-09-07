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
 */
import { existsSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { createFreshAuthenticatedContextForExistingUser } from "./fresh-authenticated-context";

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

let loadedTestingEnv = false;

/**
 * Load the ignored credentials file if Playwright's own config has not.
 *
 * `playwright.config.ts` already does this for a full run; doing it again is
 * harmless and makes a single spec runnable on its own.
 */
function loadTestingEnv(): void {
  if (loadedTestingEnv) return;
  loadedTestingEnv = true;
  const file = path.resolve(__dirname, "..", ".env.clerk.testing.local");
  if (existsSync(file)) dotenv.config({ path: file, override: false });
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
        `Provide them in e2e/.env.clerk.testing.local or the run environment.`,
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
  await completeSetupIfOffered(page);
  return { context, page };
}

/**
 * Complete canonical Setup when the gateway sends the viewer there.
 *
 * Deliberately a no-op for a viewer who already has a record: Setup redirects
 * away from itself once a profile is complete, so this only ever runs on a
 * genuinely new synthetic identity.
 */
export async function completeSetupIfOffered(page: Page): Promise<boolean> {
  if (!/\/dashboard\/setup/.test(page.url())) return false;

  const submit = page.getByRole("button", {
    name: /create athlete profile|save profile/i,
  });
  if (!(await submit.isVisible().catch(() => false))) return false;

  // The synthetic record is labeled as such, so no screenshot or share view
  // can be mistaken for a real athlete.
  const name = page.getByLabel(/name/i).first();
  if (await name.isVisible().catch(() => false)) {
    await name.fill("Acceptance Test Athlete");
  }

  for (const consent of await page
    .getByRole("checkbox")
    .all()
    .catch(() => [])) {
    if (!(await consent.isChecked().catch(() => true))) {
      await consent.check().catch(() => undefined);
    }
  }

  await submit.click();
  await page.waitForURL(/\/dashboard(?!\/setup)/, { timeout: 60_000 });
  return true;
}

/** The athlete name the workspace is currently scoped to. */
export async function activeAthleteName(page: Page): Promise<string> {
  const heading = page.getByRole("heading", { level: 1 }).first();
  await expect(heading).toBeVisible();
  return (await heading.textContent())?.trim() ?? "";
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

  await athletePage.getByLabel("Role", { exact: true }).selectOption(role);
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
 * the returned page is already scoped to the inviting athlete.
 */
export async function acceptSupportInvite(
  page: Page,
  invitePath: string,
): Promise<void> {
  await page.goto(invitePath, { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { level: 1, name: /join .* team/i }),
  ).toBeVisible();
  await page.getByRole("button", { name: /accept invitation/i }).click();
  await page.waitForURL(/\/dashboard\/support-team/, { timeout: 60_000 });
}

/**
 * Every destination the tool rail offers this viewer.
 *
 * The rail renders the server's authorized projection, so this is the set of
 * tools the viewer's role may actually open — which is what a "no menu click
 * ends at Access denied" claim has to be checked against.
 */
export async function offeredToolNames(page: Page): Promise<string[]> {
  const nav = page.getByRole("navigation", { name: "Athlete tools" }).first();
  const names = await nav.getByRole("link").allTextContents();
  return names.map((name) => name.trim()).filter(Boolean);
}
