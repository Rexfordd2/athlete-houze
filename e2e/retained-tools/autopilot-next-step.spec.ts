/**
 * Scenario 5 — Home and Autopilot name the same next step, an action can be
 * finished from either, progress survives a refresh, and the athlete is never
 * offered their own approval.
 *
 * Before this branch the two surfaces computed their own idea of "next": Home
 * read a recruiting action while Autopilot read the first row of a separately
 * loaded queue, so the same athlete was told two different things. They now
 * consume one server-side model with explicit precedence and stable ids, which
 * is what makes the equality assertion below meaningful.
 */
import { expect, test, type Page } from "@playwright/test";
import {
  athleteEmail,
  expectNoLoadOrDenial,
  gateAuthenticatedAcceptance,
  signInWithAthleteRecord,
} from "../helpers/authenticated-acceptance";

async function emphasizedStep(
  page: Page,
): Promise<{ id: string; tier: string } | null> {
  const card = page.locator("[data-next-step-id]").first();
  if (!(await card.isVisible().catch(() => false))) return null;
  return {
    id: (await card.getAttribute("data-next-step-id")) ?? "",
    tier: (await card.getAttribute("data-next-step-tier")) ?? "",
  };
}

test.describe("Autopilot next step", () => {
  test("Home and Autopilot agree, the action can be finished, and the athlete cannot approve it", async ({
    browser,
  }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete"]);

    const { context, page } = await signInWithAthleteRecord(
      browser,
      athleteEmail(),
    );

    try {
      await page.goto("/dashboard/autopilot", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Autopilot");
      await expect(
        page.getByRole("heading", { level: 1, name: /your next step/i }),
      ).toBeVisible();

      // --- A plan exists, generated only on request -----------------------
      const generate = page.getByRole("button", {
        name: /generate my first plan|regenerate plan/i,
      });
      if (
        (await emphasizedStep(page)) === null &&
        (await generate.isVisible().catch(() => false))
      ) {
        await generate.click();
        await expect(page.locator("[data-next-step-id]").first()).toBeVisible({
          timeout: 90_000,
        });
      }

      const autopilotStep = await emphasizedStep(page);
      expect(
        autopilotStep,
        "Autopilot names a next step once a plan exists",
      ).not.toBeNull();

      // --- The same step, by id, on Home ----------------------------------
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      const homeStep = await emphasizedStep(page);
      expect(homeStep?.id, "Home and Autopilot emphasize one step").toBe(
        autopilotStep!.id,
      );
      expect(homeStep?.tier, "and place it in the same tier").toBe(
        autopilotStep!.tier,
      );

      // Home shows the step once, not once as a next action and again in the
      // queue below it.
      await expect(page.locator("[data-next-step-id]")).toHaveCount(1);

      // --- The athlete is not their own reviewer --------------------------
      const emphasized = page.locator("[data-next-step-id]").first();
      await expect(
        emphasized.getByRole("button", { name: /^approve$/i }),
        "an athlete cannot approve their own work",
      ).toHaveCount(0);
      await expect(
        emphasized.getByRole("button", { name: /^reject$/i }),
      ).toHaveCount(0);

      // --- A saved Autopilot action must be submitted or completed --------
      await page.goto("/dashboard/autopilot", { waitUntil: "domcontentloaded" });
      const generateAgain = page.getByRole("button", {
        name: /generate my first plan|regenerate plan/i,
      });
      if (await generateAgain.isVisible().catch(() => false)) {
        await generateAgain.click();
        await expect(page.locator("[data-next-step-id]").first()).toBeVisible({
          timeout: 90_000,
        });
      }

      const finish = page.getByRole("button", {
        name: /^(complete|submit for review)$/i,
      }).first();
      await expect(
        finish,
        "an actionable Autopilot task must be present so submit/complete is mandatory",
      ).toBeVisible({ timeout: 60_000 });
      const before = (await emphasizedStep(page))?.id;
      await finish.click();
      await page.reload({ waitUntil: "domcontentloaded" });
      const after = await emphasizedStep(page);
      expect(
        after?.id,
        "finishing the emphasized action advances or records the decision",
      ).toBeTruthy();
      if (before && after?.id === before) {
        await expect(
          page.getByText(/submitted|completed|waiting on a reviewer/i).first(),
        ).toBeVisible();
      }

      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      const homeAfter = await emphasizedStep(page);
      expect(homeAfter?.id ?? null).toBe(after?.id ?? null);

      // --- Provenance is recorded, never inferred from a configured model --
      await page.goto("/dashboard/autopilot", { waitUntil: "domcontentloaded" });
      await expect(
        page.getByText(/openai|anthropic|gpt-|claude-/i),
        "no provider name is presented as the source of a recommendation",
      ).toHaveCount(0);
    } finally {
      await context.close().catch(() => undefined);
    }
  });
});
