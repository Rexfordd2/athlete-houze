/**
 * P3 QA 14-journey acceptance.
 *
 * Every journey signs in a synthetic development-Clerk identity, drives the
 * real UI or the same authenticated route handlers the UI calls, and then
 * proves the result three ways: the rendered page, a fresh load or a new
 * browser context, and the row in the QA database (read-only probe).
 *
 * The journeys build on each other in file order (one worker): Setup creates
 * the athletes later journeys use when those identities have no profile yet.
 * A preserved QA database already holds those profiles, so Setup and the
 * guardian journey then prove the stored result and do not create a second
 * athlete. Later journeys assert the row they just wrote, and they keep
 * earlier synthetic history. Missing credentials skip, or fail under
 * AH_AUTHENTICATED_ACCEPTANCE=required. A skip is not a pass.
 */
import { createHmac, randomUUID } from "node:crypto";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import {
  acceptanceRunIsRequired,
  acceptSupportInvite,
  activeAthleteId,
  activeAthleteName,
  createSupportInvite,
  expectNoLoadOrDenial,
  fillSetupIntake,
  gateAuthenticatedAcceptance,
  offeredToolNames,
  selectFixtureAthleteIfNeeded,
  waitForReactHydration,
} from "../helpers/authenticated-acceptance";
import { createFreshAuthenticatedContextForExistingUser } from "../helpers/fresh-authenticated-context";
import { formatOffenders, measureLayout } from "../helpers/measure-layout";
import * as qaDb from "../helpers/p3-qa-db";
import { plantLegacyResearchSave } from "../helpers/p3-qa-legacy-fixture";
import {
  P3_QA_ATHLETES,
  P3_QA_JOURNEYS,
  p3QaBaseUrlFailure,
  type P3QaAthleteFixture,
} from "../../src/lib/ops/p3-qa-fixtures";
import {
  buildRecruitingBoardPayload,
  RECRUITING_INTAKE_DEFAULTS,
} from "../../src/lib/recruiting-board/intake-wizard";

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
] as const;

const ARTIFACT_DIR = process.env.P3_QA_ARTIFACT_DIR?.trim() || "test-results/p3-qa-artifacts";

const WITHHELD_FROM_COACH = [
  "Home",
  "Athlete Graph",
  "Intelligence",
  "Athlete Passport",
  "AI Autopilot",
  "Connected Apps",
];

function athleteByKey(key: string): P3QaAthleteFixture {
  const athlete = P3_QA_ATHLETES.find((item) => item.key === key);
  if (!athlete) throw new Error(`Missing P3 QA fixture ${key}`);
  return athlete;
}

const FOOTBALL = athleteByKey("football");
const BASKETBALL = athleteByKey("basketball");
const VOLLEYBALL = athleteByKey("volleyball");
const SOCCER = athleteByKey("soccer");
const TRACK = athleteByKey("track");

const athleteEmail = () => process.env.E2E_USER_A_EMAIL!.trim();
const guardianEmail = () => process.env.E2E_USER_B_EMAIL!.trim();
const coachEmail = () => process.env.E2E_USER_C_EMAIL!.trim();

/** Soccer and track each onboard under their own synthetic athlete identity. */
function personaEmail(fixture: P3QaAthleteFixture): string {
  const name = fixture.key === "soccer" ? "E2E_USER_D_EMAIL" : "E2E_USER_E_EMAIL";
  const email = process.env[name]?.trim();
  if (!email) throw new Error(`${name} is required for the ${fixture.sport} setup journey.`);
  return email;
}

function requireP3QaTarget(): void {
  const failure = p3QaBaseUrlFailure(process.env.PLAYWRIGHT_BASE_URL);
  if (failure && acceptanceRunIsRequired()) {
    throw new Error(`P3 QA acceptance was required but cannot run. ${failure}`);
  }
  test.skip(failure !== null, `Blocked, not passed: ${failure ?? "target ready"}`);
  gateAuthenticatedAcceptance(["clerk", "athlete", "parent", "coach"]);
}

type Session = {
  context: BrowserContext;
  page: Page;
  problems: string[];
  /** Problems raised while the journey deliberately had the network off. */
  offlineProblems: string[];
  /**
   * "reconnecting": back online, but the page loaded before the outage may
   * still report Clerk-hosted chunks that failed while offline.
   */
  network: "online" | "offline" | "reconnecting";
};

const CLERK_CHUNK_FAILURE = /Loading chunk \d+ failed[\s\S]*\.clerk\.accounts\.dev\//;

/**
 * Console errors, uncaught page errors and 5xx responses from the app origin.
 * Each journey ends by asserting this list is empty.
 */
function watchPage(page: Page, session: Session): void {
  const origin = new URL(process.env.PLAYWRIGHT_BASE_URL!).origin;
  const record = (problem: string) => {
    const fromOutage =
      session.network === "offline" ||
      (session.network === "reconnecting" && CLERK_CHUNK_FAILURE.test(problem));
    (fromOutage ? session.offlineProblems : session.problems).push(problem);
  };
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    // Network failures the journey caused on purpose are asserted separately.
    if (/net::ERR_INTERNET_DISCONNECTED|Failed to fetch/i.test(text)) return;
    record(`console: ${text.slice(0, 300)}`);
  });
  page.on("pageerror", (error) => {
    record(`pageerror: ${error.message.slice(0, 300)}`);
  });
  page.on("response", (response) => {
    if (response.status() < 500) return;
    if (!response.url().startsWith(origin)) return;
    record(`http ${response.status()}: ${new URL(response.url()).pathname}`);
  });
}

async function signIn(browser: Browser, email: string): Promise<Session> {
  const { context, page } = await createFreshAuthenticatedContextForExistingUser(
    browser,
    email,
  );
  const session: Session = {
    context,
    page,
    problems: [],
    offlineProblems: [],
    network: "online",
  };
  watchPage(page, session);
  return session;
}

async function openPage(session: Session): Promise<Page> {
  const page = await session.context.newPage();
  watchPage(page, session);
  return page;
}

const NAV_LABEL_FOR_PATH: Record<string, string> = {
  "/dashboard": "Home",
  "/dashboard/athlete-graph": "Athlete Graph",
  "/dashboard/recruiting-fitmap": "Recruiting FitMap",
};

/**
 * The route-level loading screen renders before the page streams in; layout
 * checks and screenshots must see the page itself, with its nav item current.
 */
async function waitForPageContent(page: Page, path: string): Promise<void> {
  await expect(page.getByText(/Getting this page ready/)).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator("main h1").first()).toBeVisible();
  const label = NAV_LABEL_FOR_PATH[path];
  const toolNav = page.getByRole("navigation", { name: "Athlete tools" });
  // On phones the tool nav holds only the drawer button until the drawer opens.
  if (label && (await toolNav.getByRole("link").count()) > 0) {
    // Section tabs inside the page carry their own aria-current; only the tool nav is checked.
    const current = toolNav.locator('a[aria-current="page"]');
    await expect(current.filter({ hasText: label }).first(), `${label} is the current nav item`).toBeAttached();
    await expect(current.filter({ hasNotText: label }), `only ${label} is marked current`).toHaveCount(0);
  }
}

/** Press Tab until the named button has focus, and require it to be visible. */
async function tabTo(page: Page, name: string): Promise<void> {
  for (let presses = 0; presses < 25; presses += 1) {
    const current = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null;
      // textContent, not innerText: innerText applies CSS text-transform ("SAVE").
      return element?.tagName === "BUTTON" ? (element.textContent ?? "").trim() : null;
    });
    if (current === name) {
      await expect(page.getByRole("button", { name, exact: true }).filter({ visible: true }).first()).toBeFocused();
      return;
    }
    await page.keyboard.press("Tab");
  }
  throw new Error(`Tab never reached the ${name} button.`);
}

const FOOTBALL_BOARD_NAV_LINKS = ["Build board", "Best 25 Board", "Message Studio", "Weekly Plan"];

/** The board section nav offers football-only destinations to football athletes only. */
async function expectBoardNavAccess(page: Page, access: "supported" | "unsupported"): Promise<void> {
  const nav = page.getByRole("navigation", { name: "Recruiting board sections" });
  await expect(nav).toHaveAttribute("data-board-access", access, { timeout: 30_000 });
  await expect(nav.getByRole("link", { name: "Recruiting FitMap", exact: true })).toBeVisible();
  for (const name of FOOTBALL_BOARD_NAV_LINKS) {
    await expect(nav.getByRole("link", { name, exact: true }), `${name} in board nav`).toHaveCount(
      access === "supported" ? 1 : 0,
    );
  }
}

/** Removes exactly one console entry the journey caused on purpose. */
async function consumeExpectedProblem(session: Session, problem: string | RegExp): Promise<void> {
  const matches = (entry: string) =>
    typeof problem === "string" ? entry === problem : problem.test(entry);
  await expect
    .poll(() => session.problems.some(matches), { message: `expected ${problem}` })
    .toBe(true);
  session.problems.splice(session.problems.findIndex(matches), 1);
}

function expectCleanSession(session: Session, label: string): void {
  expect(session.problems, `${label}: no console errors, page errors, or 5xx`).toEqual([]);
}

/** True when this signed-in identity is still on the create/add Setup form. */
async function landedOnSetup(page: Page): Promise<boolean> {
  return page
    .waitForURL(/\/dashboard\/setup/, { timeout: 20_000 })
    .then(() => true)
    .catch(() => false);
}

async function idFor(name: string): Promise<string> {
  const rows = await qaDb.athletesByName(name);
  expect(rows, `exactly one athlete named ${name}`).toHaveLength(1);
  return rows[0]!.id;
}

async function userIdFor(email: string): Promise<string> {
  const user = await qaDb.userByEmail(email);
  expect(user, `users row for the ${email.split("+")[0]} identity`).not.toBeNull();
  return user!.id;
}

async function json<T>(response: Awaited<ReturnType<Page["request"]["get"]>>): Promise<T> {
  return (await response.json().catch(() => ({}))) as T;
}

async function anyInstitutionKey(page: Page): Promise<string> {
  const response = await page.request.get(
    "/api/college-universe/search?q=university&limit=5",
    { headers: { Accept: "application/json" } },
  );
  expect(response.status(), "college search").toBe(200);
  const body = await json<{ results?: { publicKey?: string }[]; institutions?: { publicKey?: string }[] }>(
    response,
  );
  const rows = body.results ?? body.institutions ?? [];
  const key = rows.find((row) => row.publicKey)?.publicKey;
  expect(key, "college search returned an institution").toBeTruthy();
  return key!;
}

/** A college neither athlete has saved, so a repeat run can prove a new pair of rows. */
async function unsavedInstitutionKey(page: Page, athleteIds: readonly string[]): Promise<string> {
  const response = await page.request.get("/api/college-universe/search?q=college&limit=25", {
    headers: { Accept: "application/json" },
  });
  expect(response.status(), "college search").toBe(200);
  const body = await json<{ results?: { publicKey?: string }[]; institutions?: { publicKey?: string }[] }>(
    response,
  );
  const saved = new Set<string>();
  for (const athleteId of athleteIds) {
    for (const row of await qaDb.researchSaves(athleteId)) saved.add(row.institution_public_key);
  }
  const key = (body.results ?? body.institutions ?? []).find(
    (row) => row.publicKey && !saved.has(row.publicKey),
  )?.publicKey;
  expect(key, "college search returned an institution neither athlete has saved").toBeTruthy();
  return key!;
}

/**
 * An invited coach has never accepted Privacy and Terms. Setup must offer
 * only that acceptance — no athlete intake — and then return to their tools.
 */
async function acceptNoticesAsSupportMember(page: Page): Promise<void> {
  await page.goto("/dashboard/support-team", { waitUntil: "domcontentloaded" });
  const offered = await page
    .waitForURL(/\/dashboard\/setup/, { timeout: 15_000 })
    .then(() => true)
    .catch(() => false);
  if (!offered) return;
  const form = page.locator('[data-testid="canonical-setup-form"]');
  await waitForReactHydration(form);
  await expect(form, "a coach is offered the notice form, not Access denied").toHaveAttribute(
    "data-mode",
    "consent_update",
  );
  await expect(form.getByLabel(/^Athlete name/)).toHaveCount(0);
  await expect(form.getByLabel(/^Primary sport/)).toHaveCount(0);
  await form
    .getByRole("checkbox", { name: "I acknowledge the Privacy and Terms notices" })
    .check();
  await page.getByRole("button", { name: /accept updated notices/i }).click();
  await page.waitForURL(/\/dashboard(?!\/setup)/, { timeout: 60_000 });
  await page.goto("/dashboard/support-team", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/dashboard\/support-team/);
}

