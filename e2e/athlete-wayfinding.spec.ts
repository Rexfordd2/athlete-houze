/**
 * Signed-in first-time athlete wayfinding at 390 / 768 / 1440.
 *
 * Runs under `playwright.config.ts` against the preview Worker with the
 * synthetic Clerk athlete, like the retained-tool suite. It skips (never
 * passes) without credentials; set AH_AUTHENTICATED_ACCEPTANCE=required to
 * make missing credentials a failure.
 *
 * The fixture athlete may be brand new or already have a board, so each
 * assertion holds in both states: exactly one primary action, a Start Here
 * path that agrees with the emphasized step, and the first-run welcome only
 * when the athlete genuinely has not started.
 */
import { expect, test } from "@playwright/test";
import {
  athleteEmail,
  expectNoLoadOrDenial,
  gateAuthenticatedAcceptance,
  signInWithAthleteRecord,
} from "./helpers/authenticated-acceptance";

const WIDTHS = [390, 768, 1440] as const;
const EXTERNAL_STATUSES = ["Connected", "Not connected", "Planned"];

for (const width of WIDTHS) {
  test.describe(`signed-in athlete at ${width}px`, () => {
    test("wayfinding: /experience, one next action, and honest app status", async ({
      browser,
    }, info) => {
      gateAuthenticatedAcceptance(["clerk", "athlete"]);

      const { context, page } = await signInWithAthleteRecord(browser, athleteEmail());
      try {
        await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });

        // --- The retired bookmark goes straight to the workspace -----------
        await page.goto("/experience", { waitUntil: "domcontentloaded" });
        await page.waitForURL(/\/dashboard(\?|$)/, { timeout: 60_000 });
        await expect(page.locator("[data-experience-transition]")).toHaveCount(0);

        // --- Home: one visually primary action ------------------------------
        await expectNoLoadOrDenial(page, "Home");
        const main = page.locator("#main, main").first();
        await expect(main.locator("[data-primary-action='true']")).toHaveCount(1);
        await expect(main.locator("[data-next-step-id]")).toHaveCount(1);

        const card = main.locator("[data-next-step-id]");
        await expect(card.getByText("Do this next")).toBeVisible();
        await expect(card.getByText(/^Done when:/)).toBeVisible();
        await expect(card.locator("[data-primary-action='true']")).toBeVisible();

        const startHere = main.locator("[data-start-here='true']");
        if ((await startHere.count()) > 0) {
          await expect(startHere.locator("[aria-current='step']")).toHaveCount(1);
          await expect(startHere.locator("a, button")).toHaveCount(0);
          const firstRun = await startHere.getAttribute("data-first-run");
          const stepId = (await card.getAttribute("data-next-step-id")) ?? "";
          if (firstRun === "true") {
            await expect(startHere.getByRole("heading", { name: "Start here" })).toBeVisible();
            expect(stepId).toMatch(/^recruiting:/);
          } else {
            await expect(startHere.getByRole("heading", { name: "Your path" })).toBeVisible();
          }
        }
        await page.screenshot({
          path: `test-results/wayfinding/screens/signed-in-${width}-home.png`,
          fullPage: true,
        });

        // Following the one action must not dead-end.
        const href = await card.locator("[data-primary-action='true']").getAttribute("href");
        expect(href, "primary action destination").toBeTruthy();
        const destination = await page.request.get(href!);
        expect(destination.status(), `primary action -> ${href}`).toBeLessThan(400);

        // --- External apps never falsely show Connected -------------------
        await page.goto("/dashboard/athlete-graph?tab=sources", {
          waitUntil: "domcontentloaded",
        });
        await expectNoLoadOrDenial(page, "Athlete Graph sources");
        const cards = page.locator("[data-external-product]");
        const total = await cards.count();
        expect(total, "external product cards render").toBeGreaterThan(0);
        for (let index = 0; index < total; index += 1) {
          const item = cards.nth(index);
          const status = (await item.getAttribute("data-external-status")) ?? "";
          expect(EXTERNAL_STATUSES).toContain(status);
          if (status !== "Connected") {
            await expect(item.getByText("No data is syncing automatically yet.")).toBeVisible();
          }
          if (status === "Not connected") {
            await expect(item.getByText("What this tool does")).toBeVisible();
            await expect(
              item.getByText("When Athlete Houze may ask you to use it"),
            ).toBeVisible();
          }
        }
        // Planned products can never be Connected.
        for (const planned of ["nil_base", "athlete_ledger"]) {
          await expect(
            page.locator(`[data-external-product='${planned}']`),
          ).toHaveAttribute("data-external-status", "Planned");
        }
        info.annotations.push({ type: "width", description: String(width) });
      } finally {
        await context.close().catch(() => undefined);
      }
    });
  });
}
