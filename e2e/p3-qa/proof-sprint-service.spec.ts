/**
 * Proof Sprint offline-revenue service journey on a hosted Preview.
 *
 * Three isolated synthetic families, one coach, and one operator walk the
 * whole service: free scan, account, guardian authorization, profile, Athlete
 * Graph, FitMap shortlist, operator review, an in-person payment recorded by
 * the operator, the six deliverables, the 20-minute review, delivery, and a
 * return visit. Family A is a paid youth case delivered end to end. Family B
 * pays a deposit, has an entry corrected, pays the balance, and is refunded.
 * Family C is a complimentary team case that never takes a payment.
 *
 * Every write goes through the UI or the route the UI calls, and every result
 * is read back from the P3 QA database (read-only probe). There is no online
 * checkout to test, so the spec proves there is none: no checkout links, no
 * card fields, and payment writes refused for anyone but the operator.
 *
 * Identities and the run label come from the hosted env file. A run resumes
 * the label's existing records: every step reads the stored case first, skips
 * work already recorded, and asserts the stored result instead. Operator
 * metrics are recomputed from every case row in the database, not from a
 * baseline. Two cases from an earlier label (PS_RACE_RUN_LABEL) take
 * simultaneous payment submissions to prove a receipt counts once.
 */
import { randomUUID } from "node:crypto";
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
  type Request,
} from "@playwright/test";
import {
  acceptSupportInvite,
  completeSetupIfOffered,
  createSupportInvite,
  expectNoLoadOrDenial,
  waitForReactHydration,
  type SetupFixture,
} from "../helpers/authenticated-acceptance";
import { createFreshAuthenticatedContextForExistingUser } from "../helpers/fresh-authenticated-context";
import { formatOffenders, measureLayout } from "../helpers/measure-layout";
import * as qaDb from "../helpers/p3-qa-db";
import { installVercelProtectionBypass } from "../helpers/vercel-protection-bypass";
import { p3QaBaseUrlFailure } from "../../src/lib/ops/p3-qa-fixtures";
import {
  buildRecruitingBoardPayload,
  RECRUITING_INTAKE_DEFAULTS,
} from "../../src/lib/recruiting-board/intake-wizard";

const ARTIFACT_DIR = process.env.P3_QA_ARTIFACT_DIR?.trim() || "test-results/proof-sprint-artifacts";
const QUEUE = "/dashboard/proof-sprint-cases";
const LEDGER_DOWNLOADS = ["/dashboard/proof-sprint-cases/ledger", "/api/operator/proof-sprint-ledger"] as const;

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required for the Proof Sprint service journey.`);
  return value;
}

const RUN = (process.env.PS_RUN_LABEL?.trim() || "Kilo").replace(/[^A-Za-z]/g, "");
const REF = RUN.toUpperCase();

type AgeBand = "ages_13_17" | "ages_18_plus";

type Family = {
  key: "A" | "B" | "C";
  email: () => string;
  displayName: string;
  setup: SetupFixture;
  /** The band the operator checks in person; the class year alone cannot prove it. */
  ageBand: AgeBand;
};

const FAMILY_A: Family = {
  key: "A",
  email: () => required("PS_FAMILY_A_GUARDIAN_EMAIL"),
  displayName: `PS Alpha Rivers ${RUN}`,
  setup: { code: "football", position: "WR", relationship: "parent_or_guardian", classification: "high_school" },
  ageBand: "ages_13_17",
};
const FAMILY_B: Family = {
  key: "B",
  email: () => required("PS_FAMILY_B_ATHLETE_EMAIL"),
  displayName: `PS Bravo Stone ${RUN}`,
  setup: { code: "football", position: "CB", relationship: "athlete_self", classification: "adult" },
  ageBand: "ages_18_plus",
};
const FAMILY_C: Family = {
  key: "C",
  email: () => required("PS_FAMILY_C_ATHLETE_EMAIL"),
  displayName: `PS Charlie Lane ${RUN}`,
  setup: { code: "football", position: "LB", relationship: "athlete_self", classification: "adult" },
  ageBand: "ages_18_plus",
};
const coachEmail = () => required("PS_COACH_EMAIL");
const operatorEmail = () => required("PS_OPERATOR_EMAIL");

const RACE_RUN = (process.env.PS_RACE_RUN_LABEL?.trim() || "Kilo").replace(/[^A-Za-z]/g, "");
const RACE_CASES: Array<{ displayName: string; ageBand: AgeBand }> = [
  { displayName: `PS Alpha Rivers ${RACE_RUN}`, ageBand: "ages_13_17" },
  { displayName: `PS Bravo Stone ${RACE_RUN}`, ageBand: "ages_18_plus" },
];

/** Shared across the serial tests below. */
const ids: Record<Family["key"], string> = { A: "", B: "", C: "" };
const boards: Record<Family["key"], string> = { A: "", B: "", C: "" };
let capturedPaymentAction: { url: string; actionId: string; body: string } | null = null;
/** The refusal and replay checks run once per run, on whichever paid case still has a balance. */
let paymentGuardsProved = false;

type CaseState = {
  accessPath: string;
  intakeCompletedAt: string | null;
  consentCompletedAt: string | null;
  eligibility: {
    basis: string;
    confirmedAt: string;
    intakeCompletedAt: string;
    consentCompletedAt: string;
    ageBand?: AgeBand;
    ageCheckedAt?: string;
  } | null;
  appointment: { scheduledFor: string; locationLabel: string } | null;
  appointmentHistory: unknown[];
  payments: Array<{
    id: string;
    kind: "payment" | "refund" | "void";
    amountCents: number;
    reference: string | null;
    method: string | null;
    voidsEntryId: string | null;
    recordedAt: string;
    recordedBy: string;
  }>;
  operatorAcceptedAt: string | null;
  clockStartedAt: string | null;
  dueAt: string | null;
  approvals: Record<string, { approvedAt: string | null; evidence?: { sourceLabel: string } | null }>;
  reviewScheduling: { status: string; reviewAt?: string | null; completedAt?: string | null };
  deliveredAt: string | null;
  deliveryAcknowledgement: { acknowledgedAt: string | null };
  taskCompletion: Record<string, unknown>;
  priceCents: number;
};

function voidedIds(state: CaseState): Set<string> {
  return new Set(state.payments.filter((item) => item.kind === "void").map((item) => item.voidsEntryId ?? ""));
}

function activeEntry(state: CaseState, reference: string): CaseState["payments"][number] | undefined {
  const voided = voidedIds(state);
  return state.payments.find((item) => item.kind !== "void" && !voided.has(item.id) && item.reference === reference);
}

function anyEntry(state: CaseState, reference: string): CaseState["payments"][number] | undefined {
  return state.payments.find((item) => item.reference === reference);
}

async function caseFor(athleteId: string): Promise<{ row: qaDb.ProofSprintCaseRow; state: CaseState } | null> {
  const rows = await qaDb.proofSprintCases(athleteId);
  expect(rows.length, "at most one Proof Sprint case per athlete").toBeLessThanOrEqual(1);
  const row = rows[0];
  if (!row) return null;
  return { row, state: row.metadata.launchFulfillment as unknown as CaseState };
}

async function stateFor(athleteId: string): Promise<CaseState> {
  const found = await caseFor(athleteId);
  expect(found, "the case row exists").not.toBeNull();
  return found!.state;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function ms(value: string | Date | null | undefined): number {
  return value ? new Date(value).getTime() : Number.NaN;
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function localInput(offsetMinutes: number): string {
  const date = new Date(Date.now() + offsetMinutes * 60_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

type Session = { context: BrowserContext; page: Page; problems: string[] };

function watch(page: Page, problems: string[]): void {
  const origin = new URL(process.env.PLAYWRIGHT_BASE_URL!).origin;
  page.on("pageerror", (error) =>
    problems.push(`pageerror at ${new URL(page.url()).pathname}: ${error.message.slice(0, 200)}`),
  );
  page.on("response", (response) => {
    if (response.status() >= 500 && response.url().startsWith(origin)) {
      problems.push(`http ${response.status()}: ${new URL(response.url()).pathname}`);
    }
  });
}

/** An access redirect can supersede the navigation itself; callers assert where the page lands. */
async function gotoMayRedirect(page: Page, path: string): Promise<void> {
  await page.goto(path, { waitUntil: "domcontentloaded" }).catch((error: Error) => {
    if (!/ERR_ABORTED/.test(error.message)) throw error;
  });
}

async function signIn(browser: Browser, email: string): Promise<Session> {
  const { context, page } = await createFreshAuthenticatedContextForExistingUser(browser, email);
  const problems: string[] = [];
  watch(page, problems);
  return { context, page, problems };
}

async function publicSession(browser: Browser): Promise<Session> {
  const context = await browser.newContext({ baseURL: process.env.PLAYWRIGHT_BASE_URL });
  await installVercelProtectionBypass(context);
  const page = await context.newPage();
  const problems: string[] = [];
  watch(page, problems);
  return { context, page, problems };
}

/** A close stuck behind an in-flight route handler must not consume the test budget. */
async function close(session: Session): Promise<void> {
  await Promise.race([
    session.context.close().catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, 20_000)),
  ]);
}

function expectClean(session: Session, label: string): void {
  expect(session.problems, `${label}: no page errors or 5xx`).toEqual([]);
}

/** No online payment surface: no checkout or processor links, frames, scripts, or card fields. */
async function expectNoCheckout(page: Page, label: string): Promise<void> {
  await expect(
    page.locator(
      [
        'a[href*="stripe" i]',
        'a[href*="checkout" i]:not([href^="mailto:"])',
        'a[href*="paypal" i]',
        'a[href*="square.link" i]',
        'form[action*="stripe" i]',
        'form[action*="checkout" i]',
        'iframe[src*="stripe" i]',
        'script[src*="js.stripe.com"]',
        'input[autocomplete^="cc-"]',
        'input[name*="card" i]',
        'input[name*="cvv" i]',
        'input[name*="routing" i]',
      ].join(", "),
    ),
    `${label} has no checkout, processor, or card field`,
  ).toHaveCount(0);
  await expect(
    page.getByText(/\b(buy now|pay now|pay online|proceed to checkout|complete (your )?purchase|enter (your )?card)\b/i),
    `${label} has no online-payment call to action`,
  ).toHaveCount(0);
}

/** Overflow and clipping must be zero. A small control counts unless its own label is a 44px target. */
async function expectMobileLayout(page: Page, label: string): Promise<void> {
  const layout = await measureLayout(page);
  expect(
    [...formatOffenders("overflow", layout.overflow), ...formatOffenders("clipped control", layout.clipped)],
    `${label} lays out at ${page.viewportSize()?.width}px`,
  ).toEqual([]);
  const smallTargets = await page.evaluate(() => {
    const out: string[] = [];
    for (const el of Array.from(
      document.querySelectorAll<HTMLElement>("main a[href], main button, main select, main input:not([type=hidden]), main textarea, main summary"),
    )) {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const box = el.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) continue;
      if (style.display === "inline" && el.tagName === "A") continue;
      if (box.height >= 43.5) continue;
      const label = el.closest("label");
      if (label && label.getBoundingClientRect().height >= 43.5) continue;
      out.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 40)}" ${Math.round(box.height)}px`);
    }
    return out;
  });
  expect(smallTargets, `${label} tap targets at ${page.viewportSize()?.width}px`).toEqual([]);
}

