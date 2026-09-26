/**
 * External Task Handoff Contract, measured in a browser at 390 / 768 / 1440.
 *
 * The contract's logic is proven deterministically in
 * `src/lib/ecosystem-handoff/first-time-athlete-acceptance.test.ts`. What only a
 * browser can establish is here: that the card lays out without horizontal
 * overflow, that its controls stay tappable at 390, and that no clip hides the
 * explanation an athlete is supposed to read before leaving.
 *
 * The assertions are written to hold in both states an athlete can legitimately
 * be in. A first-time athlete with blocking recruiting work has *no* outbound
 * card, and that is correct — Athlete Houze is the ecosystem home, so nothing
 * sends them out on day one. In that case the spec asserts the absence is real
 * rather than reporting a pass it did not earn.
 *
 * Requires Clerk credentials and a reachable deployment. Without them
 * `gateAuthenticatedAcceptance` skips with the exact list of what is missing, or
 * fails loudly under `AH_AUTHENTICATED_ACCEPTANCE=required`.
 */
import { expect, test, type Page } from "@playwright/test";
import {
  athleteEmail,
  expectNoLoadOrDenial,
  gateAuthenticatedAcceptance,
  signInWithAthleteRecord,
} from "../helpers/authenticated-acceptance";
import { formatOffenders, measureLayout } from "../helpers/measure-layout";

/** The three widths the contract is accepted at. */
const WIDTHS = [
  { label: "390 (small phone)", width: 390, height: 844 },
  { label: "768 (tablet)", width: 768, height: 1024 },
  { label: "1440 (desktop)", width: 1440, height: 900 },
] as const;

/** Every answer the athlete must be able to read before leaving. */
const FIVE_ANSWERS = [
  "Why this now",
  "Done when",
  "Connection",
  "What comes back to Athlete Houze",
  "How you get back",
] as const;

function handoffCard(page: Page) {
  return page.locator('[data-ecosystem-handoff="true"]').first();
}

test.describe("Ecosystem external task handoff", () => {
  test("an outbound task explains itself and lays out at 390, 768, and 1440", async ({
    browser,
  }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete"]);

    const { context, page } = await signInWithAthleteRecord(
      browser,
      athleteEmail(),
    );

    try {
      for (const viewport of WIDTHS) {
        await page.setViewportSize({
          width: viewport.width,
          height: viewport.height,
        });
        await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
        await expectNoLoadOrDenial(page, `Home at ${viewport.label}`);

        // One primary next step, at every width.
        const step = page.locator("[data-next-step-id]").first();
        await expect(
          step,
          `Home names a next step at ${viewport.label}`,
        ).toBeVisible({ timeout: 60_000 });
        await expect(page.locator("[data-next-step-id]")).toHaveCount(1);

        const tier = await step.getAttribute("data-next-step-tier");
        const card = handoffCard(page);
        const hasHandoff = await card.isVisible().catch(() => false);

        if (!hasHandoff) {
          /*
           * No outbound card. That is only correct if the step is Houze-internal;
           * an `external_task` tier with no card would be the real defect.
           */
          expect(
            tier,
            `no handoff card at ${viewport.label}, so the step must be internal`,
          ).not.toBe("external_task");
          // NIL Base must not have leaked in as something to go explore.
          await expect(page.getByText(/NIL Base/i)).toHaveCount(0);
          continue;
        }

        // 3. Understand the task before leaving.
        for (const answer of FIVE_ANSWERS) {
          await expect(
            card.getByText(answer, { exact: false }),
            `${answer} is readable at ${viewport.label}`,
          ).toBeVisible();
        }

        // 4. Accurate sync status, drawn from the athlete's own connection.
        const connection = await card.getAttribute("data-handoff-connection");
        expect(
          connection,
          `connection status at ${viewport.label}`,
        ).toMatch(/^(connected|not_connected|planned)$/);
        if (connection !== "connected") {
          await expect(
            card.getByText(/nothing comes back automatically|not yet|^No\./i).first(),
            "a source that is not connected does not promise a sync",
          ).toBeVisible();
        }

        // 5. A way back, whether or not a link exists.
        const launchable = await card.getAttribute("data-handoff-launchable");
        if (launchable === "true") {
          const open = card.locator('[data-handoff-open="true"]');
          await expect(open).toBeVisible();
          await expect(open).toHaveAttribute("target", "_blank");
          await expect(open).toHaveAttribute("rel", /noopener/);
        } else {
          // 7. A useful manual fallback, never a dead control.
          await expect(
            card.locator('[data-handoff-manual-fallback="true"]'),
            `an unavailable integration falls back to instructions at ${viewport.label}`,
          ).toBeVisible();
          await expect(card.locator('[data-handoff-open="true"]')).toHaveCount(0);
        }

        // 8. NIL Base is never presented as a generic app.
        expect(
          await card.getAttribute("data-handoff-provider"),
          "an emphasized outbound task is never a NIL Base errand",
        ).not.toBe("nil_base");

        // Layout: nothing overflows, nothing is clipped, controls stay tappable.
        const layout = await measureLayout(page);
        const problems = [
          ...formatOffenders("overflow", layout.overflow),
          ...formatOffenders("clipped control", layout.clipped),
          ...formatOffenders("tap target", layout.targets),
        ];
        expect(
          problems,
          `Home with an outbound task lays out at ${viewport.label}`,
        ).toEqual([]);
        await page.screenshot({
          path: `test-results/ecosystem-handoff-${viewport.width}.png`,
          fullPage: true,
        });
      }
    } finally {
      await context.close().catch(() => undefined);
    }
  });

  test("a self report does not complete the athlete's next step", async ({
    browser,
  }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete"]);

    const { context, page } = await signInWithAthleteRecord(
      browser,
      athleteEmail(),
    );

    try {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Home");

      const step = page.locator("[data-next-step-id]").first();
      await expect(step).toBeVisible({ timeout: 60_000 });
      const stepBefore = await step.getAttribute("data-next-step-id");

      const card = handoffCard(page);
      if (!(await card.isVisible().catch(() => false))) {
        /*
         * This athlete has no outbound task, which is a valid state and is not
         * skipped past: with no handoff card there is no self-report control, so
         * the claim under test is that no such control exists to be clicked.
         */
        expect(
          await step.getAttribute("data-next-step-tier"),
          "no handoff card means the step is Houze-internal",
        ).not.toBe("external_task");
        await expect(
          page.locator('[data-handoff-self-report="true"]'),
          "no outbound task means no self-report control anywhere on Home",
        ).toHaveCount(0);
        return;
      }

      await card.locator('[data-handoff-self-report="true"]').click();

      // The honesty clause appears, and it does not claim a result arrived.
      const note = card.locator('[data-handoff-self-report-note="true"]');
      await expect(note).toBeVisible();
      await expect(note).toContainText(/not confirmation that a result arrived/i);

      await page.reload({ waitUntil: "domcontentloaded" });
      const stepAfter = await page
        .locator("[data-next-step-id]")
        .first()
        .getAttribute("data-next-step-id");
      expect(
        stepAfter,
        "a self report is not evidence, so the same step is still outstanding",
      ).toBe(stepBefore);
    } finally {
      await context.close().catch(() => undefined);
    }
  });
});
