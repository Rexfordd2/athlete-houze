/**
 * Isolated P3 QA browser matrix.
 *
 * Missing credentials or the archived preview host skip, or fail when
 * AH_AUTHENTICATED_ACCEPTANCE=required. A skip is not a pass. This file is
 * excluded from the default Playwright config.
 */
import { expect, test } from "@playwright/test";
import {
  acceptanceRunIsRequired,
  activeAthleteName,
  completeSetupIfOffered,
  expectNoLoadOrDenial,
  gateAuthenticatedAcceptance,
  signInWithAthleteRecord,
} from "../helpers/authenticated-acceptance";
import {
  P3_QA_ATHLETES,
  P3_QA_JOURNEYS,
  p3QaBaseUrlFailure,
  type P3QaAthleteFixture,
} from "../../src/lib/ops/p3-qa-fixtures";

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
] as const;

function athleteByKey(key: string): P3QaAthleteFixture {
  const athlete = P3_QA_ATHLETES.find((item) => item.key === key);
  if (!athlete) throw new Error(`Missing P3 QA fixture ${key}`);
  return athlete;
}

function requireP3QaTarget(): void {
  const failure = p3QaBaseUrlFailure(process.env.PLAYWRIGHT_BASE_URL);
  if (failure && acceptanceRunIsRequired()) {
    throw new Error(`P3 QA acceptance was required but cannot run. ${failure}`);
  }
  test.skip(failure !== null, `Blocked, not passed: ${failure ?? "target ready"}`);
  gateAuthenticatedAcceptance(["clerk", "athlete", "parent", "coach"]);
}