/**
 * A support member is sent to Setup until they accept the notices themselves. The redirect can
 * land after the page load, so the saved acknowledgement decides, not the URL at load time.
 */
async function ensureCoachNotices(page: Page): Promise<void> {
  const coachUser = await qaDb.userByEmail(coachEmail());
  expect(coachUser, "the coach account exists").not.toBeNull();
  if ((await qaDb.currentConsentTimes(coachUser!.id)).length > 0) return;
  await gotoMayRedirect(page, "/dashboard/setup");
  const form = page.locator('[data-testid="canonical-setup-form"]');
  await waitForReactHydration(form);
  await expect(form).toHaveAttribute("data-mode", "consent_update");
  await expect(form.getByLabel(/^Athlete name/), "a coach is offered notices, not intake").toHaveCount(0);
  await form.getByRole("checkbox", { name: "I acknowledge the Privacy and Terms notices" }).check();
  await page.getByRole("button", { name: /accept updated notices/i }).click();
  await expect
    .poll(async () => (await qaDb.currentConsentTimes(coachUser!.id)).length, { timeout: 60_000 })
    .toBeGreaterThan(0);
}

async function ensureAthlete(session: Session, family: Family): Promise<string> {
  const { page } = session;
  await gotoMayRedirect(page, "/dashboard");
  const onSetup = await page
    .waitForURL(/\/dashboard\/setup/, { timeout: 20_000 })
    .then(() => true)
    .catch(() => false);
  if (onSetup) {
    const done = await completeSetupIfOffered(page, family.displayName, family.setup);
    expect(done, `${family.key} completed Setup`).toBe(true);
  }
  const rows = await qaDb.athletesByName(family.displayName);
  expect(rows, `exactly one athlete named ${family.displayName}`).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    primary_sport: "football",
    position_code: family.setup.position,
    classification: family.setup.classification,
  });
  return rows[0]!.id;
}

async function buildBoard(page: Page, position: string): Promise<string> {
  const build = await page.request.post("/api/recruiting-board/build", {
    data: buildRecruitingBoardPayload({
      ...RECRUITING_INTAKE_DEFAULTS,
      position,
      gradYear: String(new Date().getUTCFullYear() + 1),
      desiredLevels: ["college_fbs", "college_fcs", "college_d2"],
      statesRegions: ["CA", "TX"],
      academicGpaOptional: "3.5+",
      urgency: "medium",
    }),
    headers: { Accept: "application/json" },
  });
  expect(build.status(), "authenticated board build").toBe(202);
  const built = (await build.json()) as { sessionId?: string; authenticatedOwner?: boolean };
  expect(built.authenticatedOwner).toBe(true);
  const sessionId = String(built.sessionId);
  await expect
    .poll(
      async () => {
        const response = await page.request.post(
          `/api/recruiting-board/${encodeURIComponent(sessionId)}/build-status`,
          { headers: { Accept: "application/json" } },
        );
        if (response.status() !== 200) return `http ${response.status()}`;
        const body = (await response.json().catch(() => ({}))) as {
          status?: string;
          package?: { best25Targets?: unknown[]; pathwaySummary?: { eligibilityNote?: string } };
        };
        if (body.status === "failed") return "failed";
        if (body.package?.best25Targets?.length) {
          expect(body.package.pathwaySummary?.eligibilityNote ?? "").toMatch(/verified football program/i);
          return "ready";
        }
        return body.status ?? "pending";
      },
      { timeout: 170_000, intervals: [2_000, 5_000] },
    )
    .toBe("ready");
  return sessionId;
}

/** The first saved scan is the intake record; a resumed run reuses it rather than adding a newer one. */
async function ensureBoard(page: Page, athleteId: string, position: string): Promise<string> {
  const existing = await qaDb.firstBoardSession(athleteId);
  if (existing) {
    const response = await page.request.get(`/api/recruiting-board/${encodeURIComponent(existing.id)}`, {
      headers: { Accept: "application/json" },
    });
    expect(response.status(), "the saved scan is readable by its owner").toBe(200);
    return existing.id;
  }
  const sessionId = await buildBoard(page, position);
  expect((await qaDb.firstBoardSession(athleteId))?.id, "the scan is saved to this athlete").toBe(sessionId);
  return sessionId;
}

async function saveHeight(page: Page, athleteId: string, inches: string): Promise<void> {
  const saved = await qaDb.observations(athleteId, "height_in");
  if (saved.some((row) => Number(row.value_number) === Number(inches))) {
    await page.goto("/dashboard/athlete-graph", { waitUntil: "domcontentloaded" });
    await expectNoLoadOrDenial(page, "Athlete Graph with a saved measurement");
    return;
  }
  await page.goto("/dashboard/athlete-graph?tab=profile", { waitUntil: "domcontentloaded" });
  await expectNoLoadOrDenial(page, "Athlete Graph profile");
  await expect(page.getByLabel("Field", { exact: true })).toHaveValue("height_in");
  const value = page.getByLabel("Value", { exact: true });
  const save = page.getByRole("button", { name: "Save", exact: true });
  await waitForReactHydration(value);
  // Save stays disabled until React holds the value; a re-render after load can drop an early fill.
  await expect(async () => {
    await value.fill(inches);
    await expect(save).toBeEnabled({ timeout: 3_000 });
  }).toPass({ timeout: 30_000 });
  await save.click();
  await expect(page.getByText(/is now on the Evidence tab as self-reported/i)).toBeVisible();
  const rows = await qaDb.observations(athleteId, "height_in");
  expect(rows.map((row) => Number(row.value_number))).toContain(Number(inches));
}

async function operatorSession(browser: Browser): Promise<Session> {
  const session = await signIn(browser, operatorEmail());
  const { page } = session;
  await gotoMayRedirect(page, QUEUE);
  await page.waitForURL(/\/dashboard\/proof-sprint-cases\/unlock/, { timeout: 30_000 });
  await page.getByLabel("Operator credential").fill(required("PS_OPERATOR_ACCESS_TOKEN"));
  await page.getByRole("button", { name: "Unlock operator board" }).click();
  await page.waitForURL((url) => url.pathname === QUEUE, { timeout: 30_000 });
  await expect(page.getByRole("heading", { level: 1, name: /cases$/ })).toBeVisible();
  return session;
}

async function reloadQueue(page: Page): Promise<void> {
  await page.goto(QUEUE, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { level: 1, name: /cases$/ })).toBeVisible();
}

function caseCard(page: Page, athleteId: string): Locator {
  return page.locator(`[data-athlete-id="${athleteId}"]`);
}

/** Click, then wait for the database to show the change or the card to show a refusal. */
async function act(
  page: Page,
  scope: Locator,
  label: string,
  click: () => Promise<void>,
  done: () => Promise<boolean>,
): Promise<void> {
  await click();
  await expect
    .poll(
      async () => {
        const alerts = scope.getByRole("alert");
        if (await alerts.count()) {
          const text = ((await alerts.first().textContent()) ?? "").trim();
          if (text) return `refused: ${text}`;
        }
        return (await done()) ? "done" : "waiting";
      },
      { timeout: 45_000, intervals: [500, 1_000, 2_000], message: label },
    )
    .toBe("done");
  await reloadQueue(page);
}

/** Click, expect a refusal matching `pattern`, and prove the stored case did not change. */
async function expectRefusal(
  page: Page,
  scope: Locator,
  athleteId: string,
  label: string,
  click: () => Promise<void>,
  pattern: RegExp,
): Promise<void> {
  const before = (await caseFor(athleteId))?.row.updated_at.getTime();
  await click();
  await expect(scope.getByRole("alert").filter({ hasText: pattern }).first(), label).toBeVisible({
    timeout: 30_000,
  });
  expect((await caseFor(athleteId))?.row.updated_at.getTime(), `${label}: nothing was written`).toBe(before);
  await reloadQueue(page);
}

async function openCase(
  page: Page,
  family: Family,
  path: "commercial_reservation" | "complimentary_team",
  note: string,
): Promise<void> {
  const open = page.locator('[data-operator-action="open-case"]');
  const search = open.getByLabel("Find athlete by name");
  await waitForReactHydration(search);
  await search.fill(family.displayName);
  await open.getByRole("button", { name: "Search", exact: true }).click();
  const radio = open.getByRole("radio", { name: new RegExp(`^${escapeRegex(family.displayName)} ·`) });
  await expect(radio, `search finds ${family.displayName}`).toHaveCount(1);
  await radio.check();
  await open
    .getByRole("radio", {
      name: path === "commercial_reservation" ? /Reserved service, paid in person/ : /Complimentary team case/,
    })
    .check();
  await open
    .getByRole("textbox", {
      name: path === "complimentary_team" ? "Approved cohort" : "How the reservation was requested",
    })
    .fill(note);
  await act(
    page,
    open,
    `open ${family.key} case`,
    () => open.getByRole("button", { name: "Open case", exact: true }).click(),
    async () => Boolean(await caseFor(ids[family.key])),
  );
}

const AGE_LABEL: Record<AgeBand | "under_13", RegExp> = {
  under_13: /^Under 13/,
  ages_13_17: /^13 to 17/,
  ages_18_plus: /^18 or older/,
};

function eligibilityForm(page: Page, athleteId: string): Locator {
  return caseCard(page, athleteId).locator('[data-operator-action="confirm-eligibility"]');
}

async function fillEligibility(form: Locator, band: AgeBand | "under_13"): Promise<void> {
  await waitForReactHydration(form);
  await form.getByRole("radio", { name: AGE_LABEL[band] }).check();
  await form.getByRole("checkbox").check();
}

/**
 * Records eligibility with the age band checked in person. An under-13 entry
 * is tried first and must be refused with nothing written. A case confirmed
 * before the age check existed gets only the age check; its saved intake,
 * consent, and clock times must not move.
 */
