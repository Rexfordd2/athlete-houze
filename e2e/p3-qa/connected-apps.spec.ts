/**
 * Connected Apps is a workspace destination for the selected athlete.
 * It projects that athlete's source inventory and never a Connect control
 * for a planned category.
 */
import { expect, test } from "@playwright/test";
import {
  activeAthleteName,
  expectNoLoadOrDenial,
  gateAuthenticatedAcceptance,
  selectFixtureAthleteIfNeeded,
  waitForReactHydration,
} from "../helpers/authenticated-acceptance";
import { createFreshAuthenticatedContextForExistingUser } from "../helpers/fresh-authenticated-context";
import { p3QaBaseUrlFailure } from "../../src/lib/ops/p3-qa-fixtures";

test.describe("P3 QA Connected Apps", () => {
  test.beforeEach(() => {
    const failure = p3QaBaseUrlFailure(process.env.PLAYWRIGHT_BASE_URL);
    test.skip(failure !== null, `Blocked, not passed: ${failure ?? ""}`);
    gateAuthenticatedAcceptance(["clerk", "athlete", "parent", "coach"]);
  });

  test("the selected athlete's directory is in the workspace and stays role-scoped", async ({
    browser,
  }) => {
    const athlete = await createFreshAuthenticatedContextForExistingUser(
      browser,
      process.env.E2E_USER_A_EMAIL!.trim(),
    );
    const guardian = await createFreshAuthenticatedContextForExistingUser(
      browser,
      process.env.E2E_USER_B_EMAIL!.trim(),
    );
    const coach = await createFreshAuthenticatedContextForExistingUser(
      browser,
      process.env.E2E_USER_C_EMAIL!.trim(),
    );
    try {
      await athlete.page.setViewportSize({ width: 390, height: 844 });
      await athlete.page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(athlete.page, "athlete home");
      const menu = athlete.page.getByRole("button", { name: "Open tools menu", exact: true });
      await waitForReactHydration(menu);
      await menu.click();
      const drawer = athlete.page.getByRole("dialog", { name: "Athlete tools" });
      await expect(drawer).toBeVisible();
      const mobileLink = drawer.getByRole("link", { name: "Connected Apps", exact: true });
      await mobileLink.focus();
      await athlete.page.keyboard.press("Enter");
      await athlete.page.waitForURL(/\/dashboard\/connected-apps/, { timeout: 30_000 });
      await expect(athlete.page.getByRole("heading", { name: "Connected Apps", level: 1 })).toBeVisible();
      await expect(athlete.page.locator("[data-connected-app]").first()).toBeVisible();
      const statuses = await athlete.page.locator("[data-connected-app-status]").allTextContents();
      expect(statuses.length).toBeGreaterThan(0);
      const planned = athlete.page.getByRole("listitem").filter({ hasText: "Planned" });
      await expect(planned.first()).toBeVisible();
      await expect(planned.getByRole("button", { name: /connect/i })).toHaveCount(0);
      await expect(planned.getByRole("link", { name: /connect/i })).toHaveCount(0);
      const body = (await athlete.page.locator("main").innerText()).toLowerCase();
      expect(body).not.toMatch(/\bhmac\b|password|api[_ ]key|bearer\s|secret[_ ]key|signing secret|client secret/);

      await athlete.page.setViewportSize({ width: 1440, height: 900 });
      await athlete.page.goto("/dashboard/connected-apps", { waitUntil: "domcontentloaded" });
      const desktopLink = athlete.page
        .getByRole("navigation", { name: "Athlete tools" })
        .getByRole("link", { name: "Connected Apps", exact: true });
      await expect(desktopLink).toBeVisible();

      await guardian.page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      if ((await activeAthleteName(guardian.page)) !== "QA Football Lane") {
        await selectFixtureAthleteIfNeeded(guardian.page, "QA Football Lane");
      }
      await guardian.page.goto("/dashboard/connected-apps", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(guardian.page, "guardian connected apps");
      await expect(guardian.page.locator("[data-connected-app='nil_roster']")).toHaveCount(1);

      await coach.page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await coach.page.waitForURL((url) => url.pathname !== "/dashboard", { timeout: 30_000 });
      if (!coach.page.url().includes("/dashboard/setup")) {
        const coachNav = coach.page.getByRole("navigation", { name: "Athlete tools" }).first();
        await expect(coachNav).toBeVisible();
        const offered = (await coachNav.getByRole("link").allTextContents())
          .map((name) => name.trim())
          .filter(Boolean);
        expect(offered).not.toContain("Connected Apps");
      }
      const denied = await coach.page.goto("/dashboard/connected-apps", { waitUntil: "domcontentloaded" });
      expect(denied?.status() ?? 200).toBeLessThan(500);
      await expect(coach.page.locator("[data-connected-app='nil_roster']")).toHaveCount(0);
    } finally {
      await coach.context.close();
      await guardian.context.close();
      await athlete.context.close();
    }
  });
});