test.describe("P3 QA 14-journey acceptance", () => {
  test.beforeEach(() => {
    requireP3QaTarget();
  });

  test(P3_QA_JOURNEYS[0]!.title, async ({ browser }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete"]);
    const football = athleteByKey("football");
    const { context, page } = await signInWithAthleteRecord(browser, process.env.E2E_USER_A_EMAIL!.trim());
    try {
      await page.goto("/dashboard/setup", { waitUntil: "domcontentloaded" });
      await completeSetupIfOffered(page, football.displayName, {
        code: football.sport,
        position: football.position,
      });
      await expectNoLoadOrDenial(page, "new athlete setup");
      await expect(page.locator("[data-active-athlete]").first()).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test(P3_QA_JOURNEYS[1]!.title, async ({ browser }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete"]);
    const { context, page } = await signInWithAthleteRecord(browser, process.env.E2E_USER_A_EMAIL!.trim());
    try {
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(page).not.toHaveURL(/\/sign-in/);
      await expectNoLoadOrDenial(page, "returning session");
    } finally {
      await context.close();
    }
  });

  test(P3_QA_JOURNEYS[2]!.title, async ({ browser }) => {
    gateAuthenticatedAcceptance(["clerk", "parent"]);
    const guardian = await signInWithAthleteRecord(browser, process.env.E2E_USER_B_EMAIL!.trim());
    try {
      await guardian.page.goto("/dashboard/setup", { waitUntil: "domcontentloaded" });
      await completeSetupIfOffered(guardian.page, athleteByKey("basketball").displayName, {
        code: "basketball",
        position: "PG",
      });
      await guardian.page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      const names = guardian.page.locator("#active-athlete-select option");
      await expect(names.filter({ hasText: athleteByKey("basketball").displayName })).not.toHaveCount(0);
      await expect(names.filter({ hasText: athleteByKey("volleyball").displayName })).not.toHaveCount(0);
    } finally {
      await guardian.context.close();
    }
  });

  test(P3_QA_JOURNEYS[3]!.title, async ({ browser }) => {
    gateAuthenticatedAcceptance(["clerk", "coach"]);
    const { context, page } = await signInWithAthleteRecord(browser, process.env.E2E_USER_C_EMAIL!.trim());
    try {
      await page.goto("/dashboard/athlete-graph", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "coach graph");
      const body = await page.locator("body").innerText();
      expect(body).not.toContain("QA Basketball Lane");
      expect(body).not.toContain("QA Volleyball Lane");
    } finally {
      await context.close();
    }
  });

  test(P3_QA_JOURNEYS[4]!.title, async ({ browser }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete"]);
    const { context, page } = await signInWithAthleteRecord(browser, process.env.E2E_USER_A_EMAIL!.trim());
    try {
      await page.goto("/dashboard/athlete-graph", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "graph");
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(page).toHaveURL(/athlete-graph/);
    } finally {
      await context.close();
    }
  });

  test(P3_QA_JOURNEYS[5]!.title, async ({ browser }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete"]);
    const { context, page } = await signInWithAthleteRecord(browser, process.env.E2E_USER_A_EMAIL!.trim());
    try {
      await page.goto("/dashboard/recruiting-fitmap", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "fitmap");
      await expect(page.getByText(/football/i).first()).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test(P3_QA_JOURNEYS[6]!.title, async ({ browser }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete"]);
    const { context, page } = await signInWithAthleteRecord(browser, process.env.E2E_USER_A_EMAIL!.trim());
    try {
      await page.goto("/dashboard/recruiting-board", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "recruiting board");
    } finally {
      await context.close();
    }
  });

  test(P3_QA_JOURNEYS[7]!.title, async ({ browser }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete"]);
    const { context, page } = await signInWithAthleteRecord(browser, process.env.E2E_USER_A_EMAIL!.trim());
    try {
      await page.goto("/dashboard/recruiting-board/drafts", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: /message studio/i })).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test(P3_QA_JOURNEYS[8]!.title, async ({ browser }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete"]);
    const { context, page } = await signInWithAthleteRecord(browser, process.env.E2E_USER_A_EMAIL!.trim());
    try {
      await page.goto("/dashboard/autopilot", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "autopilot");
    } finally {
      await context.close();
    }
  });

  test(P3_QA_JOURNEYS[9]!.title, async ({ browser }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete", "coach"]);
    const coach = await signInWithAthleteRecord(browser, process.env.E2E_USER_C_EMAIL!.trim());
    try {
      await coach.page.goto("/dashboard/support-team", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(coach.page, "coach support team");
    } finally {
      await coach.context.close();
    }
  });

  test(P3_QA_JOURNEYS[10]!.title, async ({ browser }) => {
    gateAuthenticatedAcceptance(["clerk", "parent"]);
    const { context, page } = await signInWithAthleteRecord(browser, process.env.E2E_USER_B_EMAIL!.trim());
    try {
      const selector = page.locator("#active-athlete-select");
      await expect(selector).toBeVisible();
      const options = await selector.locator("option").allTextContents();
      expect(options.some((option) => option.includes("QA Basketball Lane"))).toBe(true);
      expect(options.some((option) => option.includes("QA Volleyball Lane"))).toBe(true);
      const first = await activeAthleteName(page);
      const other = options.find((option) => option.trim() && !option.includes(first));
      expect(other).toBeTruthy();
    } finally {
      await context.close();
    }
  });

  test(P3_QA_JOURNEYS[11]!.title, async ({ browser }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete"]);
    const { context, page } = await signInWithAthleteRecord(browser, process.env.E2E_USER_A_EMAIL!.trim());
    try {
      await page.goto("/dashboard/athlete-graph", { waitUntil: "domcontentloaded" });
      await context.setOffline(true);
      await page.reload({ waitUntil: "domcontentloaded" }).catch(() => undefined);
      await context.setOffline(false);
      await page.reload({ waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "offline retry");
    } finally {
      await context.close();
    }
  });

  test(P3_QA_JOURNEYS[12]!.title, async ({ browser }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete"]);
    const { context, page } = await signInWithAthleteRecord(browser, process.env.E2E_USER_A_EMAIL!.trim());
    try {
      for (const viewport of VIEWPORTS) {
        await page.setViewportSize(viewport);
        await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
        await expectNoLoadOrDenial(page, `${viewport.width} navigation`);
      }
    } finally {
      await context.close();
    }
  });

  test(P3_QA_JOURNEYS[13]!.title, async ({ browser }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete"]);
    const { context, page } = await signInWithAthleteRecord(browser, process.env.E2E_USER_A_EMAIL!.trim());
    try {
      await page.goto("/dashboard/intelligence", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "intelligence");
      const body = await page.locator("body").innerText();
      expect(body).not.toMatch(/\bConnected\b/);
    } finally {
      await context.close();
    }
  });
});