async function confirmEligibility(page: Page, athleteId: string, band: AgeBand): Promise<void> {
  const before = await stateFor(athleteId);
  if (before.eligibility?.ageBand && before.eligibility.ageCheckedAt) {
    expect(before.eligibility.ageBand, "the stored age check").toBe(band);
    await expect(eligibilityForm(page, athleteId)).toHaveCount(0);
    return;
  }
  const form = eligibilityForm(page, athleteId);
  await fillEligibility(form, "under_13");
  await expectRefusal(page, form, athleteId, "an under-13 athlete is refused", () =>
    form.getByRole("button", { name: /Confirm eligibility|Record age check/ }).click(),
  /not available for athletes under 13/);

  const again = eligibilityForm(page, athleteId);
  await fillEligibility(again, band);
  await act(
    page,
    again,
    before.eligibility ? "record the age check" : "confirm eligibility",
    () => again.getByRole("button", { name: before.eligibility ? "Record age check" : "Confirm eligibility" }).click(),
    async () => Boolean((await stateFor(athleteId)).eligibility?.ageCheckedAt),
  );
  const after = await stateFor(athleteId);
  expect(after.eligibility?.ageBand).toBe(band);
  if (band === "ages_13_17") expect(after.eligibility?.basis, "13 to 17 goes through a guardian").toBe("guardian_for_youth");
  if (before.eligibility) {
    expect(after.eligibility?.confirmedAt, "the original confirmation is kept").toBe(before.eligibility.confirmedAt);
    expect(after.intakeCompletedAt).toBe(before.intakeCompletedAt);
    expect(after.consentCompletedAt).toBe(before.consentCompletedAt);
    expect(after.clockStartedAt, "adding the age check does not move the clock").toBe(before.clockStartedAt);
    expect(after.dueAt).toBe(before.dueAt);
  }
}

async function reserveAppointment(page: Page, athleteId: string, offsetMinutes: number, where: string): Promise<void> {
  const form = caseCard(page, athleteId).locator('[data-operator-action="reserve-appointment"]');
  await waitForReactHydration(form);
  const before = (await stateFor(athleteId)).appointment?.scheduledFor ?? null;
  await form.getByLabel("Date and time").fill(localInput(offsetMinutes));
  await form.getByLabel(/^Where/).fill(where);
  await act(
    page,
    form,
    "reserve appointment",
    () => form.getByRole("button", { name: /Reserve appointment|Move appointment/ }).click(),
    async () => {
      const appointment = (await stateFor(athleteId)).appointment;
      return Boolean(appointment && appointment.scheduledFor !== before);
    },
  );
}

type PaymentInput = { amount: string; method: string; reference: string; note?: string };

async function fillPayment(form: Locator, input: PaymentInput): Promise<void> {
  await waitForReactHydration(form);
  await form.getByLabel("Amount collected (USD)").fill(input.amount);
  await form.getByLabel("Date collected").fill(todayUtc());
  await form.getByLabel("How it was collected").selectOption({ label: input.method });
  await form.getByLabel("Your receipt or reference number").fill(input.reference);
  await form.getByLabel("Note (optional)").fill(input.note ?? "");
  await form.getByRole("checkbox", { name: /personally confirmed this money was collected/ }).setChecked(true);
}

function paymentForm(page: Page, athleteId: string): Locator {
  return caseCard(page, athleteId).locator('[data-operator-action="record-offline-payment"]');
}

async function recordPayment(page: Page, athleteId: string, input: PaymentInput): Promise<void> {
  const form = paymentForm(page, athleteId);
  const before = (await stateFor(athleteId)).payments.length;
  await fillPayment(form, input);
  await act(
    page,
    form,
    `record payment ${input.reference}`,
    () => form.getByRole("button", { name: "Record in-person payment" }).click(),
    async () => (await stateFor(athleteId)).payments.length === before + 1,
  );
}

function balanceCents(state: CaseState): number {
  const voided = voidedIds(state);
  const active = state.payments.filter((item) => item.kind !== "void" && !voided.has(item.id));
  const sum = (kind: "payment" | "refund") =>
    active.filter((item) => item.kind === kind).reduce((total, item) => total + item.amountCents, 0);
  return state.priceCents - (sum("payment") - sum("refund"));
}

/**
 * Race receipts are synthetic. When a race case runs low, the operator voids the oldest ones through
 * the correction form, so they stay in the ledger marked voided and the race can repeat.
 */
async function keepRaceBalance(page: Page, athleteId: string, minimumCents: number): Promise<void> {
  for (;;) {
    const state = await stateFor(athleteId);
    if (balanceCents(state) >= minimumCents) return;
    const voided = voidedIds(state);
    const oldest = state.payments.find(
      (item) => item.kind === "payment" && !voided.has(item.id) && item.reference?.startsWith("PS-RACE-"),
    );
    expect(oldest, "only synthetic race receipts are voided to restore the balance").toBeTruthy();
    const card = caseCard(page, athleteId);
    // The entry's "Recorded …" line follows the reference directly in the element text.
    const exact = new RegExp(`ref ${oldest!.reference!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*Recorded`);
    await card.locator('[data-ledger-entry="payment"]').filter({ hasText: exact })
      .getByRole("button", { name: "Correct this entry" }).click();
    const voidForm = card.locator('[data-operator-action="void-entry"]');
    await voidForm.getByLabel("Why this entry is wrong").fill("Synthetic race-test receipt, not a collection.");
    const count = state.payments.length;
    await act(page, voidForm, `void race receipt ${oldest!.reference}`,
      () => voidForm.getByRole("button", { name: "Void entry" }).click(),
      async () => (await stateFor(athleteId)).payments.length === count + 1);
  }
}

async function accept(page: Page, athleteId: string, commercial: boolean): Promise<void> {
  const scope = caseCard(page, athleteId).locator('[data-operator-action="accept"]');
  const button = scope.getByRole("button", {
    name: commercial ? "Accept into capacity" : "Accept complimentary case",
  });
  await waitForReactHydration(button);
  await act(page, scope, "accept into capacity", () => button.click(), async () =>
    Boolean((await stateFor(athleteId)).operatorAcceptedAt),
  );
}

const DELIVERABLE_OPTION: Record<string, string> = {
  athleteGraph: "Athlete Graph",
  fitmap: "FitMap",
  plan: "14-day plan",
  checklist: "Checklist",
  parentSummary: "Parent summary",
  review: "20-minute review",
};

function approvalForm(page: Page, athleteId: string): Locator {
  return caseCard(page, athleteId).locator('[data-operator-action="approve-with-evidence"]');
}

async function fillApproval(form: Locator, key: string, source: string, statement: string): Promise<void> {
  await waitForReactHydration(form);
  await form.getByLabel("Deliverable").selectOption({ label: DELIVERABLE_OPTION[key]! });
  await form.getByLabel("Evidence source").selectOption({ label: source });
  await form.getByLabel("Date observed").fill(todayUtc());
  await form.getByLabel("What was checked").fill(statement);
  await form.getByRole("checkbox", { name: /promises no scholarship/ }).setChecked(true);
}

async function approve(page: Page, athleteId: string, key: string, source: string, statement: string): Promise<void> {
  const form = approvalForm(page, athleteId);
  await fillApproval(form, key, source, statement);
  await act(
    page,
    form,
    `approve ${key}`,
    () => form.getByRole("button", { name: "Approve with evidence" }).click(),
    async () => Boolean((await stateFor(athleteId)).approvals[key]?.approvedAt),
  );
  const approved = caseCard(page, athleteId).locator(`[data-deliverable="${key}"]`);
  await expect(approved).toHaveAttribute("data-approved", "true");
}

type Metrics = {
  paid: number;
  depositOnly: number;
  complimentary: number;
  refunded: number;
  grossCents: number;
  refundedCents: number;
  netCents: number;
  onTime: number;
  missingDeliverables: number;
  notCollected: number;
};

async function readMetrics(page: Page): Promise<Metrics> {
  const panel = page.locator("[data-operator-metrics]");
  const text = async (key: string) => ((await panel.locator(`[data-metric="${key}"]`).textContent()) ?? "").trim();
  const int = (value: string) => Number((value.match(/-?\d+/) ?? ["NaN"])[0]);
  const cents = (value: string) => Math.round(Number(value.replace(/[^0-9.-]/g, "")) * 100);
  const onTime = await text("on-time");
  return {
    paid: int(await text("paid-athletes")),
    depositOnly: int(await text("deposit-only")),
    complimentary: int(await text("complimentary")),
    refunded: int(await text("refunded")),
    grossCents: cents(await text("gross")),
    refundedCents: cents(await text("refunded-amount")),
    netCents: cents(await text("net")),
    onTime: int((onTime.match(/(\d+) on time/) ?? ["", "NaN"])[1]!),
    missingDeliverables: int(await text("missing-deliverables")),
    notCollected: int(await text("not-collected")),
  };
}

const SIX = ["athleteGraph", "fitmap", "plan", "checklist", "parentSummary", "review"] as const;

/**
 * Operator metrics recomputed here from every stored case, independent of the
 * app's metrics code. Also checks each row's stored payment status against
 * its own ledger, so the column and the receipts cannot disagree.
 */
async function recomputeMetrics(): Promise<Metrics> {
  const out: Metrics = {
    paid: 0, depositOnly: 0, complimentary: 0, refunded: 0,
    grossCents: 0, refundedCents: 0, netCents: 0, onTime: 0, missingDeliverables: 0, notCollected: 0,
  };
  const seen = new Set<string>();
  for (const row of await qaDb.allProofSprintCases()) {
    const state = row.metadata.launchFulfillment as unknown as CaseState | undefined;
    if (!state) continue;
    const commercial = state.accessPath === "commercial_reservation";
    const voided = voidedIds(state);
    let collected = 0;
    let returned = 0;
    for (const item of [...(state.payments ?? [])].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))) {
      if (item.kind === "void" || voided.has(item.id)) continue;
      if (item.kind === "payment") collected += item.amountCents;
      if (item.kind === "refund") returned += item.amountCents;
      const key = item.reference ? `${item.kind}:${item.reference}` : null;
      if (key && seen.has(key)) continue;
      if (key) seen.add(key);
      if (!commercial) continue;
      if (item.kind === "payment") out.grossCents += item.amountCents;
      if (item.kind === "refund") out.refundedCents += item.amountCents;
    }
    const net = collected - returned;
    // A missing stored price is the prior cohort contract ($150), not today's public price.
    const price = commercial ? Number(state.priceCents) || 15_000 : 0;
    const status = !commercial
      ? "comped"
      : returned > 0
        ? "refunded"
        : net >= price
          ? "paid_offline"
          : net > 0
            ? "deposit_recorded"
            : "not_collected";
    expect(row.payment_status, `case ${row.id}: stored status matches its ledger`).toBe(status);
    if (status === "comped") out.complimentary += 1;
    if (status === "paid_offline") out.paid += 1;
    if (status === "deposit_recorded") out.depositOnly += 1;
    if (status === "refunded") out.refunded += 1;
    if (status === "not_collected") out.notCollected += 1;

    if (status === "refunded" && !state.deliveredAt) continue;
    if (!state.clockStartedAt || !state.dueAt) continue;
    if (state.deliveredAt) {
      if (ms(state.deliveredAt) <= ms(state.dueAt)) out.onTime += 1;
      continue;
    }
    if (!SIX.every((key) => state.approvals?.[key]?.approvedAt)) out.missingDeliverables += 1;
  }
  out.netCents = out.grossCents - out.refundedCents;
  return out;
}

