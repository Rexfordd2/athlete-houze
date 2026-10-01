/**
 * Two separate browser claims.
 *
 * A. On the real dashboard, Preview Athlete Reed's internal Houze work stays
 *    ahead of any ecosystem handoff. That pass is expected to have no card.
 *    It is not handoff-card layout acceptance.
 *
 * B. The real `EcosystemHandoffCard` is rendered from a preview-only route
 *    with a synthetic GameSpeed handoff built by `buildEcosystemHandoffs`.
 *    That pass fails if the card is absent. Business rules stay in the unit
 *    tests. A null launch URL does not prove a cross-site return; the
 *    launchable twin only checks target and rel, and the browser does not
 *    follow it.
 *
 * Requires Clerk credentials and a reachable deployment. Without them
 * `gateAuthenticatedAcceptance` skips with the exact list of what is missing, or
 * fails loudly under `AH_AUTHENTICATED_ACCEPTANCE=required`.
 */
import { expect, test } from "@playwright/test";
import {
  athleteEmail,
  expectNoLoadOrDenial,
  gateAuthenticatedAcceptance,
  signInWithAthleteRecord,
} from "../helpers/authenticated-acceptance";
import { formatOffenders, measureLayout } from "../helpers/measure-layout";

const WIDTHS = [
  { label: "390 (small phone)", width: 390, height: 844 },
  { label: "768 (tablet)", width: 768, height: 1024 },
  { label: "1440 (desktop)", width: 1440, height: 900 },
] as const;

const ACCEPTANCE_PATH = "/dashboard/acceptance/ecosystem-handoff";

const ANSWERS_BEFORE_ACTION = [
  "Why this now",
  "Done when",
  "Connection",
  "What comes back to Athlete Houze",
  "How you get back",
] as const;

function assertLayout(problems: string[], label: string) {
  expect(problems, label).toEqual([]);
}

test.describe("dashboard handoff precedence", () => {
  test("dashboard keeps internal athlete work ahead of ecosystem handoffs", async ({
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

        const steps = page.locator("[data-next-step-id]");
        await expect(
          steps,
          `Home names one next step at ${viewport.label}`,
        ).toHaveCount(1, { timeout: 60_000 });
        await expect(steps).toHaveAttribute("data-next-step-tier", /^(?!external_task$).+/);

        await expect(
          page.locator('[data-ecosystem-handoff="true"]'),
          `internal work leaves no external card at ${viewport.label}`,
        ).toHaveCount(0);
        await expect(page.getByText(/NIL Base/i)).toHaveCount(0);

        const layout = await measureLayout(page);
        assertLayout(
          [
            ...formatOffenders("overflow", layout.overflow),
            ...formatOffenders("clipped control", layout.clipped),
            ...formatOffenders("tap target", layout.targets),
          ],
          `Home with internal work lays out at ${viewport.label}`,
        );
      }
    } finally {
      await context.close().catch(() => undefined);
    }
  });
});

test.describe("ecosystem handoff card browser acceptance", () => {
  test("the synthetic GameSpeed card lays out at 390, 768, and 1440", async ({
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
        await page.goto(ACCEPTANCE_PATH, { waitUntil: "domcontentloaded" });
        await expectNoLoadOrDenial(page, `handoff acceptance at ${viewport.label}`);
        await expect(page).toHaveURL(new RegExp(`${ACCEPTANCE_PATH}$`));

        const card = page.locator(
          '[data-ecosystem-handoff="true"][data-handoff-launchable="false"]',
        );
        await expect(
          card,
          `the real handoff card renders at ${viewport.label}`,
        ).toBeVisible({ timeout: 60_000 });
        await expect(card).toHaveCount(1);

        await expect(card).toHaveAttribute("data-handoff-provider", "gamespeed");
        await expect(card.getByText("GameSpeed", { exact: true }).first()).toBeVisible();
        await expect(card.getByText("Run your GameSpeed baseline")).toBeVisible();
        for (const answer of ANSWERS_BEFORE_ACTION) {
          await expect(
            card.getByText(answer, { exact: false }),
            `${answer} is readable before the action at ${viewport.label}`,
          ).toBeVisible();
        }

        await expect(card).toHaveAttribute("data-handoff-connection", "not_connected");
        await expect(card).toHaveAttribute(
          "data-handoff-completion-evidence",
          "athlete_self_report_only",
        );
        await expect(
          card.getByText(/nothing comes back automatically/i),
          "a not-connected source does not promise a sync",
        ).toBeVisible();
        const sync = card.locator("dd").filter({
          hasText: /nothing comes back automatically/i,
        });
        expect(
          await sync.evaluate((element) => element.scrollWidth <= element.clientWidth + 1),
          `long sync copy wraps at ${viewport.label}`,
        ).toBe(true);

        await expect(card.locator('[data-handoff-manual-fallback="true"]')).toBeVisible();
        await expect(card.locator('[data-handoff-open="true"]')).toHaveCount(0);
        await expect(page.getByText(/NIL Base/i)).toHaveCount(0);

        const launchable = page.locator(
          '[data-ecosystem-handoff="true"][data-handoff-launchable="true"]',
        );
        const open = launchable.locator('[data-handoff-open="true"]');
        await expect(open).toBeVisible();
        await expect(open).toHaveAttribute("target", "_blank");
        await expect(open).toHaveAttribute("rel", /noopener/);
        await expect(open).toHaveAttribute(
          "href",
          "https://example.com/gamespeed-baseline",
        );

        await card.locator('[data-handoff-self-report="true"]').click();
        const note = card.locator('[data-handoff-self-report-note="true"]');
        await expect(note).toBeVisible();
        await expect(note).toContainText(/not confirmation that a result arrived/i);
        await expect(note).not.toContainText(/result arrived and your next step is complete/i);
        await expect(card).toHaveAttribute("data-handoff-id", "gamespeed:baseline_measurement");

        const layout = await measureLayout(page);
        assertLayout(
          [
            ...formatOffenders("overflow", layout.overflow),
            ...formatOffenders("clipped control", layout.clipped),
            ...formatOffenders("tap target", layout.targets),
          ],
          `handoff card lays out at ${viewport.label}`,
        );

        await page.screenshot({
          path: `test-results/ecosystem-handoff-${viewport.width}.png`,
          fullPage: true,
        });
      }
    } finally {
      await context.close().catch(() => undefined);
    }
  });
});