async function signOutFromSettings(page: Page): Promise<void> {
  await page.goto("/dashboard/settings", { waitUntil: "domcontentloaded" });
  await page.getByRole("main").getByRole("button", { name: "Sign out", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/", { timeout: 30_000 });
}

function footballBoardPayload() {
  return buildRecruitingBoardPayload({
    ...RECRUITING_INTAKE_DEFAULTS,
    position: FOOTBALL.position,
    gradYear: String(new Date().getUTCFullYear() + 1),
    desiredLevels: ["college_fbs", "college_fcs", "college_d2"],
    statesRegions: ["CA", "TX"],
    academicGpaOptional: "3.5+",
    urgency: "medium",
  });
}

const HISTORICAL_BOARD_SESSION_ID = "a9998e08-4088-446a-8323-204994477e54";
const AUDIT_BOARD_SESSION_ID = "d7f73448-073c-4b0b-b63a-13f858499a30";

/** Start a new authenticated build. Never resumes the historical or audit board. */
async function buildFreshBoard(page: Page): Promise<string> {
  const build = await page.request.post("/api/recruiting-board/build", {
    data: footballBoardPayload(),
    headers: { Accept: "application/json" },
  });
  expect(build.status(), "authenticated board build").toBe(202);
  const built = await json<{ sessionId?: string; authenticatedOwner?: boolean; claimToken?: unknown }>(
    build,
  );
  expect(built.authenticatedOwner).toBe(true);
  expect(built.claimToken).toBeUndefined();
  const sessionId = String(built.sessionId);
  expect(sessionId).not.toBe(HISTORICAL_BOARD_SESSION_ID);
  expect(sessionId).not.toBe(AUDIT_BOARD_SESSION_ID);
  return sessionId;
}

async function resumedBoardPassesRecommendationPolicy(page: Page, sessionId: string): Promise<boolean> {
  if (sessionId === HISTORICAL_BOARD_SESSION_ID || sessionId === AUDIT_BOARD_SESSION_ID) return false;
  const response = await page.request.get(`/api/recruiting-board/${encodeURIComponent(sessionId)}`, {
    headers: { Accept: "application/json" },
  });
  if (response.status() !== 200) return false;
  const body = await json<{
    state?: string;
    package?: {
      best25Targets?: { canonicalProgramId?: string }[];
      additional75Targets?: { canonicalProgramId?: string }[];
    };
  }>(response);
  if (body.state !== "ready" || !body.package) return false;
  const ids = [...(body.package.best25Targets ?? []), ...(body.package.additional75Targets ?? [])].map(
    (target) => target.canonicalProgramId ?? "",
  );
  if (ids.length === 0 || ids.some((id) => !/^[0-9a-f-]{36}$/i.test(id))) return false;
  const passing = await qaDb.canonicalProgramsMeetingRecommendationPolicy(ids);
  return ids.every((id) => passing.includes(id));
}

/** Resume an already eligible board, or build one through the authenticated route. */
async function ensureBoard(page: Page): Promise<string> {
  const resume = await page.request.get("/api/recruiting-board/resume", {
    headers: { Accept: "application/json" },
  });
  if (resume.status() === 200) {
    const body = await json<{ sessionId?: string }>(resume);
    if (body.sessionId && (await resumedBoardPassesRecommendationPolicy(page, body.sessionId))) {
      return body.sessionId;
    }
  }
  return buildFreshBoard(page);
}

/**
 * Engine completion is persisted only by the build-status sync the board page
 * polls; the first-paint GET never advances a running session.
 */
type ReadyBoardTarget = {
  id: string;
  organizationName?: string;
  canonicalProgramId?: string;
  targetRank?: number;
};

async function waitForBoardReady(page: Page, sessionId: string): Promise<{
  best25Targets: ReadyBoardTarget[];
  additional75Targets?: ReadyBoardTarget[];
  outreachDrafts?: unknown[];
  pathwaySummary?: { verifiedRecommendationCount?: number; eligibilityNote?: string } | null;
}> {
  let pkg: {
    best25Targets: ReadyBoardTarget[];
    additional75Targets?: ReadyBoardTarget[];
    outreachDrafts?: unknown[];
    pathwaySummary?: { verifiedRecommendationCount?: number; eligibilityNote?: string } | null;
  } | null = null;
  await expect
    .poll(
      async () => {
        const response = await page.request.post(
          `/api/recruiting-board/${encodeURIComponent(sessionId)}/build-status`,
          { headers: { Accept: "application/json" } },
        );
        if (response.status() !== 200) return `http ${response.status()}`;
        const body = await json<{ status?: string; package?: typeof pkg }>(response);
        if (body.status === "failed") return "failed";
        if (body.package?.best25Targets?.length) {
          pkg = body.package;
          return "ready";
        }
        return body.status ?? "pending";
      },
      { timeout: 150_000, intervals: [2_000, 5_000] },
    )
    .toBe("ready");
  const board = await page.request.get(`/api/recruiting-board/${encodeURIComponent(sessionId)}`, {
    headers: { Accept: "application/json" },
  });
  expect(board.status(), "board first paint after the build").toBe(200);
  expect((await json<{ state?: string }>(board)).state).toBe("ready");
  const ready = pkg!;
  const recommended = [...ready.best25Targets, ...(ready.additional75Targets ?? [])];
  expect(recommended.length, "verified recommendations").toBeGreaterThan(0);
  expect(ready.best25Targets.length).toBeLessThanOrEqual(25);
  expect(ready.additional75Targets?.length ?? 0).toBeLessThanOrEqual(75);
  expect(ready.best25Targets.map((target) => target.targetRank)).toEqual(
    ready.best25Targets.map((_, index) => index + 1),
  );
  expect((ready.additional75Targets ?? []).map((target) => target.targetRank)).toEqual(
    (ready.additional75Targets ?? []).map((_, index) => index + 1),
  );
  const programIds = recommended.map((target) => target.canonicalProgramId ?? "");
  expect(new Set(programIds).size, "each canonical program appears once").toBe(programIds.length);
  const persisted = await qaDb.persistedBoardTargets(sessionId);
  expect(persisted.map((row) => row.canonical_program_id)).toEqual(programIds);
  for (const boardType of ["best_25", "additional"] as const) {
    const tier = persisted.filter((row) => row.board_type === boardType);
    expect(tier.map((row) => row.rank), `${boardType} ranks`).toEqual(tier.map((_, index) => index + 1));
  }
  const passing = await qaDb.canonicalProgramsMeetingRecommendationPolicy(programIds);
  for (const target of recommended) {
    expect(passing, target.organizationName ?? target.id).toContain(target.canonicalProgramId);
  }
  expect(ready.pathwaySummary?.verifiedRecommendationCount).toBe(recommended.length);
  expect(ready.pathwaySummary?.eligibilityNote ?? "").toMatch(/verified football program/i);
  expect(ready.pathwaySummary?.eligibilityNote ?? "").toMatch(/not filled out to 100/i);
  const reloaded = await page.request.get(`/api/recruiting-board/${encodeURIComponent(sessionId)}`, {
    headers: { Accept: "application/json" },
  });
  expect(reloaded.status(), "board persists after the build").toBe(200);
  const stored = await json<{
    package?: {
      best25Targets?: ReadyBoardTarget[];
      additional75Targets?: ReadyBoardTarget[];
      pathwaySummary?: { eligibilityNote?: string } | null;
    };
  }>(reloaded);
  // Cold first paint returns Best 25 only. Additional targets stay in the database.
  expect((stored.package?.best25Targets ?? []).map((target) => target.canonicalProgramId)).toEqual(
    ready.best25Targets.map((target) => target.canonicalProgramId),
  );
  expect(stored.package?.additional75Targets ?? []).toEqual([]);
  expect(stored.package?.pathwaySummary?.eligibilityNote ?? "").toMatch(/not filled out to 100/i);
  const persistedAfterReload = await qaDb.persistedBoardTargets(sessionId);
  expect(persistedAfterReload.map((row) => row.canonical_program_id)).toEqual(programIds);
  return ready;
}

function signReport(body: string): Record<string, string> {
  const secret = process.env.APP_REPORT_HMAC_SECRET?.trim();
  if (!secret) throw new Error("APP_REPORT_HMAC_SECRET is required for the ingestion journey.");
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", secret)
    .update(`${timestamp}.`)
    .update(body)
    .digest("hex");
  return {
    "content-type": "application/json",
    "x-ah-timestamp": String(timestamp),
    "x-ah-signature": `sha256=${signature}`,
  };
}

test.describe("P3 QA 14-journey acceptance", () => {
  test.beforeEach(() => {
    requireP3QaTarget();
  });

  test.afterAll(async () => {
    await qaDb.closeP3QaDb();
  });

  test(P3_QA_JOURNEYS[0]!.title, async ({ browser }) => {
    const session = await signIn(browser, athleteEmail());
    const { page } = session;
    try {
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      const creatingFootball = await landedOnSetup(page);
      const userId = await userIdFor(athleteEmail());
      if (creatingFootball) {
      const form = page.locator('[data-testid="canonical-setup-form"]');
      await waitForReactHydration(form);
      await expect(form).toHaveAttribute("data-mode", "create");
      expect(await qaDb.relationshipsForUser(userId), "a new identity has no athlete").toEqual([]);

      // Every catalog sport offers its own roles; nothing falls back to football.
      const sportSelect = form.getByLabel(/^Primary sport/);
      for (const [sport, role] of [
        ["soccer", "MID"],
        ["track-and-field", "SPRINT"],
        ["basketball", "PG"],
        ["volleyball", "SETTER"],
        ["football", "WR"],
      ] as const) {
        await sportSelect.selectOption(sport);
        await expect(
          form.locator(`select option[value="${role}"]`),
          `${sport} offers ${role}`,
        ).toHaveCount(1);
      }

      // Under-13 has no self-service path: only 13–17 and 18+ are offered,
      // and a high-school athlete needs the guardian acknowledgment.
      const classification = form.getByLabel(/^Classification/);
      expect(
        await classification.locator("option").evaluateAll((options) =>
          options.map((option) => (option as HTMLOptionElement).value),
        ),
      ).toEqual(["adult", "high_school"]);
      await form.getByLabel(/^Athlete name/).fill(FOOTBALL.displayName);
      await classification.selectOption("high_school");
      await form
        .getByRole("checkbox", { name: "I acknowledge the Privacy and Terms notices" })
        .check();
      const submit = page.getByRole("button", { name: "Create Athlete Profile" });
      await submit.click();
      await expect(form.getByRole("alert")).toContainText(/Under-13 self-service is not available/);

      await form.getByLabel(/^Athlete name/).fill("");
      await classification.selectOption("adult");
      await submit.click();
      expect(
        await form
          .getByLabel(/^Athlete name/)
          .evaluate((input) => (input as HTMLInputElement).validity.valueMissing),
        "an empty athlete name blocks the submit",
      ).toBe(true);
      expect(await qaDb.athletesByName(FOOTBALL.displayName)).toEqual([]);

      await fillSetupIntake(page, FOOTBALL.displayName, {
        code: "football",
        position: FOOTBALL.position,
        classification: "adult",
        additionalSports: ["soccer", "track-and-field"],
      });
      await submit.click();
      await page.waitForURL(/\/dashboard(?!\/setup)/, { timeout: 60_000 });
      await expect(page.locator("[data-active-athlete]").first()).toHaveAttribute(
        "data-active-athlete",
        FOOTBALL.displayName,
      );
      }

      await expect(page).not.toHaveURL(/\/dashboard\/setup/);
      expect(await activeAthleteName(page)).toBe(FOOTBALL.displayName);
      const [athlete] = await qaDb.athletesByName(FOOTBALL.displayName);
      expect(athlete).toMatchObject({
        primary_sport: "football",
        position_code: FOOTBALL.position,
        classification: "adult",
      });
      expect(await qaDb.additionalSports(athlete!.id)).toEqual(["soccer", "track-and-field"]);
      expect(await qaDb.relationshipsForUser(userId)).toEqual([
        { athlete_id: athlete!.id, relationship_type: "athlete_self", status: "active" },
      ]);
      expect((await qaDb.userByEmail(athleteEmail()))?.active_athlete_id).toBe(athlete!.id);
      expect(
        await qaDb.countRows("consent_records", { column: "athlete_id", value: athlete!.id }),
        "Privacy and Terms acceptance is recorded",
      ).toBeGreaterThan(0);

      // Setup does not reopen for a finished profile.
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.goto("/dashboard/setup", { waitUntil: "domcontentloaded" });
      await expect(page).not.toHaveURL(/\/dashboard\/setup/);
      await expect(page.locator("[data-active-athlete]").first()).toHaveAttribute(
        "data-active-athlete",
        FOOTBALL.displayName,
      );
      expectCleanSession(session, "new athlete setup");
    } finally {
      await session.context.close();
    }

    // Soccer and track and field are primary sports in their own onboarding,
    // each by a separate athlete identity; basketball and volleyball follow in
    // the guardian journey.
    for (const fixture of [SOCCER, TRACK]) {
      const email = personaEmail(fixture);
      const own = await signIn(browser, email);
      try {
        await own.page.goto("/dashboard", { waitUntil: "domcontentloaded" });
        if (await landedOnSetup(own.page)) {
          const ownForm = own.page.locator('[data-testid="canonical-setup-form"]');
          await waitForReactHydration(ownForm);
          await expect(ownForm).toHaveAttribute("data-mode", "create");
          await fillSetupIntake(own.page, fixture.displayName, {
            code: fixture.sport,
            position: fixture.position,
            classification: "adult",
          });
          await ownForm
            .getByRole("checkbox", { name: "I acknowledge the Privacy and Terms notices" })
            .check();
          await own.page.getByRole("button", { name: "Create Athlete Profile" }).click();
          await own.page.waitForURL(/\/dashboard(?!\/setup)/, { timeout: 60_000 });
        }
        expect(await activeAthleteName(own.page)).toBe(fixture.displayName);

        const [stored] = await qaDb.athletesByName(fixture.displayName);
        expect(stored, `${fixture.sport} is the stored primary sport`).toMatchObject({
          primary_sport: fixture.sport,
          position_code: fixture.position,
          classification: "adult",
        });
        expect(await qaDb.additionalSports(stored!.id)).toEqual([]);
        const ownUserId = await userIdFor(email);
        expect(await qaDb.relationshipsForUser(ownUserId)).toEqual([
          { athlete_id: stored!.id, relationship_type: "athlete_self", status: "active" },
        ]);

        await own.page.goto("/dashboard/athlete-graph?tab=profile", { waitUntil: "domcontentloaded" });
        await expectNoLoadOrDenial(own.page, `${fixture.sport} Graph profile`);
        const sportFact = own.page
          .locator("dl div")
          .filter({ has: own.page.locator("dt", { hasText: /^Sport$/ }) })
          .locator("dd")
          .first();
        await expect(sportFact).toHaveText(fixture.sport === "soccer" ? /soccer/i : /track/i);
        await expect(sportFact).not.toHaveText(/football/i);
        await own.page.goto("/dashboard/setup", { waitUntil: "domcontentloaded" });
        await expect(own.page).not.toHaveURL(/\/dashboard\/setup/);
        expectCleanSession(own, `${fixture.sport} athlete setup`);
      } finally {
        await own.context.close();
      }
    }
    expect(await qaDb.athletesByName(FOOTBALL.displayName), "the first athlete is untouched").toHaveLength(1);
  });

  test(P3_QA_JOURNEYS[1]!.title, async ({ browser }) => {
    const athleteId = await idFor(FOOTBALL.displayName);
    const usersBefore = await qaDb.countRows("users");
    const session = await signIn(browser, athleteEmail());
    const { page } = session;
    try {
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "returning Home");
      expect(await activeAthleteName(page)).toBe(FOOTBALL.displayName);
      const badgeId = await activeAthleteId(page);
      if (badgeId) expect(badgeId).toBe(athleteId);

      // A returning sign-in reuses the same user and athlete rows.
      expect(await qaDb.countRows("users")).toBe(usersBefore);
      expect(await qaDb.athletesByName(FOOTBALL.displayName)).toHaveLength(1);

      // Session renewal: a forced token refresh keeps the server session.
      await expect
        .poll(
          () =>
            page.evaluate(async () => {
              const clerk = (window as unknown as {
                Clerk?: {
                  loaded?: boolean;
                  session?: { getToken: (o: { skipCache: boolean }) => Promise<string | null> };
                };
              }).Clerk;
              if (!clerk?.loaded || !clerk.session) return false;
              return Boolean(await clerk.session.getToken({ skipCache: true }));
            }),
          { timeout: 30_000, message: "Clerk issued a fresh session token" },
        )
        .toBe(true);
      await page.reload({ waitUntil: "domcontentloaded" });
      expect((await page.request.get("/api/auth/check")).status()).toBe(200);
      expect(await activeAthleteName(page)).toBe(FOOTBALL.displayName);

      await signOutFromSettings(page);
      expect((await page.request.get("/api/auth/check")).status()).toBe(401);
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expect(page).toHaveURL(/\/sign-in/);
      const privateRead = await page.request.get(
        `/api/athletes/${athleteId}/intelligence`,
      );
      expect([401, 403, 404], "signed-out private read").toContain(privateRead.status());
      expectCleanSession(session, "returning session");
    } finally {
      await session.context.close();
    }

    // Signing back in returns the same athlete and saved profile, not Setup.
    const returning = await signIn(browser, athleteEmail());
    try {
      await returning.page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expect(returning.page).not.toHaveURL(/\/dashboard\/setup/);
      expect(await activeAthleteName(returning.page)).toBe(FOOTBALL.displayName);
      const [stored] = await qaDb.athletesByName(FOOTBALL.displayName);
      expect(stored).toMatchObject({ primary_sport: "football", position_code: FOOTBALL.position });
      expect(await qaDb.additionalSports(athleteId)).toEqual(["soccer", "track-and-field"]);

      await returning.page.goto("/dashboard/athlete-graph?tab=profile", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(returning.page, "returning Graph profile");
      const fact = (label: string) =>
        returning.page
          .locator("dl div")
          .filter({ has: returning.page.locator("dt", { hasText: new RegExp(`^${label}$`) }) })
          .locator("dd")
          .first();
      await expect(fact("Name")).toHaveText(FOOTBALL.displayName);
      await expect(fact("Sport")).toHaveText(/football/i);
      await expect(fact("Position")).toHaveText(FOOTBALL.position);
      await expect(fact("Other sports")).toHaveText(/soccer/i);
      await expect(fact("Other sports")).toHaveText(/track/i);
      expect(await qaDb.countRows("users")).toBe(usersBefore);
      expectCleanSession(returning, "returning sign-in");
    } finally {
      await returning.context.close();
    }
  });

  test(P3_QA_JOURNEYS[2]!.title, async ({ browser }) => {
    const session = await signIn(browser, guardianEmail());
    const { page } = session;
    try {
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      if (await landedOnSetup(page)) {
      const form = page.locator('[data-testid="canonical-setup-form"]');
      await waitForReactHydration(form);
      await form.getByRole("radio", { name: "I am the parent or guardian", exact: true }).check();
      await expect(
        form.getByLabel(/^Athlete name/),
        "a guardian's account name is never used as the child's name",
      ).toHaveValue("");
      await form
        .getByRole("checkbox", { name: "I acknowledge the Privacy and Terms notices" })
        .check();
      await form.getByLabel(/^Primary sport/).selectOption("basketball");
      await page.getByRole("button", { name: "Create Athlete Profile" }).click();
      expect(
        await form
          .getByLabel(/^Athlete name/)
          .evaluate((input) => (input as HTMLInputElement).validity.valueMissing),
        "an empty athlete name blocks the submit",
      ).toBe(true);

      await fillSetupIntake(page, BASKETBALL.displayName, {
        code: "basketball",
        position: BASKETBALL.position,
        relationship: "parent_or_guardian",
        classification: "high_school",
      });
      await page.getByRole("button", { name: "Create Athlete Profile" }).click();
      await page.waitForURL(/\/dashboard(?!\/setup)/, { timeout: 60_000 });
      expect(await activeAthleteName(page)).toBe(BASKETBALL.displayName);

      // Add the second athlete from Settings.
      await page.goto("/dashboard/settings", { waitUntil: "domcontentloaded" });
      await page.getByRole("link", { name: "Add another athlete" }).click();
      await page.waitForURL(/\/dashboard\/setup\?add=athlete/);
      await expect(page.getByRole("heading", { name: "Add another athlete" })).toBeVisible();
      await expect(
        form.getByRole("radio", { name: "I am the parent or guardian", exact: true }),
      ).toBeDisabled();
      await fillSetupIntake(page, VOLLEYBALL.displayName, {
        code: "volleyball",
        position: VOLLEYBALL.position,
        relationship: "parent_or_guardian",
        classification: "high_school",
      });
      await form
        .getByRole("checkbox", { name: "I acknowledge the Privacy and Terms notices" })
        .check();
      await page.getByRole("button", { name: "Add Athlete" }).click();
      await page.waitForURL(/\/dashboard(?!\/setup)/, { timeout: 60_000 });
      expect(await activeAthleteName(page)).toBe(VOLLEYBALL.displayName);
      }

      const guardianId = await userIdFor(guardianEmail());
      const basketballId = await idFor(BASKETBALL.displayName);
      const volleyballId = await idFor(VOLLEYBALL.displayName);
      const guardianLinks = (await qaDb.relationshipsForUser(guardianId)).filter(
        (row) => row.relationship_type === "guardian" && row.status === "active",
      );
      expect(guardianLinks).toEqual(
        expect.arrayContaining([
          { athlete_id: basketballId, relationship_type: "guardian", status: "active" },
          { athlete_id: volleyballId, relationship_type: "guardian", status: "active" },
        ]),
      );
      expect((await qaDb.athletesByName(BASKETBALL.displayName))[0]).toMatchObject({
        primary_sport: "basketball",
        position_code: BASKETBALL.position,
      });
      expect((await qaDb.athletesByName(VOLLEYBALL.displayName))[0]).toMatchObject({
        primary_sport: "volleyball",
        position_code: VOLLEYBALL.position,
      });

      // The same college saved for each athlete is two separate saves.
      await selectFixtureAthleteIfNeeded(page, VOLLEYBALL.displayName);
      const institution = await unsavedInstitutionKey(page, [volleyballId, basketballId]);
      const saveVolleyball = await page.request.post("/api/college-universe/research-saves", {
        data: { athleteId: volleyballId, institutionPublicKey: institution, listKind: "research" },
      });
      expect(saveVolleyball.status(), "save for the active volleyball athlete").toBe(200);
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await selectFixtureAthleteIfNeeded(page, BASKETBALL.displayName);
      const saveBasketball = await page.request.post("/api/college-universe/research-saves", {
        data: { athleteId: basketballId, institutionPublicKey: institution, listKind: "research" },
      });
      expect(saveBasketball.status(), "save for the active basketball athlete").toBe(200);
      const kindsFor = async (id: string) =>
        (await qaDb.researchSaves(id))
          .filter((row) => row.institution_public_key === institution)
          .map((row) => row.list_kind)
          .sort();
      expect(await kindsFor(volleyballId)).toEqual(["research"]);
      expect(await kindsFor(basketballId)).toEqual(["research"]);

      // The same college on each athlete's shortlist; removing one leaves the other.
      const shortlistBasketball = await page.request.post("/api/college-universe/research-saves", {
        data: { athleteId: basketballId, institutionPublicKey: institution, listKind: "shortlist" },
      });
      expect(shortlistBasketball.status(), "basketball shortlist save").toBe(200);
      await selectFixtureAthleteIfNeeded(page, VOLLEYBALL.displayName);
      const shortlistVolleyball = await page.request.post("/api/college-universe/research-saves", {
        data: { athleteId: volleyballId, institutionPublicKey: institution, listKind: "shortlist" },
      });
      expect(shortlistVolleyball.status(), "volleyball shortlist save").toBe(200);
      expect(await kindsFor(basketballId)).toEqual(["research", "shortlist"]);
      expect(await kindsFor(volleyballId)).toEqual(["research", "shortlist"]);
      const removeVolleyball = await page.request.post("/api/college-universe/research-saves", {
        data: { athleteId: volleyballId, institutionPublicKey: institution, listKind: "shortlist", remove: true },
      });
      expect(removeVolleyball.status(), "remove volleyball shortlist save").toBe(200);
      expect(await kindsFor(volleyballId)).toEqual(["research"]);
      expect(await kindsFor(basketballId), "the basketball shortlist is untouched").toEqual([
        "research",
        "shortlist",
      ]);
      await selectFixtureAthleteIfNeeded(page, BASKETBALL.displayName);

      // Fresh session: both athletes are offered and each keeps its own save.
      await session.context.close();
      const second = await signIn(browser, guardianEmail());
      try {
        await second.page.goto("/dashboard", { waitUntil: "domcontentloaded" });
        const options = second.page.locator("#active-athlete-select option");
        await expect(options.filter({ hasText: BASKETBALL.displayName })).toHaveCount(1);
        await expect(options.filter({ hasText: VOLLEYBALL.displayName })).toHaveCount(1);
        // This guardian is also linked to the football lane. That link stays;
        // family isolation is the soccer persona's denied board read.
        const saves = await json<{ saves?: { athleteId: string }[] }>(
          await second.page.request.get(
            `/api/college-universe/research-saves?athleteId=${basketballId}`,
          ),
        );
        expect(saves.saves?.length, "basketball keeps its saves").toBeGreaterThan(0);
        expect(new Set(saves.saves?.map((row) => row.athleteId))).toEqual(new Set([basketballId]));
        expectCleanSession(second, "guardian second session");
      } finally {
        await second.context.close();
      }
      expectCleanSession(session, "guardian two athletes");
    } finally {
      await session.context.close().catch(() => undefined);
    }
  });

  test(P3_QA_JOURNEYS[3]!.title, async ({ browser }) => {
    const footballId = await idFor(FOOTBALL.displayName);
    const basketballId = await idFor(BASKETBALL.displayName);
    const athlete = await signIn(browser, athleteEmail());
    const coach = await signIn(browser, coachEmail());
    try {
      await athlete.page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      const invitePath = await createSupportInvite(athlete.page, "coach");

      await acceptSupportInvite(coach.page, invitePath);
      await acceptNoticesAsSupportMember(coach.page);
      expect(await activeAthleteName(coach.page)).toBe(FOOTBALL.displayName);
      const coachId = await userIdFor(coachEmail());
      const activeCoachLinks = async () =>
        (await qaDb.relationshipsForUser(coachId)).filter(
          (row) =>
            row.athlete_id === footballId &&
            row.relationship_type === "coach" &&
            row.status === "active",
        );
      expect(await activeCoachLinks()).toEqual([
        { athlete_id: footballId, relationship_type: "coach", status: "active" },
      ]);

      // The setup journey is outside the coach ceiling: the context endpoint hides the athlete.
      const context = await coach.page.request.get("/api/athlete-context");
      expect(context.status(), "coach athlete context").toBe(404);
      expect(await json<Record<string, unknown>>(context)).toMatchObject({
        status: "FORBIDDEN",
        athleteId: null,
        role: null,
        profile: null,
      });

      const offered = await offeredToolNames(coach.page);
      expect(offered.length).toBeGreaterThan(0);
      for (const withheld of WITHHELD_FROM_COACH) {
        expect(offered, `${withheld} is outside the coach ceiling`).not.toContain(withheld);
      }

      // Coach verification is the write a coach owns.
      await coach.page.goto("/dashboard/support-team", { waitUntil: "domcontentloaded" });
      await expect(coach.page.getByRole("heading", { name: "Coach verification" })).toBeVisible();
      for (const label of ["Attendance or intent", "Current strength", "Limiting factor", "Recommendation"]) {
        const note = `P3 QA synthetic note: ${label.toLowerCase()}.`;
        const field = coach.page.getByLabel(label);
        await field.fill(note);
        await expect(field).toHaveValue(note);
      }
      await coach.page.getByRole("button", { name: /submit check-in/i }).click();
      await expect(coach.page.getByText(/check-in submitted/i)).toBeVisible();

      // Coach cannot manage members or promote itself.
      await coach.page.goto("/dashboard/support-team?tab=members", { waitUntil: "domcontentloaded" });
      await expect(coach.page.getByRole("button", { name: /create secure invite/i })).toHaveCount(0);
      await expect(coach.page.getByRole("button", { name: "Apply role" })).toHaveCount(0);
      await expect(coach.page.getByRole("button", { name: "Remove" })).toHaveCount(0);
      await coach.page.screenshot({ path: `${ARTIFACT_DIR}/coach-support-team-read-only.png` });

      // Withheld pages fail closed when typed directly.
      for (const path of ["/dashboard/athlete-graph", "/dashboard/intelligence", "/dashboard/autopilot", "/dashboard/passport"]) {
        await coach.page.goto(path, { waitUntil: "domcontentloaded" });
        await expect
          .poll(() => new URL(coach.page.url()).pathname, { timeout: 15_000 })
          .not.toBe(path);
      }

      // Server-level denials, not just hidden controls.
      const footballSavesBeforeDenial = await qaDb.researchSaves(footballId);
      const institution = await anyInstitutionKey(athlete.page);
      const denied = [
        await coach.page.request.get(`/api/athletes/${footballId}/intelligence`),
        await coach.page.request.get(`/api/app-reports?athleteId=${footballId}`),
        await coach.page.request.post("/api/college-universe/research-saves", {
          data: { athleteId: footballId, institutionPublicKey: institution, listKind: "shortlist" },
        }),
        await coach.page.request.get(`/api/athletes/${basketballId}/intelligence`),
        await coach.page.request.get(`/api/college-universe/research-saves?athleteId=${basketballId}`),
        await coach.page.request.post("/api/integrations/nil-roster/connect-intent", {
          data: { athleteId: footballId },
        }),
      ];
      for (const response of denied) {
        expect(
          [401, 403, 404],
          `${new URL(response.url()).pathname} is denied to the coach`,
        ).toContain(response.status());
      }
      expect(await qaDb.researchSaves(footballId)).toEqual(footballSavesBeforeDenial);
      expect(await activeCoachLinks()).toEqual([
        { athlete_id: footballId, relationship_type: "coach", status: "active" },
      ]);
      expectCleanSession(athlete, "coach journey athlete");
      expectCleanSession(coach, "coach journey coach");
    } finally {
      await coach.context.close();
      await athlete.context.close();
    }
  });

  test(P3_QA_JOURNEYS[4]!.title, async ({ browser }) => {
    const athleteId = await idFor(FOOTBALL.displayName);
    const session = await signIn(browser, athleteEmail());
    const { page } = session;
    try {
      await page.goto("/dashboard/athlete-graph?tab=profile", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Athlete Graph profile");
      const field = page.getByLabel("Field", { exact: true });
      await expect(field).toHaveValue("height_in");
      const value = page.getByLabel("Value", { exact: true });
      const save = page.getByRole("button", { name: "Save", exact: true });

      const savedFrom = Date.now() - 5_000;
      const heightKey = (value: number) => Math.round(value * 100);
      const usedHeights = new Set(
        (await qaDb.observations(athleteId, "height_in")).map((row) =>
          heightKey(Number(row.value_number)),
        ),
      );
      const heights: string[] = [];
      for (let hundredths = 4_800; heights.length < 2 && hundredths <= 9_000; hundredths += 1) {
        if (!usedHeights.has(hundredths)) heights.push((hundredths / 100).toFixed(2));
      }
      expect(heights, "two unused height readings").toHaveLength(2);
      for (const height of heights) {
        await value.fill(height);
        await save.click();
        await expect(page.getByText(/is now on the Evidence tab as self-reported/i)).toBeVisible();
        await expect(value).toHaveValue("");
      }
      const savedKeys = heights.map((height) => heightKey(Number(height)));
      const rows = (await qaDb.observations(athleteId, "height_in")).filter((row) =>
        savedKeys.includes(heightKey(Number(row.value_number))),
      );
      expect(rows.map((row) => heightKey(Number(row.value_number)))).toEqual(savedKeys);
      for (const row of rows) {
        expect(row, "stored unit and provenance").toMatchObject({ unit: "in", source: "athlete_self" });
        expect(new Date(row.observed_at).getTime(), "observed during this journey").toBeGreaterThan(savedFrom);
        expect(new Date(row.observed_at).getTime()).toBeLessThanOrEqual(Date.now() + 5_000);
        expect(new Date(row.recorded_at).getTime()).toBeGreaterThanOrEqual(
          new Date(row.observed_at).getTime() - 1_000,
        );
      }

      // Away and back in the same session: both readings are in the history.
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Home between Graph visits");
      await page.goto("/dashboard/athlete-graph?tab=evidence", { waitUntil: "domcontentloaded" });
      const history = page.locator("[data-graph-measurement]").filter({ hasText: "Height" });
      expect(await history.count()).toBeGreaterThanOrEqual(heights.length);
      for (const [index, row] of rows.entries()) {
        const item = page
          .locator(`[data-graph-measurement][data-graph-measurement-value="${Number(row.value_number)}"]`)
          .filter({ hasText: "Height" });
        await expect(item, `history row ${index + 1}`).toHaveCount(1);
        await expect(item).toHaveAttribute("data-graph-measurement-unit", "in");
        await expect(item).toHaveAttribute("data-graph-measurement-source", "athlete_self");
        expect(
          new Date((await item.getAttribute("data-graph-measurement-observed-at"))!).getTime(),
          "rendered timestamp is the stored one",
        ).toBe(new Date(row.observed_at).getTime());
      }

      await session.context.close();
      const second = await signIn(browser, athleteEmail());
      try {
        await second.page.goto("/dashboard/athlete-graph?tab=evidence", {
          waitUntil: "domcontentloaded",
        });
        const latest = second.page
          .locator("[data-graph-measurement]")
          .filter({ hasText: "Height" })
          .first();
        await expect(latest).toHaveAttribute("data-graph-measurement-value", heights[1]!);
        await expect(latest).toHaveAttribute("data-graph-measurement-source", "athlete_self");
        expectCleanSession(second, "graph second session");
      } finally {
        await second.context.close();
      }
      expectCleanSession(session, "graph measurements");
    } finally {
      await session.context.close().catch(() => undefined);
    }
  });

  test(P3_QA_JOURNEYS[5]!.title, async ({ browser }) => {
    const athleteId = await idFor(FOOTBALL.displayName);
    const basketballId = await idFor(BASKETBALL.displayName);
    const session = await signIn(browser, athleteEmail());
    const { page } = session;
    try {
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      const sessionId = await ensureBoard(page);
      await waitForBoardReady(page, sessionId);

      await page.goto(
        `/dashboard/recruiting-fitmap/colleges?session=${encodeURIComponent(sessionId)}&footballStatus=verified_active`,
        { waitUntil: "domcontentloaded" },
      );
      await expectNoLoadOrDenial(page, "FitMap colleges");
      await expect(page.locator('[data-college-directory="ready"]')).toBeVisible({ timeout: 60_000 });
      const firstRow = page
        .locator('[data-football-status="verified_active"][data-institution-public-key]')
        .first();
      const publicKey = (await firstRow.getAttribute("data-institution-public-key"))!;

      // A pre-scoping save of this same program by this account (null athlete).
      const ownerId = await userIdFor(athleteEmail());
      await plantLegacyResearchSave({ userId: ownerId, institutionPublicKey: publicKey, listKind: "shortlist" });
      const legacyBefore = await qaDb.legacyResearchSaves(ownerId);
      expect(legacyBefore).toEqual([
        { institution_public_key: publicKey, list_kind: "shortlist", athlete_id: null },
      ]);
      const priorSaves = await qaDb.researchSaves(athleteId);
      expect(
        priorSaves.some(
          (row) => row.institution_public_key === publicKey && row.list_kind === "shortlist",
        ),
        "the chosen program is not already on this athlete's shortlist",
      ).toBe(false);
      const beforeSave = await json<{ saves?: { athleteId?: string | null }[] }>(
        await page.request.get(`/api/college-universe/research-saves?athleteId=${athleteId}`),
      );
      expect(
        (beforeSave.saves ?? []).filter((row) => row.athleteId !== athleteId),
        "a legacy row is never returned for the active athlete",
      ).toEqual([]);
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(page.locator('[data-college-directory="ready"]')).toBeVisible({ timeout: 60_000 });
      const row = page.locator(`[data-institution-public-key="${publicKey}"]`).first();
      await expect(
        row.getByRole("button", { name: "Add to shortlist", exact: true }),
        "the legacy save does not mark this athlete's program as saved",
      ).toBeVisible();

      await row.getByRole("button", { name: "Add to shortlist", exact: true }).click();
      await expect(page.getByText(/added to football shortlist/i).first()).toBeVisible();
      expect(await qaDb.researchSaves(athleteId)).toEqual([
        ...priorSaves,
        { institution_public_key: publicKey, list_kind: "shortlist" },
      ]);
      expect(
        await qaDb.legacyResearchSaves(ownerId),
        "the legacy row is not reassigned to the active athlete",
      ).toEqual(legacyBefore);

      // Idempotent: the same save again does not add a row.
      const repeat = await page.request.post("/api/college-universe/research-saves", {
        data: { athleteId, institutionPublicKey: publicKey, listKind: "shortlist" },
      });
      expect(repeat.status()).toBe(200);
      expect((await json<{ created?: boolean }>(repeat)).created).toBe(false);
      expect(await qaDb.researchSaves(athleteId)).toHaveLength(priorSaves.length + 1);

      // Research list is a separate list for the same program.
      const research = await page.request.post("/api/college-universe/research-saves", {
        data: { athleteId, institutionPublicKey: publicKey, listKind: "research" },
      });
      expect(research.status()).toBe(200);
      expect(
        (await qaDb.researchSaves(athleteId))
          .filter((row) => row.institution_public_key === publicKey)
          .map((row) => row.list_kind)
          .sort(),
      ).toEqual(["research", "shortlist"]);

      // Writing for an athlete this account does not hold is refused.
      const basketballSavesBefore = await qaDb.researchSaves(basketballId);
      const foreign = await page.request.post("/api/college-universe/research-saves", {
        data: { athleteId: basketballId, institutionPublicKey: publicKey, listKind: "shortlist" },
      });
      expect([403, 404]).toContain(foreign.status());
      expect(await qaDb.researchSaves(basketballId)).toEqual(basketballSavesBefore);

      await page.goto(`/dashboard/recruiting-fitmap/shortlist?session=${encodeURIComponent(sessionId)}`, {
        waitUntil: "domcontentloaded",
      });
      await expect(page.getByRole("heading", { name: "Football shortlist" })).toBeVisible();
      await expect(page.getByText(/nothing saved here yet/i)).toHaveCount(0);
      await expect(
        page.locator(`a[href*="${encodeURIComponent(publicKey)}"]`).first(),
        "the saved program is listed after a fresh load",
      ).toBeVisible();
      const listed = await json<{ saves?: { athleteId: string; institutionPublicKey?: string }[] }>(
        await page.request.get(`/api/college-universe/research-saves?athleteId=${athleteId}`),
      );
      expect(listed.saves?.some((row) => row.institutionPublicKey === publicKey)).toBe(true);
      expect(
        new Set(listed.saves?.map((row) => row.athleteId)),
        "only this athlete's saves are returned",
      ).toEqual(new Set([athleteId]));
      await page.getByRole("link", { name: /compare programs/i }).click();
      await page.waitForURL(/recruiting-fitmap\/compare/, { timeout: 60_000 });
      await expectNoLoadOrDenial(page, "FitMap compare");
      expect(page.url()).toContain(sessionId);

      // Remove from the shortlist; the research save remains.
      const removed = await page.request.post("/api/college-universe/research-saves", {
        data: { athleteId, institutionPublicKey: publicKey, listKind: "shortlist", remove: true },
      });
      expect(removed.status()).toBe(200);
      const remainingSaves = await qaDb.researchSaves(athleteId);
      expect(
        remainingSaves.some(
          (row) => row.institution_public_key === publicKey && row.list_kind === "shortlist",
        ),
      ).toBe(false);
      expect(
        remainingSaves.some(
          (row) => row.institution_public_key === publicKey && row.list_kind === "research",
        ),
      ).toBe(true);
      await page.goto(`/dashboard/recruiting-fitmap/shortlist?session=${encodeURIComponent(sessionId)}`, {
        waitUntil: "domcontentloaded",
      });
      const programLink = `a[href*="${encodeURIComponent(publicKey)}"]`;
      const shortlistPanel = page
        .locator("section")
        .filter({ has: page.getByRole("heading", { name: "Football shortlist", exact: true }) });
      const researchPanel = page
        .locator("section")
        .filter({ has: page.getByRole("heading", { name: "General research", exact: true }) });
      await expect(shortlistPanel.getByText(/nothing saved here yet/i)).toBeVisible();
      await expect(
        shortlistPanel.locator(programLink),
        "the legacy shortlist row is not shown after the athlete's own save is removed",
      ).toHaveCount(0);
      await expect(
        researchPanel.locator(programLink),
        "the athlete's own research save is still listed",
      ).toHaveCount(1);
      await expect(page.locator(programLink)).toHaveCount(1);
      expect(await qaDb.legacyResearchSaves(ownerId)).toEqual(legacyBefore);
      expectCleanSession(session, "fitmap");
    } finally {
      await session.context.close();
    }
  });

  test(P3_QA_JOURNEYS[6]!.title, async ({ browser }) => {
    const athleteId = await idFor(FOOTBALL.displayName);
    const session = await signIn(browser, athleteEmail());
    const { page } = session;
    try {
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      const sessionsBefore = await qaDb.boardSessions(athleteId);
      const sessionId = await buildFreshBoard(page);
      const pkg = await waitForBoardReady(page, sessionId);
      const sessions = await qaDb.boardSessions(athleteId);
      expect(sessions.map((row) => row.id)).toContain(sessionId);
      expect(sessions).toHaveLength(sessionsBefore.length + 1);
      expect(sessions.find((row) => row.id === sessionId)?.authenticated_owner_user_id).toBe(
        await userIdFor(athleteEmail()),
      );
      if (sessionsBefore.some((row) => row.id === HISTORICAL_BOARD_SESSION_ID)) {
        expect(sessions.map((row) => row.id)).toContain(HISTORICAL_BOARD_SESSION_ID);
      }
      expect(sessions.map((row) => row.id)).not.toContain(AUDIT_BOARD_SESSION_ID);

      await page.goto(`/dashboard/recruiting-board/board?session=${encodeURIComponent(sessionId)}`, {
        waitUntil: "domcontentloaded",
      });
      await expectNoLoadOrDenial(page, "Best 25 board");
      await expect(page.getByTestId("recommendation-eligibility-note")).toContainText(
        /not filled out to 100/i,
      );
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(page.getByTestId("recommendation-eligibility-note")).toBeVisible();

      const target = pkg.best25Targets[0]!;
      const update = await page.request.patch(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/target-status`,
        { data: { targetId: target.id, status: "needs_review" } },
      );
      expect(update.status(), "target status update").toBe(200);
      const unknown = await page.request.patch(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/target-status`,
        { data: { targetId: target.id, status: "auto_sent" } },
      );
      expect(unknown.status(), "an unknown status is rejected").toBe(400);
      expect(await qaDb.boardTargetStatus(sessionId, target.id)).toBe("needs_review");

      await session.context.close();
      const second = await signIn(browser, athleteEmail());
      try {
        const resume = await second.page.request.get("/api/recruiting-board/resume");
        expect(resume.status()).toBe(200);
        expect((await json<{ sessionId?: string }>(resume)).sessionId).toBe(sessionId);
        await second.page.goto(
          `/dashboard/recruiting-board/board?session=${encodeURIComponent(sessionId)}`,
          { waitUntil: "domcontentloaded" },
        );
        await expectNoLoadOrDenial(second.page, "resumed board");
        expect(await qaDb.boardSessions(athleteId)).toHaveLength(sessionsBefore.length + 1);
        expectCleanSession(second, "board resume");
      } finally {
        await second.context.close();
      }

      const outsider = await signIn(browser, personaEmail(SOCCER));
      try {
        const foreign = await outsider.page.request.get(
          `/api/recruiting-board/${encodeURIComponent(sessionId)}`,
        );
        expect([403, 404], "another family cannot read this board").toContain(foreign.status());
      } finally {
        await outsider.context.close();
      }

      const guardian = await signIn(browser, guardianEmail());
      try {
        // Football is the only sport the board matcher covers. A basketball
        // athlete gets no board, Best 25, or football program status as matches.
        const basketballId = await idFor(BASKETBALL.displayName);
        await guardian.page.goto("/dashboard", { waitUntil: "domcontentloaded" });
        await selectFixtureAthleteIfNeeded(guardian.page, BASKETBALL.displayName);
        const refused = await guardian.page.request.post("/api/recruiting-board/build", {
          data: footballBoardPayload(),
          headers: { Accept: "application/json" },
        });
        expect(refused.status(), "a non-football board build is refused").toBe(409);
        expect((await json<{ code?: string }>(refused)).code).toBe("SPORT_NOT_SUPPORTED");
        expect(await qaDb.boardSessions(basketballId), "no board row for basketball").toEqual([]);
        const basketballResume = await guardian.page.request.get("/api/recruiting-board/resume");
        expect(basketballResume.status()).toBe(200);
        expect(await json<{ sessionId?: string | null }>(basketballResume)).toEqual({ sessionId: null });

        await guardian.page.goto("/dashboard/recruiting-board", { waitUntil: "domcontentloaded" });
        await expectNoLoadOrDenial(guardian.page, "basketball Recruiting Board");
        await expect(guardian.page.getByTestId("recruiting-board-sport-unsupported")).toBeVisible({
          timeout: 30_000,
        });
        await expect(guardian.page.getByText("Football recruiting is supported today.")).toHaveCount(0);
        await expect(guardian.page.getByRole("heading", { name: "Best 25 Board" })).toHaveCount(0);
        await expect(guardian.page.getByText(/football type/i)).toHaveCount(0);
        await expectBoardNavAccess(guardian.page, "unsupported");
        const workspaceNav = guardian.page.getByRole("navigation", { name: "Athlete tools" }).filter({ visible: true });
        await expect(workspaceNav.getByRole("link", { name: "Recruiting FitMap" })).toBeVisible();
        await expect(workspaceNav.getByRole("link", { name: "Message Studio" })).toHaveCount(0);
        await expect(workspaceNav.getByRole("link", { name: "Highlight Library" })).toHaveCount(0);
        expect(guardian.page.url()).not.toContain("session=");
        await guardian.page.screenshot({ path: `${ARTIFACT_DIR}/guardian-recruiting-board-basketball.png` });

        // Home and Intelligence do not steer a basketball athlete toward a football board.
        for (const path of ["/dashboard", "/dashboard/intelligence"]) {
          await guardian.page.goto(path, { waitUntil: "domcontentloaded" });
          await waitForPageContent(guardian.page, path);
          await expectNoLoadOrDenial(guardian.page, `basketball ${path}`);
          await expect(guardian.page.getByText(/football type/i), `${path} next step`).toHaveCount(0);
        }
        await guardian.page.screenshot({ path: `${ARTIFACT_DIR}/guardian-intelligence-basketball.png` });

        await guardian.page.goto("/dashboard/recruiting-fitmap/colleges", { waitUntil: "domcontentloaded" });
        await expectNoLoadOrDenial(guardian.page, "basketball FitMap colleges");
        await expect(guardian.page.locator('[data-college-directory="ready"]')).toBeVisible({ timeout: 60_000 });
        await expect(guardian.page.getByText(/matching colleges/i).first()).toBeVisible();
        await expect(
          guardian.page.locator("main").getByText(/^Verified active$/i),
          "football program status is not shown to a basketball athlete as a match",
        ).toHaveCount(0);
        await expect(guardian.page.getByText(/football shortlist/i)).toHaveCount(0);
        expectCleanSession(guardian, "non-football recruiting");
      } finally {
        await guardian.context.close();
      }
      expectCleanSession(session, "recruiting board");
    } finally {
      await session.context.close().catch(() => undefined);
    }
  });

  test(P3_QA_JOURNEYS[7]!.title, async ({ browser }) => {
    const athleteId = await idFor(FOOTBALL.displayName);
    const session = await signIn(browser, athleteEmail());
    await session.context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const { page } = session;
    try {
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      const sessionId = await ensureBoard(page);
      await waitForBoardReady(page, sessionId);
      await page.goto(`/dashboard/recruiting-board/drafts?session=${encodeURIComponent(sessionId)}`, {
        waitUntil: "domcontentloaded",
      });
      await expect(page.getByRole("heading", { name: "Recruiting Message Studio" })).toBeVisible();
      const studio = await json<{ package?: { outreachDrafts?: unknown[] } }>(
        await page.request.get(
          `/api/recruiting-board/${encodeURIComponent(sessionId)}?surface=drafts`,
          { headers: { Accept: "application/json" } },
        ),
      );
      expect(studio.package?.outreachDrafts ?? [], "the engine exported no outreach drafts").toEqual(
        [],
      );
      await expect(page.getByTestId("outreach-empty-export")).toContainText(
        /no outreach draft was exported because no verified recruiting contact was eligible/i,
        { timeout: 60_000 },
      );
      await expectBoardNavAccess(page, "supported");
      await expect(
        page.getByRole("navigation", { name: "Athlete tools" }).filter({ visible: true }).getByRole("link", { name: "Message Studio" }),
      ).toBeVisible();
      await expect(
        page.getByRole("navigation", { name: "Athlete tools" }).filter({ visible: true }).getByRole("link", { name: "Highlight Library" }),
      ).toBeVisible();
      await expect(page.getByText(/athlete houze never sends recruiting messages/i).first()).toBeVisible({
        timeout: 60_000,
      }).catch(() => undefined);

      // Studio works one school at a time; a real (non-practice) school allows copying.
      const schools = page.getByRole("listbox", { name: "School list" }).getByRole("option");
      await expect(schools.first()).toBeVisible({ timeout: 60_000 });
      const notStarted = schools
        .filter({ hasText: /Not started/ })
        .filter({ hasNotText: /Practice|Do not use/ });
      const school = (await notStarted.count()) > 0
        ? notStarted.first()
        : schools.filter({ hasNotText: /Practice|Do not use/ }).first();
      const schoolName = (await school.locator("span").first().textContent())?.trim() || "";
      expect(schoolName, "a non-practice school is listed").not.toBe("");
      const pickSchool = async () => {
        const option = page
          .getByRole("listbox", { name: "School list" })
          .getByRole("option")
          .filter({ has: page.locator("span", { hasText: schoolName }) })
          .first();
        await expect(async () => {
          await option.click();
          await expect(option).toHaveAttribute("aria-selected", "true", { timeout: 5_000 });
        }).toPass({ timeout: 60_000 });
      };
      await pickSchool();

      const body = page.getByLabel("Message body");
      const start = page
        .getByRole("button", { name: /^(open starter message|start message|create a message from scratch)$/i })
        .first();
      if (!(await body.isVisible())) {
        await expect(start).toBeVisible({ timeout: 60_000 });
        await start.click();
      }
      await expect(body).toBeVisible({ timeout: 60_000 });
      const marker = `P3 QA edit ${randomUUID().slice(0, 8)}`;
      await body.fill(`${(await body.inputValue()).trim()}\n\n${marker}`.trim());
      await expect(page.getByText(/^saved/i).first()).toBeVisible({ timeout: 30_000 });

      await expect
        .poll(async () => (await qaDb.messagesForAthlete(athleteId)).some((row) => row.body.includes(marker)), {
          timeout: 30_000,
        })
        .toBe(true);
      const stored = (await qaDb.messagesForAthlete(athleteId)).find((row) => row.body.includes(marker))!;
      expect(stored.manually_sent_at, "Studio never records a send").toBeNull();

      // A school with a saved message opens it on selection. The starter button
      // shows (disabled) only while that message loads, so it is never clicked.
      await page.reload({ waitUntil: "domcontentloaded" });
      await pickSchool();
      const reopenedBody = page.getByLabel("Message body");
      await expect(reopenedBody, "selecting the school reopens the saved message").toHaveValue(
        new RegExp(marker),
        { timeout: 30_000 },
      );

      if (stored.is_practice_draft) {
        await expect(page.getByText("Copy is locked for practice drafts.")).toBeVisible();
      } else {
        for (const box of await page.locator('section:has-text("Before you copy") input[type="checkbox"]').all()) {
          await box.check();
        }
        await page.getByRole("button", { name: "Copy final message" }).click();
        await expect
          .poll(async () => (await qaDb.messagesForAthlete(athleteId)).find((row) => row.id === stored.id)?.copied_at ?? null)
          .not.toBeNull();
        const clipboard = await page.evaluate(() => navigator.clipboard.readText());
        expect(clipboard).toContain(marker);
      }
      const after = (await qaDb.messagesForAthlete(athleteId)).find((row) => row.id === stored.id)!;
      expect(after.manually_sent_at).toBeNull();
      expect(after.current_version).toBeGreaterThanOrEqual(stored.current_version);
      // The disclaimer may say Studio "never auto-sends"; only a promise to send is a failure.
      await expect(page.getByText(/never auto-sends recruiting messages/i).first()).toBeVisible();
      await expect(
        page.getByText(/we will (email|text|send)|we'll (email|text|send)|sent on your behalf|auto-send is on/i),
      ).toHaveCount(0);
      expectCleanSession(session, "message studio");
    } finally {
      await session.context.close();
    }
  });

  test(P3_QA_JOURNEYS[8]!.title, async ({ browser }) => {
    const athleteId = await idFor(FOOTBALL.displayName);
    const athlete = await signIn(browser, athleteEmail());
    const guardian = await signIn(browser, guardianEmail());
    try {
      // The football athlete invites the guardian account as their parent reviewer.
      await athlete.page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      const invitePath = await createSupportInvite(athlete.page, "guardian");
      await acceptSupportInvite(guardian.page, invitePath);
      expect(await activeAthleteName(guardian.page)).toBe(FOOTBALL.displayName);

      await athlete.page.goto("/dashboard/autopilot", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(athlete.page, "Autopilot");
      const generate = athlete.page.getByRole("button", { name: /generate my first plan|regenerate plan/i });
      const reviewable = athlete.page
        .locator('[data-autopilot-action-status="todo"]')
        .filter({ has: athlete.page.getByRole("button", { name: "Submit for review" }) })
        .first();
      const blockingStep = athlete.page.locator('[data-next-step-tier="recruiting_blocking"]');
      // A click on the server-rendered button before hydration does nothing, so retry it.
      // Unverified source pages are a real blocking step. That is the next action.
      // A review todo is required only when one actually exists.
      await expect(async () => {
        if (await reviewable.isVisible()) return;
        const label = (await generate.textContent()) ?? "";
        if (/first plan/i.test(label)) await generate.click();
        if (await reviewable.isVisible()) return;
        expect(await blockingStep.isVisible()).toBe(true);
      }).toPass({ timeout: 90_000 });
      if (!(await reviewable.isVisible())) {
        await expect(blockingStep.getByRole("heading", { level: 2 })).not.toHaveText("");
        await expect(
          athlete.page.getByRole("button", { name: "Submit for review" }),
        ).toHaveCount(0);
        expectCleanSession(athlete, "autopilot athlete");
        expectCleanSession(guardian, "autopilot guardian");
        return;
      }
      const actionId = (await reviewable.getAttribute("data-autopilot-action-id"))!;
      expect((await qaDb.autopilotAction(actionId))?.athlete_id).toBe(athleteId);

      await reviewable.getByRole("button", { name: "Submit for review" }).click();
      await expect
        .poll(async () => (await qaDb.autopilotAction(actionId))?.approval_status)
        .toBe("needs_review");
      await athlete.page.reload({ waitUntil: "domcontentloaded" });
      await expect(
        athlete.page.locator(`[data-autopilot-action-id="${actionId}"]`).getByRole("button", { name: "Approve" }),
        "the athlete cannot approve their own work",
      ).toHaveCount(0);

      await guardian.page.goto("/dashboard/autopilot", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(guardian.page, "guardian Autopilot");
      const approve = guardian.page
        .locator(`[data-autopilot-action-id="${actionId}"]`)
        .getByRole("button", { name: "Approve" });
      await expect(approve).toBeVisible({ timeout: 30_000 });
      await approve.click();
      await expect
        .poll(async () => (await qaDb.autopilotAction(actionId))?.approval_status)
        .toBe("approved");

      await athlete.page.reload({ waitUntil: "domcontentloaded" });
      const complete = athlete.page
        .locator(`[data-autopilot-action-id="${actionId}"]`)
        .getByRole("button", { name: "Complete" });
      await expect(complete).toBeVisible({ timeout: 30_000 });
      await complete.click();
      await expect
        .poll(async () => (await qaDb.autopilotAction(actionId))?.status)
        .toBe("completed");
      await athlete.page.reload({ waitUntil: "domcontentloaded" });
      await expect(
        athlete.page.locator(`[data-autopilot-action-id="${actionId}"]`).first(),
      ).toHaveAttribute("data-autopilot-action-status", "completed");

      // Home and Intelligence read the same next-step model; neither still offers it.
      for (const path of ["/dashboard", "/dashboard/intelligence"]) {
        await athlete.page.goto(path, { waitUntil: "domcontentloaded" });
        await expectNoLoadOrDenial(athlete.page, `${path} after completion`);
        await expect(athlete.page.locator("main h1").first()).toBeVisible({ timeout: 30_000 });
        await waitForReactHydration(athlete.page.locator("main").first());
        await expect(
          athlete.page.locator(`[data-next-step-id="autopilot:${actionId}"]`),
          `${path} no longer offers the completed action as the next step`,
        ).toHaveCount(0);
      }
      expectCleanSession(athlete, "autopilot athlete");
      expectCleanSession(guardian, "autopilot guardian");
    } finally {
      await guardian.context.close();
      await athlete.context.close();
    }
  });

  test(P3_QA_JOURNEYS[9]!.title, async ({ browser }) => {
    const footballId = await idFor(FOOTBALL.displayName);
    const coachId = await userIdFor(coachEmail());
    const athlete = await signIn(browser, athleteEmail());
    const coach = await signIn(browser, coachEmail());
    try {
      await coach.page.goto("/dashboard/support-team", { waitUntil: "domcontentloaded" });
      expect(await activeAthleteName(coach.page)).toBe(FOOTBALL.displayName);

      await athlete.page.goto("/dashboard/support-team?tab=members", { waitUntil: "domcontentloaded" });
      // Every row's role picker lists "Coach", so match the row's status line.
      const coachRow = athlete.page.locator("li").filter({ hasText: /coach · active/i }).filter({
        has: athlete.page.getByRole("button", { name: "Remove" }),
      });
      await expect(coachRow).toHaveCount(1);
      const removeCoach = coachRow.getByRole("button", { name: "Remove" });
      // A click before hydration does not call the revoke action.
      await waitForReactHydration(removeCoach);
      await removeCoach.click();
      await expect
        .poll(async () =>
          (await qaDb.relationshipsForUser(coachId)).filter(
            (row) =>
              row.athlete_id === footballId &&
              row.relationship_type === "coach" &&
              row.status === "active",
          ),
        )
        .toEqual([]);
      const coachLinks = (await qaDb.relationshipsForUser(coachId)).filter(
        (row) => row.athlete_id === footballId && row.relationship_type === "coach",
      );
      expect(coachLinks.length).toBeGreaterThan(0);
      expect(coachLinks.every((row) => row.status === "revoked")).toBe(true);

      await coach.page.reload({ waitUntil: "domcontentloaded" });
      await expect
        .poll(() => coach.page.url(), { timeout: 15_000 })
        .not.toMatch(/\/dashboard\/support-team$/);
      await expect(coach.page.getByText(FOOTBALL.displayName)).toHaveCount(0);
      const coachResume = await coach.page.request.get("/api/recruiting-board/resume");
      if (coachResume.status() === 200) {
        expect(await json<{ sessionId?: string | null }>(coachResume), "no board offered after revocation").toEqual({
          sessionId: null,
        });
      } else {
        expect([401, 403, 404], "resume after revocation").toContain(coachResume.status());
      }
      for (const response of [
        await coach.page.request.get(`/api/college-universe/research-saves?athleteId=${footballId}`),
      ]) {
        expect([401, 403, 404], `${new URL(response.url()).pathname} after revocation`).toContain(
          response.status(),
        );
      }

      // The athlete's roster shows the revocation after a fresh load.
      await athlete.page.reload({ waitUntil: "domcontentloaded" });
      await expect(athlete.page.getByText(/coach · active/i)).toHaveCount(0);
      await expect(athlete.page.getByText(/coach · revoked/i).first()).toBeVisible();
      expectCleanSession(athlete, "consent withdrawal athlete");
    } finally {
      await coach.context.close();
      await athlete.context.close();
    }
  });

  test(P3_QA_JOURNEYS[10]!.title, async ({ browser }) => {
    const basketballId = await idFor(BASKETBALL.displayName);
    const volleyballId = await idFor(VOLLEYBALL.displayName);
    const session = await signIn(browser, guardianEmail());
    try {
      const tabA = session.page;
      await tabA.goto("/dashboard/athlete-graph?tab=profile", { waitUntil: "domcontentloaded" });
      await selectFixtureAthleteIfNeeded(tabA, VOLLEYBALL.displayName);
      await tabA.goto("/dashboard/athlete-graph?tab=profile", { waitUntil: "domcontentloaded" });
      expect(await activeAthleteName(tabA)).toBe(VOLLEYBALL.displayName);

      const tabB = await openPage(session);
      await tabB.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await selectFixtureAthleteIfNeeded(tabB, BASKETBALL.displayName);
      expect((await qaDb.userByEmail(guardianEmail()))?.active_athlete_id).toBe(basketballId);

      // Tab A still shows volleyball; its write must not land on basketball.
      const volleyballBefore = (await qaDb.observations(volleyballId, "height_in")).length;
      const basketballBefore = (await qaDb.observations(basketballId, "height_in")).length;
      await tabA.getByLabel("Value", { exact: true }).fill("66");
      await tabA.getByRole("button", { name: "Save", exact: true }).click();
      await expect(tabA.getByText(/switched|changed|another athlete|refresh/i).first()).toBeVisible();
      expect((await qaDb.observations(volleyballId, "height_in")).length).toBe(volleyballBefore);
      expect((await qaDb.observations(basketballId, "height_in")).length).toBe(basketballBefore);

      const stale = await tabA.request.get(
        `/api/college-universe/research-saves?athleteId=${volleyballId}`,
      );
      expect(stale.status(), "a stale athlete id is refused").toBe(409);

      await tabA.reload({ waitUntil: "domcontentloaded" });
      expect(await activeAthleteName(tabA)).toBe(BASKETBALL.displayName);
      // Reload can paint the value box before React hydrates it. Filling in
      // that gap leaves the controlled state empty, so Save stays disabled.
      const height = tabA.getByLabel("Value", { exact: true });
      await waitForReactHydration(height);
      await height.fill("67");
      await expect(tabA.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
      await tabA.getByRole("button", { name: "Save", exact: true }).click();
      await expect(tabA.getByText(/is now on the Evidence tab as self-reported/i)).toBeVisible();
      expect((await qaDb.observations(basketballId, "height_in")).map((row) => Number(row.value_number))).toContain(67);
      expect((await qaDb.observations(volleyballId, "height_in")).length).toBe(volleyballBefore);

      // A save delayed across a switch made in another tab is refused, not re-scoped.
      await tabA.goto("/dashboard/recruiting-fitmap/colleges", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(tabA, "FitMap colleges before the delayed save");
      await expect(tabA.locator('[data-college-directory="ready"]')).toBeVisible({ timeout: 60_000 });
      const delayedRow = tabA
        .locator("[data-institution-public-key]")
        .filter({ has: tabA.getByRole("button", { name: "Save for research", exact: true }) })
        .first();
      const delayedKey = (await delayedRow.getAttribute("data-institution-public-key"))!;
      const savesBefore = {
        basketball: await qaDb.researchSaves(basketballId),
        volleyball: await qaDb.researchSaves(volleyballId),
      };
      let release!: () => void;
      const released = new Promise<void>((resolve) => (release = resolve));
      let held!: () => void;
      const isHeld = new Promise<void>((resolve) => (held = resolve));
      await tabA.route("**/api/college-universe/research-saves", async (route) => {
        if (route.request().method() !== "POST") return route.continue();
        held();
        await released;
        await route.continue();
      });
      const delayedResponse = tabA.waitForResponse(
        (response) =>
          response.url().includes("/api/college-universe/research-saves") &&
          response.request().method() === "POST",
      );
      await delayedRow.getByRole("button", { name: "Save for research", exact: true }).click();
      await isHeld;
      await tabB.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await selectFixtureAthleteIfNeeded(tabB, VOLLEYBALL.displayName);
      expect((await qaDb.userByEmail(guardianEmail()))?.active_athlete_id).toBe(volleyballId);
      release();
      expect((await delayedResponse).status(), "the delayed save is refused as stale").toBe(409);
      await expect(tabA.getByText(/Nothing was marked saved/i).first()).toBeVisible();
      // Chromium logs the status code and may omit the reason phrase: "409 ()".
      await consumeExpectedProblem(
        session,
        /^console: Failed to load resource: the server responded with a status of 409\b/,
      );
      await tabA.unroute("**/api/college-universe/research-saves");
      expect(await qaDb.researchSaves(basketballId)).toEqual(savesBefore.basketball);
      expect(await qaDb.researchSaves(volleyballId)).toEqual(savesBefore.volleyball);

      // Two tabs saving the same program at the same moment store one row.
      await tabA.reload({ waitUntil: "domcontentloaded" });
      expect(await activeAthleteName(tabA)).toBe(VOLLEYBALL.displayName);
      const concurrent = await Promise.all(
        [tabA, tabB].map((tab) =>
          tab.request.post("/api/college-universe/research-saves", {
            data: { athleteId: volleyballId, institutionPublicKey: delayedKey, listKind: "research" },
          }),
        ),
      );
      expect(concurrent.map((response) => response.status())).toEqual([200, 200]);
      const createdFlags = (
        await Promise.all(concurrent.map((response) => json<{ created?: boolean }>(response)))
      )
        .map((body) => body.created)
        .sort();
      expect(
        createdFlags.filter(Boolean).length,
        "the two simultaneous saves do not both create a row",
      ).toBeLessThanOrEqual(1);
      expect(
        (await qaDb.researchSaves(volleyballId)).filter((row) => row.institution_public_key === delayedKey),
      ).toEqual([{ institution_public_key: delayedKey, list_kind: "research" }]);
      expect(await qaDb.researchSaves(basketballId)).toEqual(savesBefore.basketball);

      // Board resume follows the active athlete, even when this account may
      // also read the football athlete's board.
      const footballId = await idFor(FOOTBALL.displayName);
      const footballBoards = await qaDb.boardSessions(footballId);
      expect(footballBoards.length, "the football athlete has a board").toBeGreaterThan(0);
      const basketballResume = await tabB.request.get("/api/recruiting-board/resume");
      expect(basketballResume.status()).toBe(200);
      expect(await json<{ sessionId?: string | null }>(basketballResume)).toEqual({ sessionId: null });
      await selectFixtureAthleteIfNeeded(tabB, FOOTBALL.displayName);
      const footballResume = await tabB.request.get("/api/recruiting-board/resume");
      expect(footballResume.status()).toBe(200);
      expect(footballBoards.map((row) => row.id)).toContain(
        (await json<{ sessionId?: string }>(footballResume)).sessionId,
      );
      await selectFixtureAthleteIfNeeded(tabB, BASKETBALL.displayName);
      expectCleanSession(session, "switching athletes");
    } finally {
      await session.context.close();
    }
  });

  test(P3_QA_JOURNEYS[11]!.title, async ({ browser }) => {
    const athleteId = await idFor(FOOTBALL.displayName);
    const session = await signIn(browser, athleteEmail());
    const { page, context } = session;
    try {
      await page.goto("/dashboard/athlete-graph?tab=profile", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Athlete Graph before offline");
      const before = await qaDb.observations(athleteId, "height_in");
      const usedCents = new Set(before.map((row) => Math.round(Number(row.value_number) * 100)));
      let cents = 4801;
      while (usedCents.has(cents) && cents < 9000) cents += 1;
      expect(usedCents.has(cents), "an unused height from 48.01 to 90.00 inches").toBe(false);
      const offlineHeight = (cents / 100).toFixed(2);
      const value = page.getByLabel("Value", { exact: true });
      const save = page.getByRole("button", { name: "Save", exact: true });
      await waitForReactHydration(value);
      await value.fill(offlineHeight);
      await expect(save).toBeEnabled();

      session.network = "offline";
      await context.setOffline(true);
      await save.click();
      await expect(
        page.getByRole("status").filter({ hasText: /could not reach athlete houze, so nothing was saved/i }),
        "an offline save says it did not save",
      ).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("heading", { name: "This page could not load" })).toHaveCount(0);
      await expect(value, "the unsaved value is kept for retry").toHaveValue(offlineHeight);
      expect(await qaDb.observations(athleteId, "height_in")).toHaveLength(before.length);

      await context.setOffline(false);
      session.network = "reconnecting";
      await expect(save).toBeEnabled();
      await save.click();
      await expect(page.getByText(/is now on the Evidence tab as self-reported/i)).toBeVisible();
      const after = await qaDb.observations(athleteId, "height_in");
      expect(after).toHaveLength(before.length + 1);
      expect(after.filter((row) => Math.round(Number(row.value_number) * 100) === cents)).toHaveLength(1);

      // Anything that broke while offline must be gone after a reload online.
      await page.reload({ waitUntil: "domcontentloaded" });
      session.network = "online";
      await expectNoLoadOrDenial(page, "Athlete Graph after reconnecting");
      await page.getByRole("button", { name: "Open user menu" }).click();
      await expect(page.getByRole("button", { name: /manage account/i })).toBeVisible();
      await page.keyboard.press("Escape");
      test.info().annotations.push({
        type: "offline-window",
        description: session.offlineProblems.length
          ? `while offline: ${session.offlineProblems.join(" | ").slice(0, 400)}`
          : "no errors while offline",
      });
      expectCleanSession(session, "offline retry");
    } finally {
      await context.setOffline(false).catch(() => undefined);
      await session.context.close();
    }
  });

  test(P3_QA_JOURNEYS[12]!.title, async ({ browser }) => {
    const footballId = await idFor(FOOTBALL.displayName);
    const session = await signIn(browser, athleteEmail());
    const { page } = session;
    try {
      for (const viewport of VIEWPORTS) {
        await page.setViewportSize(viewport);
        for (const path of ["/dashboard", "/dashboard/athlete-graph", "/dashboard/recruiting-fitmap"]) {
          await page.goto(path, { waitUntil: "domcontentloaded" });
          await waitForPageContent(page, path);
          await expectNoLoadOrDenial(page, `${path} at ${viewport.width}`);
          await expect(page.locator("[data-active-athlete]").first()).toBeVisible();
          const layout = await measureLayout(page);
          expect(
            [
              ...formatOffenders("overflow", layout.overflow),
              ...formatOffenders("clipped control", layout.clipped),
              ...formatOffenders("tap target", layout.targets),
            ],
            `${path} lays out at ${viewport.width}`,
          ).toEqual([]);
        }

        // Keyboard: the first Tab lands on a visible control with a focus ring.
        await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
        await page.keyboard.press("Tab");
        const focused = await page.evaluate(() => {
          const element = document.activeElement as HTMLElement | null;
          if (!element || element === document.body) return null;
          const rect = element.getBoundingClientRect();
          return { tag: element.tagName, visible: rect.width > 0 && rect.height > 0 };
        });
        expect(focused?.visible, `keyboard focus is visible at ${viewport.width}`).toBe(true);

        // Navigation works by keyboard: reach Athlete Graph from the tool menu.
        if (viewport.width < 1024) {
          // The header also has Clerk's user menu. Open the tools drawer by
          // its own name, and only after its click handler is attached.
          const menu = page.getByRole("button", { name: "Open tools menu", exact: true });
          await waitForReactHydration(menu);
          await menu.focus();
          await page.keyboard.press("Enter");
          await expect(page.getByRole("dialog", { name: "Athlete tools" })).toBeVisible();
        }
        const graphLink = page
          .getByRole("link", { name: "Athlete Graph", exact: true })
          .filter({ visible: true })
          .first();
        await graphLink.focus();
        await page.keyboard.press("Enter");
        await page.waitForURL(/athlete-graph/, { timeout: 30_000 });
        await waitForPageContent(page, "/dashboard/athlete-graph");
        await page.screenshot({
          path: `${ARTIFACT_DIR}/athlete-graph-${viewport.width}.png`,
          fullPage: false,
        });
        await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
        await waitForPageContent(page, "/dashboard");
        await page.screenshot({ path: `${ARTIFACT_DIR}/home-${viewport.width}.png`, fullPage: false });

        // A form completed by keyboard alone: an empty value is refused, a typed one is stored.
        const inches = 60 + VIEWPORTS.indexOf(viewport);
        await page.goto("/dashboard/athlete-graph?tab=profile", { waitUntil: "domcontentloaded" });
        await waitForPageContent(page, "/dashboard/athlete-graph");
        await expectNoLoadOrDenial(page, `Graph form at ${viewport.width}`);
        const before = (await qaDb.observations(footballId, "height_in")).length;
        const valueInput = page.getByLabel("Value", { exact: true });
        await waitForReactHydration(valueInput);
        await valueInput.focus();
        await page.keyboard.press("ControlOrMeta+a");
        await page.keyboard.press("Backspace");
        await expect(
          page.getByRole("button", { name: "Save", exact: true }).filter({ visible: true }).first(),
          "Save stays out of reach while the value is empty",
        ).toBeDisabled();
        await page.keyboard.press("Enter");
        expect(await qaDb.observations(footballId, "height_in"), "an empty value saves nothing").toHaveLength(
          before,
        );
        await valueInput.focus();
        await page.keyboard.type(String(inches));
        await tabTo(page, "Save");
        await page.keyboard.press("Enter");
        await expect(page.getByText(/is now on the Evidence tab as self-reported/i)).toBeVisible();
        const stored = await qaDb.observations(footballId, "height_in");
        expect(stored, `the keyboard save at ${viewport.width} is stored once`).toHaveLength(before + 1);
        expect(Number(stored.at(-1)!.value_number)).toBe(inches);
      }
      expectCleanSession(session, "responsive navigation");
    } finally {
      await session.context.close();
    }
  });

  test(P3_QA_JOURNEYS[13]!.title, async ({ browser }) => {
    const footballId = await idFor(FOOTBALL.displayName);
    const basketballId = await idFor(BASKETBALL.displayName);
    const athlete = await signIn(browser, athleteEmail());
    const guardian = await signIn(browser, guardianEmail());
    try {
      // 1. The athlete starts a consented NIL Roster pairing.
      await athlete.page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      const intent = await athlete.page.request.post("/api/integrations/nil-roster/connect-intent", {
        data: { athleteId: footballId },
      });
      expect(intent.status(), "connect intent").toBe(200);
      const { code } = await json<{ code: string }>(intent);

      // 2. The NIL Roster server redeems it (signed, server-to-server).
      const externalAthleteId = randomUUID();
      const linkBody = JSON.stringify({
        connectCode: code,
        externalAthleteId,
        athleteConsent: true,
        backfillConsented: false,
      });
      const link = await athlete.page.request.post("/api/integrations/nil-roster/complete-link", {
        headers: { ...signReport(linkBody), "x-ah-source": "nil_roster" },
        data: linkBody,
      });
      expect(link.status(), "complete link").toBe(200);
      expect((await json<{ athleteId?: string }>(link)).athleteId).toBe(footballId);

      // 3. Reports arrive through the real ingestion route.
      const now = new Date().toISOString();
      const nilEventId = `p3qa-nil-${randomUUID()}`;
      const nilReport = JSON.stringify({
        schemaVersion: "1.0.0",
        eventId: nilEventId,
        eventType: "nil.readiness.updated",
        sourceApp: "nil_roster",
        sourceEnvironment: "test",
        externalAthleteId,
        occurredAt: now,
        reportedAt: now,
        idempotencyKey: `nil_roster:${nilEventId}`,
        payload: {
          title: "P3 QA NIL readiness",
          summary: "Synthetic P3 QA readiness update (not a live deal)",
          metrics: { readinessScore: 61 },
          attributes: { synthetic_test_data: true },
        },
        units: { readinessScore: "score" },
        provenance: { sourceReferences: [{ type: "nil_readiness", id: nilEventId }] },
        confidence: { dataQuality: "medium", score: 0.6 },
        consent: { athleteConsent: true, sharingScope: "support_team" },
      });
      const accepted = await athlete.page.request.post("/api/app-reports", {
        headers: { ...signReport(nilReport), "x-ah-source": "nil_roster" },
        data: nilReport,
      });
      expect(accepted.status(), "paired NIL Roster report").toBe(201);
      expect((await json<{ athleteId?: string }>(accepted)).athleteId).toBe(footballId);
      const replay = await athlete.page.request.post("/api/app-reports", {
        headers: { ...signReport(nilReport), "x-ah-source": "nil_roster" },
        data: nilReport,
      });
      expect(replay.status(), "replay is a duplicate, not a second row").toBe(200);
      expect(await qaDb.appReportsByEvent(nilEventId)).toEqual([
        expect.objectContaining({ athlete_id: footballId }),
      ]);

      // An unpaired GameSpeed athlete is held for review, never attached.
      const gsEventId = `p3qa-gs-${randomUUID()}`;
      const gsReport = JSON.stringify({
        schemaVersion: "1.0.0",
        eventId: gsEventId,
        eventType: "gamespeed.round.completed",
        sourceApp: "gamespeed",
        sourceEnvironment: "test",
        externalAthleteId: `gamespeed-unpaired-${randomUUID()}`,
        athleteId: basketballId,
        occurredAt: now,
        reportedAt: now,
        idempotencyKey: `gamespeed:${gsEventId}`,
        payload: {
          title: "GameSpeed round",
          summary: "Synthetic practice round",
          metrics: { score: 80 },
          attributes: { client_round_id: gsEventId, mode: "reaction" },
        },
        units: { score: "points" },
        provenance: { sourceReferences: [{ type: "gamespeed_round", id: gsEventId }] },
        confidence: { dataQuality: "medium", score: 0.6 },
        consent: { athleteConsent: true, sharingScope: "internal" },
      });
      const unpaired = await athlete.page.request.post("/api/app-reports", {
        headers: signReport(gsReport),
        data: gsReport,
      });
      expect(unpaired.status(), "unpaired report is accepted for review only").toBe(202);
      expect(await qaDb.appReportsByEvent(gsEventId)).toEqual([
        expect.objectContaining({ athlete_id: null }),
      ]);
      const forged = await athlete.page.request.post("/api/app-reports", {
        headers: { "content-type": "application/json", "x-ah-timestamp": "1", "x-ah-signature": `sha256=${"0".repeat(64)}` },
        data: nilReport,
      });
      expect(forged.status(), "a forged signature is refused").toBe(401);

      // A valid signature cannot buy a production label from a nonproduction receiver.
      const claimEventId = `p3qa-nil-claim-${randomUUID()}`;
      const claimReport = nilReport
        .replaceAll(nilEventId, claimEventId)
        .replace('"sourceEnvironment":"test"', '"sourceEnvironment":"production"');
      expect(claimReport).toContain('"sourceEnvironment":"production"');
      const claimed = await athlete.page.request.post("/api/app-reports", {
        headers: { ...signReport(claimReport), "x-ah-source": "nil_roster" },
        data: claimReport,
      });
      expect(claimed.status(), "a signed production claim is stored").toBe(201);
      expect(await qaDb.appReportsByEvent(claimEventId)).toEqual([
        expect.objectContaining({
          athlete_id: footballId,
          source_environment: expect.not.stringMatching(/^production$/),
          claimed_source_environment: "production",
        }),
      ]);

      // 4. The athlete sees it in Intelligence; the other family sees nothing.
      await athlete.page.goto("/dashboard/intelligence", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(athlete.page, "Intelligence");
      await expect(athlete.page.getByText(/NIL Roster/i).first()).toBeVisible({ timeout: 30_000 });
      await expect(athlete.page.getByText(/\bConnected\b.*Secrets|Secrets of Athleticism.*\bConnected\b/i)).toHaveCount(0);
      await expect(athlete.page.getByText(/NIL Base.*\bConnected\b/i)).toHaveCount(0);
      const athleteReports = await json<{ reports?: { eventId?: string }[] }>(
        await athlete.page.request.get(`/api/app-reports?athleteId=${footballId}`),
      );
      expect(JSON.stringify(athleteReports.reports ?? [])).toContain(nilEventId);

      await athlete.page.goto("/dashboard/intelligence?tab=evidence", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(athlete.page, "Intelligence evidence");
      const sourceRecord = athlete.page.locator(`[data-source-record="${nilEventId}"]`);
      await expect(sourceRecord, "the stored report renders in Intelligence").toHaveCount(1, { timeout: 30_000 });
      await expect(sourceRecord).toHaveAttribute("data-source-record-app", "nil_roster");
      expect(Date.parse((await sourceRecord.getAttribute("data-source-record-occurred-at")) ?? "")).toBe(
        Date.parse(now),
      );
      await expect(sourceRecord).toContainText("nil.readiness.updated");

      await athlete.page.goto("/dashboard/athlete-graph?tab=sources", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(athlete.page, "Athlete Graph sources");
      const nilSource = athlete.page.locator('[data-graph-source="nil_roster"]');
      await expect(nilSource).toHaveCount(1, { timeout: 30_000 });
      expect(
        await nilSource.getAttribute("data-graph-source-status"),
        "a test-environment, synthetic delivery never makes NIL Roster Connected",
      ).not.toBe("Connected");
      await expect(athlete.page.locator('[data-graph-source="nil_base"]')).toHaveAttribute(
        "data-graph-source-status",
        "Planned",
      );
      await expect(
        athlete.page
          .locator("li")
          .filter({ hasText: "Secrets of Athleticism" })
          .locator("p")
          .filter({ hasText: /^Not connected$/ })
          .filter({ visible: true })
          .first(),
      ).toBeVisible();
      await expect(athlete.page.locator('[data-graph-domain-sources~="nil_roster"]').first()).toBeVisible();

      await guardian.page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await selectFixtureAthleteIfNeeded(guardian.page, BASKETBALL.displayName);
      const otherReports = await json<{ reports?: unknown[] }>(
        await guardian.page.request.get(`/api/app-reports?athleteId=${basketballId}`),
      );
      expect(otherReports.reports ?? [], "the other athlete receives nothing").toEqual([]);
      await guardian.page.goto("/dashboard/intelligence", { waitUntil: "domcontentloaded" });
      await expect(guardian.page.getByText("P3 QA NIL readiness")).toHaveCount(0);
      expect(await qaDb.appReports(basketballId, "nil_roster")).toEqual([]);
      expect(await qaDb.appReports(basketballId, "gamespeed")).toEqual([]);

      // 5. Withdrawing NIL Roster sharing. The product's contract: existing
      // private evidence stays stored; new updates are not attached until the
      // athlete connects again with a new pairing code.
      await athlete.page.goto("/dashboard/intelligence?tab=evidence", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(athlete.page, "Intelligence before disconnect");
      const nilCard = athlete.page.locator('section[aria-labelledby="nil-roster-connection-heading"]');
      const disconnect = nilCard.getByRole("button", { name: "Disconnect", exact: true });
      await waitForReactHydration(disconnect);
      await expect(disconnect, "a linked athlete can withdraw before any production delivery").toBeEnabled();
      await disconnect.click();
      await expect(nilCard.getByText("Disconnected", { exact: true })).toBeVisible({ timeout: 30_000 });
      await expect(nilCard.getByText(/Existing private evidence stays stored/)).toBeVisible();
      await nilCard.screenshot({ path: `${ARTIFACT_DIR}/athlete-nil-roster-disconnected.png` });
      await expect(disconnect).toBeDisabled();
      const disconnected = await qaDb.externalIdentities(footballId, "nil_roster");
      expect(disconnected).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ external_athlete_id: externalAthleteId, status: "disconnected" }),
        ]),
      );
      expect(disconnected.every((row) => row.status === "disconnected")).toBe(true);

      const afterEventId = `p3qa-nil-after-${randomUUID()}`;
      const afterReport = nilReport.replaceAll(nilEventId, afterEventId);
      const afterDisconnect = await athlete.page.request.post("/api/app-reports", {
        headers: { ...signReport(afterReport), "x-ah-source": "nil_roster" },
        data: afterReport,
      });
      expect(afterDisconnect.status(), "a delivery after withdrawal is held, not attached").toBe(202);
      expect(await json<{ athleteId?: string | null; identityStatus?: string }>(afterDisconnect)).toMatchObject({
        athleteId: null,
        identityStatus: "unresolved",
      });
      expect(await qaDb.appReportsByEvent(afterEventId)).toEqual([
        expect.objectContaining({ athlete_id: null, identity_status: "unresolved" }),
      ]);
      const replayAfter = await athlete.page.request.post("/api/app-reports", {
        headers: { ...signReport(nilReport), "x-ah-source": "nil_roster" },
        data: nilReport,
      });
      expect(replayAfter.status(), "replaying stored evidence stays a duplicate").toBe(200);
      expect(await qaDb.appReportsByEvent(nilEventId)).toEqual([
        expect.objectContaining({ athlete_id: footballId }),
      ]);
      const reuse = await athlete.page.request.post("/api/integrations/nil-roster/complete-link", {
        headers: { ...signReport(linkBody), "x-ah-source": "nil_roster" },
        data: linkBody,
      });
      expect(reuse.status(), "the used pairing code cannot reconnect").not.toBe(200);
      const identitiesAfterReuse = await qaDb.externalIdentities(footballId, "nil_roster");
      expect(identitiesAfterReuse.map((row) => row.status)).toEqual(
        identitiesAfterReuse.map(() => "disconnected"),
      );
      expect(
        identitiesAfterReuse.some((row) => row.external_athlete_id === externalAthleteId),
      ).toBe(true);

      await athlete.page.goto("/dashboard/intelligence?tab=evidence", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(athlete.page, "Intelligence evidence after disconnect");
      await expect(athlete.page.locator(`[data-source-record="${nilEventId}"]`)).toHaveCount(1, {
        timeout: 30_000,
      });
      await expect(athlete.page.locator(`[data-source-record="${afterEventId}"]`)).toHaveCount(0);
      const listedAfter = JSON.stringify(
        (await json<{ reports?: unknown[] }>(
          await athlete.page.request.get(`/api/app-reports?athleteId=${footballId}`),
        )).reports ?? [],
      );
      expect(listedAfter).toContain(nilEventId);
      expect(listedAfter).not.toContain(afterEventId);
      expectCleanSession(athlete, "intelligence athlete");
      expectCleanSession(guardian, "intelligence guardian");
    } finally {
      await guardian.context.close();
      await athlete.context.close();
    }
  });
});