async function expectMetricsReconcile(page: Page, label: string): Promise<Metrics> {
  await reloadQueue(page);
  const shown = await readMetrics(page);
  const recomputed = await recomputeMetrics();
  expect(shown, `${label}: operator metrics equal the recomputation from every stored case`).toEqual(recomputed);
  return shown;
}

/** Posts one Server Action call the way the browser does, as the given session. */
async function postAction(page: Page, path: string, actionId: string, args: unknown[]): Promise<string> {
  const response = await page.request.post(path, {
    headers: {
      "next-action": actionId,
      "content-type": "text/plain;charset=UTF-8",
      accept: "text/x-component",
    },
    data: JSON.stringify(args),
    maxRedirects: 0,
  });
  return response.text().catch(() => "");
}

/** Inside any open balance, so each refusal below is refused for the reason it names, not as an overpayment. */
const GUARD_AMOUNT = "10.00";

function paymentArgs(template: string, overrides: Record<string, string>): unknown[] {
  const args = JSON.parse(template) as Array<Record<string, unknown>>;
  expect(Array.isArray(args) && typeof args[0] === "object", "the payment action takes one object").toBe(true);
  return [{ ...args[0], ...overrides }];
}

/** Captures the real payment action by submitting a card-like reference, which is refused and writes nothing. */
async function capturePaymentAction(page: Page, athleteId: string): Promise<void> {
  const capture = (request: Request) => {
    const actionId = request.headers()["next-action"];
    if (request.method() === "POST" && actionId && !capturedPaymentAction) {
      capturedPaymentAction = { url: new URL(request.url()).pathname, actionId, body: request.postData() ?? "" };
    }
  };
  page.on("request", capture);
  await fillPayment(paymentForm(page, athleteId), { amount: GUARD_AMOUNT, method: "Cash", reference: "4111111111111111" });
  await expectRefusal(page, paymentForm(page, athleteId), athleteId, "card-like reference refused", () =>
    paymentForm(page, athleteId).getByRole("button", { name: "Record in-person payment" }).click(),
  /card|reference/i);
  page.off("request", capture);
  expect(capturedPaymentAction, "captured the payment action request").not.toBeNull();
}

/**
 * On a paid case with a balance due: card data and overpayment are refused,
 * and the operator's own payment request, replayed by every non-operator
 * session, writes nothing.
 */
async function provePaymentGuards(
  page: Page,
  athleteId: string,
  replayers: Array<[string, Session]>,
): Promise<void> {
  const before = (await stateFor(athleteId)).payments.length;
  if (!capturedPaymentAction) await capturePaymentAction(page, athleteId);
  else {
    await fillPayment(paymentForm(page, athleteId), { amount: GUARD_AMOUNT, method: "Cash", reference: "4111111111111111" });
    await expectRefusal(page, paymentForm(page, athleteId), athleteId, "card-like reference refused", () =>
      paymentForm(page, athleteId).getByRole("button", { name: "Record in-person payment" }).click(),
    /card|reference/i);
  }
  await fillPayment(paymentForm(page, athleteId), { amount: "200.00", method: "Cash", reference: `PS-${REF}-X0` });
  await expectRefusal(page, paymentForm(page, athleteId), athleteId, "overpayment refused", () =>
    paymentForm(page, athleteId).getByRole("button", { name: "Record in-person payment" }).click(),
  /balance|more than|exceeds/i);
  await fillPayment(paymentForm(page, athleteId), {
    amount: GUARD_AMOUNT,
    method: "Cash",
    reference: `PS-${REF}-X1`,
    note: "4111 1111 1111 1111",
  });
  await expectRefusal(page, paymentForm(page, athleteId), athleteId, "card-like note refused", () =>
    paymentForm(page, athleteId).getByRole("button", { name: "Record in-person payment" }).click(),
  /card|account|note/i);

  const updatedAt = (await caseFor(athleteId))!.row.updated_at.toISOString();
  const args = paymentArgs(capturedPaymentAction!.body, {
    athleteId,
    amount: GUARD_AMOUNT,
    reference: `PS-${REF}-X9`,
    note: "",
    expectedUpdatedAt: updatedAt,
  });
  for (const [who, session] of replayers) {
    for (const path of [capturedPaymentAction!.url, "/"]) {
      const text = await postAction(session.page, path, capturedPaymentAction!.actionId, args);
      expect(text, `${who} replay to ${path} does not succeed`).not.toMatch(/"success":true/);
    }
    const after = await stateFor(athleteId);
    expect(after.payments, `${who} replay recorded no payment`).toHaveLength(before);
    expect(anyEntry(after, `PS-${REF}-X9`), `${who} replay left no receipt`).toBeUndefined();
  }
  paymentGuardsProved = true;
}

test.describe.serial("Proof Sprint offline service journey", () => {
  test.beforeAll(async () => {
    const failure = p3QaBaseUrlFailure(process.env.PLAYWRIGHT_BASE_URL);
    if (failure) throw new Error(`Proof Sprint journey refused: ${failure}`);
    // A saved local base URL can silently point at an older deployment; evidence only counts for the reviewed build.
    const expectedSha = required("PS_EXPECTED_RELEASE_SHA");
    const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim();
    const health = await fetch(new URL("/api/healthz", process.env.PLAYWRIGHT_BASE_URL), {
      headers: bypass ? { "x-vercel-protection-bypass": bypass } : {},
    });
    const releaseSha = ((await health.json()) as { releaseSha?: string }).releaseSha;
    if (releaseSha !== expectedSha) {
      throw new Error(`Proof Sprint journey refused: target serves ${releaseSha ?? "no release"}, expected ${expectedSha}`);
    }
    for (const name of [
      "PS_FAMILY_A_GUARDIAN_EMAIL",
      "PS_FAMILY_B_ATHLETE_EMAIL",
      "PS_FAMILY_C_ATHLETE_EMAIL",
      "PS_COACH_EMAIL",
      "PS_OPERATOR_EMAIL",
      "PS_OPERATOR_ACCESS_TOKEN",
    ]) {
      required(name);
    }
  });

  test.afterAll(async () => {
    await qaDb.closeP3QaDb();
  });

  test("public: free scan and the $149 offer take no payment online (desktop, mobile, keyboard)", async ({ browser }) => {
    const visitor = await publicSession(browser);
    const { page } = visitor;
    try {
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: width > 1000 ? 900 : 844 });
        await page.goto("/proof-sprint", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("heading", { level: 1, name: "Proof Sprint" })).toBeVisible();
        await expect(page.locator('[data-proof-sprint-checkout="manual"]')).toHaveCount(1);
        await expect(page.locator('[data-proof-sprint-checkout="hosted"]')).toHaveCount(0);
        await expect(page.getByText("$149").first()).toBeVisible();
        await expect(page.getByText(/\$150\b/)).toHaveCount(0);
        await expect(page.getByText(/this website never takes a card or sends a payment link/i)).toBeVisible();
        const reserve = page.getByRole("link", { name: "Reserve an in-person consultation" });
        await expect(reserve).toBeVisible();
        expect(await reserve.getAttribute("href"), "reservation is a request, not a payment").not.toMatch(
          /stripe|checkout\.|paypal|square|pay\./i,
        );
        await expect(page.getByText(/complimentary[- ]only|coming soon|future (paid )?offer/i)).toHaveCount(0);
        // The Preview sets PROOF_SPRINT_CHECKOUT_URL to a processor URL; configuration must not bring checkout back.
        expect(await page.content(), "no configured checkout URL reaches the page").not.toMatch(/buy\.stripe\.com|config_probe/);
        await expectNoCheckout(page, `/proof-sprint at ${width}`);
        if (width < 1000) await expectMobileLayout(page, "/proof-sprint");
        await page.screenshot({ path: `${ARTIFACT_DIR}/public-proof-sprint-${width}.png` });

        await page.goto("/opportunity-scan", { waitUntil: "domcontentloaded" });
        await expect(page.locator("main h1").first()).toBeVisible();
        await expectNoCheckout(page, `/opportunity-scan at ${width}`);
        await page.goto("/", { waitUntil: "domcontentloaded" });
        await expectNoCheckout(page, `home at ${width}`);
      }

      // Keyboard: the reservation request is reachable and focus is visible.
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/proof-sprint", { waitUntil: "domcontentloaded" });
      const reserve = page.getByRole("link", { name: "Reserve an in-person consultation" });
      let reached = false;
      for (let presses = 0; presses < 40 && !reached; presses += 1) {
        await page.keyboard.press("Tab");
        reached = await reserve.evaluate((node) => node === document.activeElement);
      }
      expect(reached, "Tab reaches the reservation request").toBe(true);
      const ring = await reserve.evaluate((node) => {
        const style = getComputedStyle(node);
        return style.outlineStyle !== "none" || style.boxShadow !== "none";
      });
      expect(ring, "the focused reservation link shows a focus indicator").toBe(true);

      // Signed-out visitors reach neither the operator queue nor its ledger.
      const queue = await page.request.get(QUEUE, { maxRedirects: 0 });
      expect(queue.status(), "signed-out operator queue").not.toBe(200);
      for (const path of LEDGER_DOWNLOADS) {
        const ledger = await page.request.get(path, { maxRedirects: 0 });
        expect([401, 403, 404, 307, 308], `signed-out ledger ${path}`).toContain(ledger.status());
      }
      expectClean(visitor, "public pages");
    } finally {
      await close(visitor);
    }
  });

  test("Family A: guardian creates a youth football profile, saves the scan, measurement, and shortlist; invites a coach", async ({ browser }) => {
    test.setTimeout(420_000);
    const guardian = await signIn(browser, FAMILY_A.email());
    try {
      ids.A = await ensureAthlete(guardian, FAMILY_A);
      const guardianUser = await qaDb.userByEmail(FAMILY_A.email());
      expect(guardianUser).not.toBeNull();
      expect(await qaDb.relationshipsForUser(guardianUser!.id)).toContainEqual({
        athlete_id: ids.A,
        relationship_type: "guardian",
        status: "active",
      });
      expect((await qaDb.currentConsentTimes(guardianUser!.id)).length, "guardian saved notices").toBeGreaterThan(0);

      // Before any scan, the family service page explains the in-person path; a resumed run already has the case.
      await guardian.page.goto("/dashboard/proof-sprint", { waitUntil: "domcontentloaded" });
      if (await caseFor(ids.A)) {
        await expect(guardian.page.getByText("No Proof Sprint case yet")).toHaveCount(0);
      } else {
        await expect(guardian.page.getByText("No Proof Sprint case yet")).toBeVisible();
        await expect(guardian.page.getByText(/paid in person — never online/)).toBeVisible();
      }
      await expectNoCheckout(guardian.page, "family service page");

      boards.A = await ensureBoard(guardian.page, ids.A, "WR");
      await saveHeight(guardian.page, ids.A, "70.25");

      const search = await guardian.page.request.get("/api/college-universe/search?q=university&limit=5", {
        headers: { Accept: "application/json" },
      });
      expect(search.status()).toBe(200);
      const found = (await search.json()) as { results?: { publicKey?: string }[]; institutions?: { publicKey?: string }[] };
      const key = (found.results ?? found.institutions ?? []).find((row) => row.publicKey)?.publicKey;
      expect(key, "college search returned an institution").toBeTruthy();
      const saved = await guardian.page.request.post("/api/college-universe/research-saves", {
        data: { athleteId: ids.A, institutionPublicKey: key, listKind: "shortlist" },
      });
      expect([200, 201, 409], "FitMap shortlist save").toContain(saved.status());
      expect((await qaDb.researchSaves(ids.A)).map((row) => row.institution_public_key)).toContain(key);

      // Member management belongs to the athlete's own account, not the guardian.
      await guardian.page.goto("/dashboard/support-team?tab=members", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(guardian.page, "guardian members tab");
      await expect(guardian.page.getByRole("button", { name: /create secure invite/i })).toHaveCount(0);
      expectClean(guardian, "Family A onboarding");
    } finally {
      await close(guardian);
    }
  });

  test("Families B and C: adult football athletes create profiles and save scans; B invites a coach", async ({ browser }) => {
    test.setTimeout(480_000);
    for (const family of [FAMILY_B, FAMILY_C]) {
      const athlete = await signIn(browser, family.email());
      try {
        ids[family.key] = await ensureAthlete(athlete, family);
        boards[family.key] = await ensureBoard(athlete.page, ids[family.key], family.setup.position!);
        const coachUserBefore = await qaDb.userByEmail(coachEmail());
        const coachLinked =
          coachUserBefore !== null &&
          (await qaDb.relationshipsForUser(coachUserBefore.id)).some(
            (row) => row.athlete_id === ids.B && row.relationship_type === "coach" && row.status === "active",
          );
        if (family.key === "B") {
          const coach = await signIn(browser, coachEmail());
          try {
            if (!coachLinked) {
              const invitePath = await createSupportInvite(athlete.page, "coach");
              await acceptSupportInvite(coach.page, invitePath);
            }
            await ensureCoachNotices(coach.page);
            const coachUser = await qaDb.userByEmail(coachEmail());
            expect(await qaDb.relationshipsForUser(coachUser!.id)).toContainEqual({
              athlete_id: ids.B,
              relationship_type: "coach",
              status: "active",
            });
            expectClean(coach, "coach onboarding");
          } finally {
            await close(coach);
          }
        }
        expectClean(athlete, `Family ${family.key} onboarding`);
      } finally {
        await close(athlete);
      }
    }
    expect(new Set(Object.values(ids)).size, "three separate athletes").toBe(3);
  });

  test("operator: credential required, then cases open without inventing intake or consent times", async ({ browser }) => {
    test.setTimeout(300_000);
    // A signed-in family member is not an operator.
    const guardian = await signIn(browser, FAMILY_A.email());
    try {
      await gotoMayRedirect(guardian.page, QUEUE);
      await guardian.page.waitForURL(/\/proof-sprint-cases\/unlock/, { timeout: 30_000 });
      await guardian.page.getByLabel("Operator credential").fill(`wrong-${randomUUID()}`);
      await guardian.page.getByRole("button", { name: "Unlock operator board" }).click();
      await guardian.page.waitForURL(/denied=1/, { timeout: 30_000 });
      await expect(guardian.page.getByText("Operator access was not granted.")).toBeVisible();
      await gotoMayRedirect(guardian.page, QUEUE);
      await expect(guardian.page).toHaveURL(/\/proof-sprint-cases\/unlock/);
      for (const path of LEDGER_DOWNLOADS) {
        const ledger = await guardian.page.request.get(path);
        expect(ledger.status(), `the guardian cannot download the receipt ledger at ${path}`).toBe(404);
      }
    } finally {
      await close(guardian);
    }

    const operator = await operatorSession(browser);
    const { page } = operator;
    try {
      await expectNoCheckout(page, "operator queue");
      await expectMetricsReconcile(page, "before this run's writes");
      const plans: Array<[Family, "commercial_reservation" | "complimentary_team", string]> = [
        [FAMILY_A, "commercial_reservation", "Guardian asked in person at practice"],
        [FAMILY_B, "commercial_reservation", "Athlete requested a consultation by phone"],
        [FAMILY_C, "complimentary_team", "Approved first team cohort"],
      ];
      for (const [family, path, note] of plans) {
        if (!(await caseFor(ids[family.key]))) await openCase(page, family, path, note);
      }

      for (const family of [FAMILY_A, FAMILY_B, FAMILY_C]) {
        const found = (await caseFor(ids[family.key]))!;
        expect(found.state.accessPath).toBe(family.key === "C" ? "complimentary_team" : "commercial_reservation");
        if (found.state.eligibility) {
          // Confirmed in an earlier run: the times must still be the saved record times.
          expect(found.state.intakeCompletedAt).toBe(found.state.eligibility.intakeCompletedAt);
          expect(found.state.consentCompletedAt).toBe(found.state.eligibility.consentCompletedAt);
          expect(ms(found.state.consentCompletedAt), "consent was saved before the case was opened").toBeLessThan(
            found.row.created_at.getTime(),
          );
          continue;
        }
        expect(found.state.intakeCompletedAt, "opening a case does not invent an intake time").toBeNull();
        expect(found.state.consentCompletedAt, "opening a case does not invent a consent time").toBeNull();
        expect(found.state.clockStartedAt).toBeNull();
        expect(found.state.payments).toEqual([]);
        expect(found.row.payment_status).toBe(family.key === "C" ? "comped" : "not_collected");
        const card = caseCard(page, ids[family.key]);
        await expect(card).toHaveAttribute("data-lifecycle", "intake_incomplete");
        await expect(card.locator('[data-operator-action="record-offline-payment"]')).toHaveCount(0);
      }
      // An athlete with a case cannot get a second one.
      const open = page.locator('[data-operator-action="open-case"]');
      await open.getByLabel("Find athlete by name").fill(FAMILY_A.displayName);
      await open.getByRole("button", { name: "Search", exact: true }).click();
      await expect(open.getByRole("radio", { name: /already has a case/ })).toBeDisabled();
      expectClean(operator, "operator open cases");
    } finally {
      await close(operator);
    }
  });

  test("Family A paid case: eligibility, appointment, acceptance, in-person payment, six deliverables, review, delivery", async ({ browser }) => {
    test.setTimeout(600_000);
    const operator = await operatorSession(browser);
    const guardian = await signIn(browser, FAMILY_A.email());
    const coach = await signIn(browser, coachEmail());
    const visitor = await publicSession(browser);
    const { page } = operator;
    const A = ids.A;
    try {
      await confirmEligibility(page, A, FAMILY_A.ageBand);
      const afterEligibility = await stateFor(A);
      const guardianUser = (await qaDb.userByEmail(FAMILY_A.email()))!;
      const firstBoard = (await qaDb.firstBoardSession(A))!;
      const created = (await caseFor(A))!.row.created_at;
      expect(afterEligibility.eligibility?.basis).toBe("guardian_for_youth");
      expect(afterEligibility.eligibility?.ageBand).toBe("ages_13_17");
      expect(ms(afterEligibility.intakeCompletedAt), "intake time is the saved scan time").toBe(
        Math.floor(firstBoard.created_at.getTime()),
      );
      const consentTimes = (await qaDb.currentConsentTimes(guardianUser.id)).map((d) => Math.floor(d.getTime()));
      expect(consentTimes, "consent time is a saved guardian acknowledgement").toContain(
        ms(afterEligibility.consentCompletedAt),
      );
      expect(ms(afterEligibility.consentCompletedAt)).toBeLessThan(created.getTime());
      if (afterEligibility.payments.length === 0) {
        expect(afterEligibility.clockStartedAt, "no clock before payment and acceptance").toBeNull();
      }

      if (!afterEligibility.appointment) await reserveAppointment(page, A, 60 * 24, "Team training facility");
      expect((await stateFor(A)).appointment?.locationLabel).toBe("Team training facility");
      if (!(await stateFor(A)).operatorAcceptedAt) {
        await accept(page, A, true);
        const accepted = await stateFor(A);
        if (accepted.payments.length === 0) {
          expect(accepted.clockStartedAt, "accepted but unpaid: the clock waits for payment").toBeNull();
          await expect(caseCard(page, A)).toHaveAttribute("data-lifecycle", "awaiting_payment");
        }
      }

      if (!activeEntry(await stateFor(A), `PS-${REF}-A1`)) {
        expect((await stateFor(A)).payments, "nothing recorded on A before its payment").toEqual([]);
        await provePaymentGuards(page, A, [
          ["guardian", guardian],
          ["coach", coach],
          ["public", visitor],
        ]);
        await recordPayment(page, A, { amount: "150.00", method: "Cash", reference: `PS-${REF}-A1` });
      }
      const paid = await stateFor(A);
      expect(paid.payments, "A has one receipt").toHaveLength(1);
      expect(paid.operatorAcceptedAt, "A was accepted before payment").toBeTruthy();
      expect(ms(paid.operatorAcceptedAt)).toBeLessThan(ms(paid.payments[0]!.recordedAt));
      const entry = paid.payments[0]!;
      expect(entry).toMatchObject({ kind: "payment", amountCents: 15_000, method: "cash", reference: `PS-${REF}-A1` });
      expect(entry.recordedBy, "the operator identity is on the receipt").toBeTruthy();
      expect(JSON.stringify(paid.payments)).not.toMatch(/\d{13,}/);
      expect((await caseFor(A))!.row.payment_status).toBe("paid_offline");
      expect(paid.clockStartedAt, "the clock starts at the recorded payment, the last condition").toBe(entry.recordedAt);
      expect(ms(paid.dueAt) - ms(paid.clockStartedAt)).toBe(72 * 60 * 60 * 1000);
      const dueAt = paid.dueAt;
      const card = caseCard(page, A);
      await expect(card).toHaveAttribute("data-payment-status", "paid_offline");
      await expect(card).toHaveAttribute("data-due-at", dueAt!);
      await expect(card.locator('[data-ledger-entry="payment"]')).toHaveCount(1);
      await expect(card.locator('[data-operator-action="record-offline-payment"]'), "nothing left to collect").toHaveCount(0);

      // The family asks for the review from its own page.
      await guardian.page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      const sprintLink = guardian.page.locator('main a[href="/dashboard/proof-sprint"]').first();
      await expect(sprintLink, "Home points the family to its Proof Sprint case").toBeVisible({ timeout: 30_000 });
      await sprintLink.click();
      await guardian.page.waitForURL(/\/dashboard\/proof-sprint$/);
      await expect(guardian.page.locator("[data-athlete-id]").first()).toHaveAttribute("data-athlete-id", A);
      await expect(guardian.page.locator("[data-family-payment]")).toContainText("Paid in person: $150.00");
      await expect(guardian.page.locator("[data-family-payment]")).toContainText("Team training facility");
      await expect(guardian.page.getByText(/Clock started .* due /)).toBeVisible();
      const request = guardian.page.getByRole("button", { name: "Request the 20-minute review" });
      if (await request.count()) {
        await waitForReactHydration(request);
        await request.click();
        await expect.poll(async () => (await stateFor(A)).reviewScheduling.status).toBe("requested");
      }

      await reloadQueue(page);
      const evidence: Array<[string, string, string]> = [
        ["athleteGraph", "Saved Athlete Graph", "Checked the saved height measurement and its self-reported source label."],
        ["fitmap", "Saved Recruiting FitMap", "Reviewed the saved FitMap shortlist; programs stay unverified until official pages are checked."],
        ["plan", "Saved 14-day plan", "The plan tasks come from this athlete's saved proof gaps and unverified programs."],
        ["checklist", "Saved proof checklist", "Checklist items match the saved board's missing proof for this athlete."],
        ["parentSummary", "Saved parent summary", "Parent summary shows the plan, missing proof, and the in-person review time."],
      ];
      for (const [key, source, statement] of evidence) {
        if (!(await stateFor(A)).approvals[key]?.approvedAt) await approve(page, A, key, source, statement);
        expect((await stateFor(A)).approvals[key]?.evidence?.sourceLabel, `${key} cites its saved source`).toBe(source);
      }

      if ((await stateFor(A)).reviewScheduling.status !== "completed") {
        // The review deliverable cannot be approved before the review is held.
        await expect(
          approvalForm(page, A).getByLabel("Deliverable").locator("option", { hasText: "20-minute review" }),
        ).toHaveCount(0);
      }

      if (!["scheduled", "completed"].includes((await stateFor(A)).reviewScheduling.status)) {
        const schedule = caseCard(page, A).locator('[data-operator-action="schedule"]');
        await waitForReactHydration(schedule);
        await schedule.getByLabel("Review date and time (optional)").fill(localInput(90));
        await schedule.getByLabel(/Review scheduling note/).fill("Booked with the guardian by phone for the review.");
        await act(page, schedule, "schedule review",
          () => schedule.getByRole("button", { name: "Record scheduled status" }).click(),
          async () => (await stateFor(A)).reviewScheduling.status === "scheduled");
      }
      expect((await stateFor(A)).reviewScheduling.reviewAt).toBeTruthy();

      if ((await stateFor(A)).reviewScheduling.status !== "completed") {
        const held = caseCard(page, A).locator('[data-operator-action="review-completed"]');
        await waitForReactHydration(held);
        await held.getByLabel("What the 20-minute review covered").fill(
          "Walked the guardian through the FitMap shortlist, the plan, and the proof checklist.",
        );
        await act(page, held, "record review held",
          () => held.getByRole("button", { name: "Record review held" }).click(),
          async () => (await stateFor(A)).reviewScheduling.status === "completed");
      }

      if (!(await stateFor(A)).approvals.review?.approvedAt) {
        await approve(page, A, "review", "Completed 20-minute review",
          "The review was held with the guardian and covered every deliverable.");
      }
      if (!(await stateFor(A)).deliveredAt) {
        await expect(caseCard(page, A)).toHaveAttribute("data-lifecycle", "ready");
        const deliver = caseCard(page, A).locator('[data-operator-action="deliver"]');
        await waitForReactHydration(deliver.getByRole("button"));
        await act(page, deliver, "mark delivered",
          () => deliver.getByRole("button", { name: "Mark delivered" }).click(),
          async () => Boolean((await stateFor(A)).deliveredAt));
      }

      const delivered = await stateFor(A);
      expect(delivered.dueAt, "the 72-hour clock was never reset").toBe(dueAt);
      expect(delivered.clockStartedAt).toBe(entry.recordedAt);
      expect(ms(delivered.deliveredAt)).toBeLessThanOrEqual(ms(dueAt));
      for (const key of Object.keys(DELIVERABLE_OPTION)) {
        expect(delivered.approvals[key]?.approvedAt, `${key} approved`).toBeTruthy();
      }
      await expect(caseCard(page, A)).toHaveAttribute("data-lifecycle", "delivered");
      await page.screenshot({ path: `${ARTIFACT_DIR}/operator-family-a-delivered.png`, fullPage: true });
      expectClean(operator, "operator Family A");
      expectClean(guardian, "guardian Family A");
    } finally {
      await close(visitor);
      await close(coach);
      await close(guardian);
      await close(operator);
    }
  });

  test("Family B paid case: deposit is not payment, a wrong entry is corrected, then refunded with history kept", async ({ browser }) => {
    test.setTimeout(480_000);
    const operator = await operatorSession(browser);
    const { page } = operator;
    const B = ids.B;
    const extra: Session[] = [];
    try {
      await confirmEligibility(page, B, FAMILY_B.ageBand);
      expect((await stateFor(B)).eligibility?.basis).toBe("adult_athlete");
      if (!(await stateFor(B)).appointment) await reserveAppointment(page, B, 60 * 26, "Community field house");
      if ((await stateFor(B)).appointmentHistory.length === 0) {
        await reserveAppointment(page, B, 60 * 30, "Community field house");
      }
      expect((await stateFor(B)).appointmentHistory, "the earlier time stays in history").toHaveLength(1);

      if (!paymentGuardsProved && (await stateFor(B)).payments.length === 0) {
        // A was paid in an earlier run, so B, the paid case still owing, carries the refusal checks.
        // Its own athlete and its linked coach replay the operator's request here.
        const owner = await signIn(browser, FAMILY_B.email());
        const coach = await signIn(browser, coachEmail());
        const guardianA = await signIn(browser, FAMILY_A.email());
        const visitor = await publicSession(browser);
        extra.push(owner, coach, guardianA, visitor);
        await provePaymentGuards(page, B, [
          ["Family B athlete (case owner)", owner],
          ["coach linked to Family B", coach],
          ["Family A guardian", guardianA],
          ["public", visitor],
        ]);
      }

      if (!anyEntry(await stateFor(B), `PS-${REF}-B1`)) {
        await recordPayment(page, B, {
          amount: "50",
          method: "Card in person (external terminal)",
          reference: `PS-${REF}-B1`,
        });
        expect((await caseFor(B))!.row.payment_status).toBe("deposit_recorded");
        const shown = await expectMetricsReconcile(page, "after a deposit");
        expect(shown.depositOnly, "a deposit is counted as a deposit").toBeGreaterThanOrEqual(1);
        await expect(caseCard(page, B)).toHaveAttribute("data-payment-status", "deposit_recorded");
      }

      if (!anyEntry(await stateFor(B), `PS-${REF}-B2`)) {
        await recordPayment(page, B, { amount: "20", method: "Cash", reference: `PS-${REF}-B2` });
      }
      if (activeEntry(await stateFor(B), `PS-${REF}-B2`)) {
        const wrong = caseCard(page, B).locator('[data-ledger-entry="payment"]').filter({ hasText: `ref PS-${REF}-B2` });
        await wrong.getByRole("button", { name: "Correct this entry" }).click();
        const voidForm = caseCard(page, B).locator('[data-operator-action="void-entry"]');
        await voidForm.getByLabel("Why this entry is wrong").fill("Entered the wrong receipt for this family.");
        await act(page, voidForm, "void the wrong entry",
          () => voidForm.getByRole("button", { name: "Void entry" }).click(),
          async () => (await stateFor(B)).payments.some((item) => item.kind === "void"));
      }
      await expect(
        caseCard(page, B).locator('[data-ledger-entry="payment"][data-voided="true"]').filter({ hasText: `PS-${REF}-B2` }),
      ).toHaveCount(1);

      if (!anyEntry(await stateFor(B), `PS-${REF}-B3`)) {
        await fillPayment(paymentForm(page, B), { amount: "100", method: "Cash", reference: `PS-${REF}-A1` });
        await expectRefusal(page, paymentForm(page, B), B, "a receipt number cannot be counted twice", () =>
          paymentForm(page, B).getByRole("button", { name: "Record in-person payment" }).click(),
        /already recorded/i);

        await recordPayment(page, B, { amount: "100", method: "Cash", reference: `PS-${REF}-B3` });
        expect((await caseFor(B))!.row.payment_status).toBe("paid_offline");
      }
      if (!(await stateFor(B)).operatorAcceptedAt) {
        expect((await stateFor(B)).clockStartedAt, "paid but not accepted: no clock").toBeNull();
        await accept(page, B, true);
      }
      const started = await stateFor(B);
      expect(started.clockStartedAt, "acceptance was the last condition").toBe(started.operatorAcceptedAt);

      if (!anyEntry(await stateFor(B), `PS-${REF}-BR1`)) {
        const card = caseCard(page, B);
        await card.getByText("Record a refund").click();
        const refund = card.locator('[data-operator-action="record-refund"]');
        await waitForReactHydration(refund);
        await refund.getByLabel("Amount refunded (USD)").fill("150");
        await refund.getByLabel("Date refunded").fill(todayUtc());
        await refund.getByLabel("How it was returned").selectOption({ label: "Cash" });
        await refund.getByLabel("Refund receipt or reference").fill(`PS-${REF}-BR1`);
        await refund.getByLabel("Reason").fill("Family withdrew before the work began.");
        await act(page, refund, "record refund",
          () => refund.getByRole("button", { name: "Record refund" }).click(),
          async () => (await stateFor(B)).payments.some((item) => item.kind === "refund"));
      }

      const refunded = await stateFor(B);
      expect(refunded.payments.map((item) => item.kind), "every entry is kept").toEqual([
        "payment",
        "payment",
        "void",
        "payment",
        "refund",
      ]);
      expect((await caseFor(B))!.row.payment_status).toBe("refunded");
      await expect(caseCard(page, B)).toHaveAttribute("data-lifecycle", "refunded");
      await expect(caseCard(page, B).locator("[data-ledger-entry]")).toHaveCount(5);
      await expect(caseCard(page, B).locator('[data-operator-action="approve-with-evidence"]'), "a refunded case takes no new work").toHaveCount(0);
      await expect(caseCard(page, B).locator('[data-operator-action="record-offline-payment"]')).toHaveCount(0);
      expectClean(operator, "operator Family B");
      for (const session of extra) expectClean(session, "replaying sessions");
    } finally {
      for (const session of extra) await close(session);
      await close(operator);
    }
  });

  test("simultaneous payment submissions: one receipt reference is committed on exactly one case", async ({ browser }) => {
    test.setTimeout(360_000);
    const operator = await operatorSession(browser);
    const { page } = operator;
    try {
      const raceIds: string[] = [];
      for (const race of RACE_CASES) {
        const rows = await qaDb.athletesByName(race.displayName);
        expect(rows, `the earlier run's ${race.displayName} exists`).toHaveLength(1);
        const athleteId = rows[0]!.id;
        const found = await caseFor(athleteId);
        expect(found?.state.accessPath, `${race.displayName} has a reserved paid case`).toBe("commercial_reservation");
        await confirmEligibility(page, athleteId, race.ageBand);
        expect((await stateFor(athleteId)).payments.filter((item) => item.kind === "refund")).toEqual([]);
        raceIds.push(athleteId);
      }
      // Two $1 rounds and a $1 same-case pair; the second case also carries the $10 guard replay.
      await keepRaceBalance(page, raceIds[0]!, 500);
      await keepRaceBalance(page, raceIds[1]!, 2_000);
      if (!paymentGuardsProved) {
        // A resumed run has no Family case still owing; the race case still owes, so it carries the refusals.
        // Its own owner and its own linked coach replay the operator's request.
        const linked = await qaDb.activeRelationshipEmails(raceIds[1]!);
        const owner = linked.find((row) => row.relationship_type === "athlete_self" || row.relationship_type === "guardian");
        const linkedCoach = linked.find((row) => row.relationship_type === "coach");
        expect(owner, "the race case has an owner").toBeTruthy();
        expect(linkedCoach, "the race case has a linked coach").toBeTruthy();
        const replayers: Array<[string, Session]> = [
          [`${RACE_CASES[1]!.displayName} owner`, await signIn(browser, owner!.email)],
          [`coach linked to ${RACE_CASES[1]!.displayName}`, await signIn(browser, linkedCoach!.email)],
          ["Family A guardian", await signIn(browser, FAMILY_A.email())],
          ["public", await publicSession(browser)],
        ];
        try {
          await provePaymentGuards(page, raceIds[1]!, replayers);
        } finally {
          for (const [, session] of replayers) await close(session);
        }
      }
      expect(paymentGuardsProved, "the card, overpayment, and replay refusals ran in this run").toBe(true);
      if (!capturedPaymentAction) await capturePaymentAction(page, raceIds[0]!);
      const action = capturedPaymentAction!;
      const nonce = Date.now().toString(36).toUpperCase();

      for (let round = 1; round <= 2; round += 1) {
        const reference = `PS-RACE-${REF}-${nonce}-${round}`;
        const bodies = await Promise.all(
          raceIds.map(async (athleteId) =>
            paymentArgs(action.body, {
              athleteId,
              amount: "1",
              collectedOn: todayUtc(),
              method: "cash",
              reference,
              note: "",
              expectedUpdatedAt: (await caseFor(athleteId))!.row.updated_at.toISOString(),
            }),
          ),
        );
        const texts = await Promise.all(bodies.map((args) => postAction(page, action.url, action.actionId, args)));
        const succeeded = texts.filter((text) => /"success":true/.test(text));
        expect(succeeded, `round ${round}: exactly one of two simultaneous submissions succeeds`).toHaveLength(1);
        expect(
          texts.find((text) => !/"success":true/.test(text)),
          `round ${round}: the other is refused as a duplicate receipt`,
        ).toMatch(/already recorded/);
        const holders = [];
        for (const athleteId of raceIds) {
          if (activeEntry(await stateFor(athleteId), reference)) holders.push(athleteId);
        }
        expect(holders, `round ${round}: ${reference} is stored on exactly one case`).toHaveLength(1);
      }

      // Two submissions to the same case from the same page load: the second is a stale write.
      const target = raceIds[1]!;
      const stamp = (await caseFor(target))!.row.updated_at.toISOString();
      const before = (await stateFor(target)).payments.length;
      const pair = [1, 2].map((n) =>
        paymentArgs(action.body, {
          athleteId: target,
          amount: "1",
          collectedOn: todayUtc(),
          method: "cash",
          reference: `PS-RACE-${REF}-${nonce}-SAME${n}`,
          note: "",
          expectedUpdatedAt: stamp,
        }),
      );
      const sameTexts = await Promise.all(pair.map((args) => postAction(page, action.url, action.actionId, args)));
      expect(sameTexts.filter((text) => /"success":true/.test(text)), "one same-case write wins").toHaveLength(1);
      expect(sameTexts.find((text) => !/"success":true/.test(text))).toMatch(/changed while you were editing/);
      expect((await stateFor(target)).payments, "exactly one same-case entry was added").toHaveLength(before + 1);

      await expectMetricsReconcile(page, "after simultaneous submissions");
      expectClean(operator, "operator simultaneous submissions");
    } finally {
      await close(operator);
    }
  });

  test("Family C complimentary case: no payment path, acceptance starts the clock, saved-record evidence is checked", async ({ browser }) => {
    test.setTimeout(300_000);
    const operator = await operatorSession(browser);
    const { page } = operator;
    const C = ids.C;
    try {
      const card = caseCard(page, C);
      await expect(card).toHaveAttribute("data-access-path", "complimentary_team");
      await expect(card).toContainText("cannot be converted to a paid one");
      await expect(card.locator("[data-case-ledger]")).toHaveCount(0);
      await confirmEligibility(page, C, FAMILY_C.ageBand);
      await expect(caseCard(page, C).locator('[data-operator-action="record-offline-payment"]')).toHaveCount(0);
      if (!(await stateFor(C)).operatorAcceptedAt) await accept(page, C, false);
      const state = await stateFor(C);
      expect(state.clockStartedAt, "complimentary: acceptance is the last condition").toBe(state.operatorAcceptedAt);
      expect(state.payments).toEqual([]);
      expect((await caseFor(C))!.row.payment_status).toBe("comped");
      await expect(caseCard(page, C)).toHaveAttribute("data-payment-status", "comped");

      // Family C saved no Athlete Graph measurement, so that saved-record source is refused.
      await fillApproval(approvalForm(page, C), "athleteGraph", "Saved Athlete Graph",
        "Checked the Athlete Graph for a saved measurement before approving.");
      await expectRefusal(page, approvalForm(page, C), C, "no saved measurement to cite", () =>
        approvalForm(page, C).getByRole("button", { name: "Approve with evidence" }).click(),
      /no saved Athlete Graph measurements/i);
      await caseCard(page, C).getByText("Inspect saved records, plan, checklist, and parent summary").click();
      await expect(caseCard(page, C).locator("[data-plan-basis]")).toContainText("no Athlete Graph measurement");
      expectClean(operator, "operator Family C");
    } finally {
      await close(operator);
    }
  });

  test("metrics: comped, deposit, refund, and on-time results reconcile with the receipt ledger", async ({ browser }) => {
    const operator = await operatorSession(browser);
    const { page } = operator;
    try {
      await expectMetricsReconcile(page, "after every family's case");

      // Each family contributes exactly what its own ledger says.
      const a = (await caseFor(ids.A))!;
      const b = (await caseFor(ids.B))!;
      const c = (await caseFor(ids.C))!;
      expect(a.row.payment_status, "A is paid in full in person").toBe("paid_offline");
      expect(a.state.payments.map((item) => [item.kind, item.amountCents])).toEqual([["payment", 15_000]]);
      expect(a.state.deliveredAt && ms(a.state.deliveredAt) <= ms(a.state.dueAt), "A was delivered on time").toBe(true);
      expect(b.row.payment_status, "B is refunded, not paid").toBe("refunded");
      const bActive = b.state.payments.filter((item) => item.kind !== "void" && !voidedIds(b.state).has(item.id));
      expect(bActive.filter((item) => item.kind === "payment").reduce((sum, item) => sum + item.amountCents, 0)).toBe(15_000);
      expect(bActive.filter((item) => item.kind === "refund").reduce((sum, item) => sum + item.amountCents, 0)).toBe(15_000);
      expect(c.row.payment_status, "C is complimentary and never paid").toBe("comped");
      expect(c.state.payments).toEqual([]);
      expect(c.row.price_cents ?? 0, "a complimentary case carries no price").toBe(0);
      expect(c.state.clockStartedAt && !c.state.deliveredAt, "C is active with deliverables outstanding").toBeTruthy();

      // The ledger table and the CSV list every entry, voided ones included.
      const ledger = page.locator("[data-receipt-ledger]");
      await ledger.locator("summary").click();
      for (const ref of ["A1", "B1", "B2", "B3", "BR1"]) {
        await expect(ledger.getByRole("row").filter({ hasText: `PS-${REF}-${ref}` })).toHaveCount(1);
      }
      await expect(ledger.getByRole("row").filter({ hasText: `PS-${REF}-B2` })).toContainText("Voided");
      const download = ledger.getByRole("link", { name: "Download CSV" });
      const href = await download.getAttribute("href");
      expect(href, "the board links the ledger where the operator session reaches").toBe(LEDGER_DOWNLOADS[0]);
      const csv = await page.request.get(href!);
      expect(csv.status(), "the unlocked operator downloads the ledger from the board link").toBe(200);
      expect(csv.headers()["content-type"] ?? "").toMatch(/text\/csv/);
      expect(csv.headers()["cache-control"] ?? "").toMatch(/no-store/);
      const body = await csv.text();
      const rows = body.split("\n").filter((line) => line.includes(`PS-${REF}-`));
      expect(rows, "five receipts for this run").toHaveLength(5);
      expect(rows.find((line) => line.includes(`PS-${REF}-B2`)), "the voided receipt stays, marked voided").toMatch(/,yes,/);
      const dbEntries = [...(await stateFor(ids.A)).payments, ...(await stateFor(ids.B)).payments];
      expect(dbEntries.filter((item) => item.kind !== "void")).toHaveLength(5);
      expect(body).not.toMatch(/\d{13,}/);
      await page.screenshot({ path: `${ARTIFACT_DIR}/operator-metrics.png`, fullPage: false });
      expectClean(operator, "operator metrics");
    } finally {
      await close(operator);
    }
  });

  test("Family A return visit: delivered case, gap-based plan, keyboard task, acknowledgement; persists after sign-out", async ({ browser }) => {
    test.setTimeout(420_000);
    const guardian = await signIn(browser, FAMILY_A.email());
    const { page } = guardian;
    try {
      await page.goto("/dashboard/proof-sprint", { waitUntil: "domcontentloaded" });
      const root = page.locator("[data-service-status]").first();
      await expect(root).toHaveAttribute("data-service-status", "delivered");
      await expect(root).toHaveAttribute("data-athlete-id", ids.A);
      await expect(page.locator("[data-deliverable]").filter({ hasText: /Checked ·/ })).toHaveCount(6);
      const basis = page.locator("[data-fourteen-day-plan] [data-plan-basis]");
      await expect(basis).toContainText("Built from this athlete's records");
      await expect(basis).toContainText("unverified FitMap program");
      await expect(basis).not.toContainText("no Athlete Graph measurement");
      await expectNoCheckout(page, "family service page");

      // Keyboard: complete the first plan task with Space.
      // A task checked in an earlier run is toggled off and on again, so the keyboard path is exercised either way.
      const task = page.locator("[data-fourteen-day-plan] input[type=checkbox]").first();
      await waitForReactHydration(task);
      const presses = (await task.isChecked()) ? 2 : 1;
      for (let press = 0; press < presses; press += 1) {
        // The toggle is disabled while its save is pending; a press during that window is ignored.
        await expect(task).toBeEnabled();
        const wasChecked = await task.isChecked();
        const before = JSON.stringify((await stateFor(ids.A)).taskCompletion);
        await task.focus();
        await page.keyboard.press("Space");
        await expect.poll(async () => JSON.stringify((await stateFor(ids.A)).taskCompletion)).not.toBe(before);
        await expect(task).toBeChecked({ checked: !wasChecked });
        await expect(task).toBeEnabled();
      }
      await expect(task).toBeChecked();

      if (!(await stateFor(ids.A)).deliveryAcknowledgement.acknowledgedAt) {
        const ack = page.locator('[data-family-action="acknowledge-delivery"]').getByRole("button");
        await waitForReactHydration(ack);
        await ack.click();
        await expect.poll(async () => Boolean((await stateFor(ids.A)).deliveryAcknowledgement.acknowledgedAt)).toBe(true);
      }

      await page.goto("/dashboard/parent-summary", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "parent summary");
      await expect(page.getByText(/Proof Sprint/).first()).toBeVisible();
      await expectNoCheckout(page, "parent summary");

      // Retained tools load for this athlete and none offers online payment or sends outreach.
      for (const path of [
        "/dashboard",
        "/dashboard/recruiting-board",
        "/dashboard/recruiting-fitmap",
        "/dashboard/athlete-graph",
        "/dashboard/intelligence",
        "/dashboard/passport",
        "/dashboard/journey",
      ]) {
        await page.goto(path, { waitUntil: "domcontentloaded" });
        await expectNoLoadOrDenial(page, path);
        await expectNoCheckout(page, path);
        await expect(page.getByRole("button", { name: /^(send|send now|send email|send to coach)$/i }), `${path} sends nothing automatically`).toHaveCount(0);
      }

      // Mobile: the service pages lay out and the tool drawer opens by keyboard.
      for (const width of [375, 390]) {
        await page.setViewportSize({ width, height: 812 });
        for (const path of ["/dashboard/proof-sprint", "/dashboard/parent-summary"]) {
          await page.goto(path, { waitUntil: "domcontentloaded" });
          await expect(page.locator("main h1").first()).toBeVisible();
          await expectMobileLayout(page, path);
          await page.screenshot({ path: `${ARTIFACT_DIR}/family-a${path.replaceAll("/", "-")}-${width}.png`, fullPage: true });
        }
        await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
        const menu = page.getByRole("button", { name: "Open tools menu", exact: true });
        await waitForReactHydration(menu);
        await menu.focus();
        await page.keyboard.press("Enter");
        const drawer = page.getByRole("dialog", { name: "Athlete tools" });
        await expect(drawer).toBeVisible();
        for (const name of ["Home", "Recruiting FitMap", "Athlete Graph", "Parent/Coach Board"]) {
          await expect(drawer.getByRole("link", { name, exact: true })).toBeVisible();
        }
        await page.keyboard.press("Escape");
      }
      await page.setViewportSize({ width: 1440, height: 900 });

      await page.goto("/dashboard/settings", { waitUntil: "domcontentloaded" });
      await page.getByRole("main").getByRole("button", { name: "Sign out", exact: true }).click();
      await page.waitForURL((url) => url.pathname === "/", { timeout: 30_000 });
      const after = await page.request.get("/dashboard/proof-sprint", { maxRedirects: 0 });
      expect(after.status(), "signed out: the case is not readable").not.toBe(200);
      expectClean(guardian, "Family A return visit");
    } finally {
      await close(guardian);
    }

    const back = await signIn(browser, FAMILY_A.email());
    try {
      await back.page.goto("/dashboard/proof-sprint", { waitUntil: "domcontentloaded" });
      await expect(back.page.locator("[data-service-status]").first()).toHaveAttribute("data-service-status", "delivered");
      await expect(back.page.getByText("Delivery acknowledgement is recorded.")).toBeVisible();
      await expect(back.page.locator("[data-fourteen-day-plan] input[type=checkbox]").first()).toBeChecked();
      await expect(back.page.locator("[data-family-payment]")).toContainText("Paid in person: $150.00");
      expectClean(back, "Family A after sign-in");
    } finally {
      await close(back);
    }
  });

  test("Families B and C see their own case only; cross-family reads are denied", async ({ browser }) => {
    test.setTimeout(300_000);
    const athleteB = await signIn(browser, FAMILY_B.email());
    const athleteC = await signIn(browser, FAMILY_C.email());
    const guardianA = await signIn(browser, FAMILY_A.email());
    try {
      await athleteB.page.goto("/dashboard/proof-sprint", { waitUntil: "domcontentloaded" });
      const rootB = athleteB.page.locator("[data-lifecycle]").first();
      await expect(rootB).toHaveAttribute("data-athlete-id", ids.B);
      await expect(rootB).toHaveAttribute("data-lifecycle", "refunded");
      await expect(athleteB.page.locator("[data-family-payment]")).toContainText("Refund of $150.00 recorded.");
      await expect(athleteB.page.locator('[data-family-action="acknowledge-delivery"]')).toHaveCount(0);

      // Message Studio belongs to the athlete's own account and keeps outreach draft-only.
      await athleteB.page.goto("/dashboard/recruiting-board/drafts", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(athleteB.page, "Message Studio");
      await expectNoCheckout(athleteB.page, "Message Studio");
      await expect(
        athleteB.page.getByRole("button", { name: /^(send|send now|send email|send to coach)$/i }),
        "Message Studio sends nothing automatically",
      ).toHaveCount(0);

      await athleteC.page.goto("/dashboard/proof-sprint", { waitUntil: "domcontentloaded" });
      const rootC = athleteC.page.locator("[data-access-path]").first();
      await expect(rootC).toHaveAttribute("data-athlete-id", ids.C);
      await expect(rootC).toHaveAttribute("data-access-path", "complimentary_team");
      await expect(athleteC.page.locator("[data-family-payment]")).toContainText("Complimentary team case. No payment is collected.");
      await expect(athleteC.page.locator("[data-fourteen-day-plan] [data-plan-basis]")).toContainText("no Athlete Graph measurement");
      await expectNoCheckout(athleteC.page, "complimentary family page");

      const probes: Array<[string, Session, string, string]> = [
        ["Family A guardian", guardianA, ids.B, boards.B],
        ["Family B athlete", athleteB, ids.A, boards.A],
        ["Family C athlete", athleteC, ids.A, boards.A],
      ];
      for (const [who, session, otherAthlete, otherBoard] of probes) {
        for (const response of [
          await session.page.request.get(`/api/recruiting-board/${encodeURIComponent(otherBoard)}`),
          await session.page.request.get(`/api/athletes/${otherAthlete}/intelligence`),
          await session.page.request.get(`/api/college-universe/research-saves?athleteId=${otherAthlete}`),
          ...(await Promise.all(LEDGER_DOWNLOADS.map((path) => session.page.request.get(path)))),
        ]) {
          expect([401, 403, 404], `${who}: ${new URL(response.url()).pathname} is denied`).toContain(response.status());
        }
      }
      await guardianA.page.goto("/dashboard/proof-sprint", { waitUntil: "domcontentloaded" });
      await expect(guardianA.page.locator("[data-athlete-id]").first()).toHaveAttribute("data-athlete-id", ids.A);
      await expect(guardianA.page.getByText(FAMILY_B.displayName)).toHaveCount(0);
      expectClean(athleteB, "Family B view");
      expectClean(athleteC, "Family C view");
    } finally {
      await close(guardianA);
      await close(athleteC);
      await close(athleteB);
    }
  });

  test("coach: limited to the support board; no case, payment, or operator access", async ({ browser }) => {
    const coach = await signIn(browser, coachEmail());
    const { page } = coach;
    try {
      await ensureCoachNotices(page);
      await page.goto("/dashboard/support-team", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "coach support board");
      await expect(page.getByText(/Paid in person|Refund of|Deposit of/)).toHaveCount(0);

      await gotoMayRedirect(page, "/dashboard/proof-sprint");
      await expect.poll(() => new URL(page.url()).pathname, { timeout: 15_000 }).not.toBe("/dashboard/proof-sprint");
      await expect(page.locator("[data-family-payment]")).toHaveCount(0);

      await page.goto("/dashboard/parent-summary", { waitUntil: "domcontentloaded" });
      await expect(page.locator("[data-family-payment]")).toHaveCount(0);
      await expect(page.getByText(/Paid in person|\$149\.00|\$150\.00|receipt/i)).toHaveCount(0);

      await gotoMayRedirect(page, QUEUE);
      await expect(page).toHaveURL(/\/proof-sprint-cases\/unlock/);
      for (const response of [
        ...(await Promise.all(LEDGER_DOWNLOADS.map((path) => page.request.get(path)))),
        await page.request.get(`/api/recruiting-board/${encodeURIComponent(boards.A)}`),
        await page.request.get(`/api/athletes/${ids.B}/intelligence`),
        await page.request.get(`/api/athletes/${ids.A}/intelligence`),
        await page.request.get(`/api/college-universe/research-saves?athleteId=${ids.A}`),
      ]) {
        expect([401, 403, 404], `coach: ${new URL(response.url()).pathname} is denied`).toContain(response.status());
      }
      expectClean(coach, "coach limits");
    } finally {
      await close(coach);
    }
  });
});
