/**
 * The authenticated half of the retained-tool accessibility pass — the file
 * that replaces `test.skip(true)`.
 *
 * `e2e/a11y/retained-tools.spec.ts` can prove a route exists and fails closed,
 * but a redirect is not a usable screen. This signs a synthetic athlete in
 * against the preview deployment and scans each retained tool *with that
 * athlete's real records in it*, at every width the product decision names,
 * for blocking axe violations, boxes past the viewport, clipped controls, and
 * undersized touch targets. Records are synthetic preview data, not live
 * recruiting evidence.
 */
import { expect, test } from "@playwright/test";
import { expectNoBlockingAxeViolations } from "../helpers/axe-blocking";
import { formatOffenders, measureLayout } from "../helpers/measure-layout";
import {
  athleteEmail,
  expectNoLoadOrDenial,
  gateAuthenticatedAcceptance,
  signInWithAthleteRecord,
} from "../helpers/authenticated-acceptance";

/** Widths the product decision requires the tools to hold up at. */
const REQUIRED_WIDTHS = [
  { width: 1440, height: 900, name: "desktop 1440" },
  { width: 768, height: 1024, name: "tablet 768" },
  { width: 390, height: 844, name: "phone 390" },
  { width: 320, height: 640, name: "small phone 320" },
];

/**
 * Home and the eight tools, in navigation order.
 *
 * `targets` is off for the two document surfaces that render dense recruiting
 * tables, matching `scripts/measure-overflow.ts`: a table cell control there is
 * inside a horizontal scroll strip whose row height is the table's, and the
 * measurement helper already exempts scroller contents, so the flag only keeps
 * the two lists honest about which surfaces the 44px rule is enforced on.
 */
const RETAINED_TOOLS = [
  {
    path: "/dashboard",
    name: "Home",
    targets: true,
    ready: /your next step|emphasized|do this next/i,
  },
  {
    path: "/dashboard/recruiting-board",
    name: "Recruiting Board",
    targets: true,
    ready: /recruiting board|best 25|build your board/i,
  },
  {
    path: "/dashboard/recruiting-fitmap",
    name: "Recruiting FitMap",
    targets: true,
    ready: /fitmap|programs|shortlist/i,
  },
  {
    path: "/dashboard/athlete-graph",
    name: "Athlete Graph",
    targets: true,
    ready: /athlete graph|saved identity|add a measurement/i,
  },
  {
    path: "/dashboard/intelligence",
    name: "Intelligence",
    targets: true,
    ready: /intelligence/i,
  },
  {
    path: "/dashboard/passport",
    name: "Athlete Passport",
    targets: true,
    ready: /passport/i,
  },
  {
    path: "/dashboard/autopilot",
    name: "AI Autopilot",
    targets: true,
    ready: /your next step|generate my first plan/i,
  },
  {
    path: "/dashboard/support-team",
    name: "Parent/Coach Board",
    targets: true,
    ready: /open requests|parent\/coach|check-in/i,
  },
  {
    path: "/dashboard/highlights",
    name: "Highlight Library",
    targets: false,
    ready: /highlight library|clips/i,
  },
];

test.describe("populated retained tools", () => {
  test("every tool opens on a working screen with no blocking violations", async ({
    browser,
  }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete"]);

    const { context, page } = await signInWithAthleteRecord(
      browser,
      athleteEmail(),
    );

    try {
      for (const tool of RETAINED_TOOLS) {
        await page.setViewportSize({ width: 1440, height: 900 });
        const response = await page.goto(tool.path, { waitUntil: "load" });
        expect(response?.status(), `${tool.name} HTTP status`).toBeLessThan(400);

        // The screen the athlete actually landed on, not a denial or a
        // redirect back to the gateway.
        await expectNoLoadOrDenial(page, tool.name);
        await expect(
          page.getByRole("heading", { level: 1 }),
          `${tool.name} has one H1`,
        ).toHaveCount(1);
        await expect(
          page.getByText(tool.ready).first(),
          `${tool.name} shows populated tool content, not an empty/error shell`,
        ).toBeVisible();

        await expectNoBlockingAxeViolations(page, `${tool.name} populated`);

        for (const size of REQUIRED_WIDTHS) {
          await page.setViewportSize({ width: size.width, height: size.height });
          // Re-measure after reflow rather than after navigation, since the
          // clipped-control defects this catches only appear once the
          // container has narrowed.
          await page.waitForTimeout(150);

          const { overflow, targets, clipped } = await measureLayout(page);
          const label = `${tool.name} at ${size.name}`;
          expect(
            formatOffenders("past viewport", overflow),
            `${label} overflow`,
          ).toEqual([]);
          expect(
            formatOffenders("clipped", clipped),
            `${label} clipped controls`,
          ).toEqual([]);
          if (tool.targets) {
            expect(
              formatOffenders("target", targets),
              `${label} touch targets`,
            ).toEqual([]);
          }
        }
      }
    } finally {
      await context.close().catch(() => undefined);
    }
  });

  test("the mobile drawer is a keyboard-usable dialog at 320px on a populated screen", async ({
    browser,
  }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete"]);

    const { context, page } = await signInWithAthleteRecord(
      browser,
      athleteEmail(),
    );

    try {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto("/dashboard", { waitUntil: "load" });

      const trigger = page.getByRole("button", { name: "Open tools menu" });
      await expect(trigger).toBeVisible();
      await trigger.click();

      const dialog = page.getByRole("dialog", { name: "Athlete tools" });
      await expect(dialog).toBeVisible();

      // A close control inside the dialog, which is the part 320px needs:
      // the panel is the full viewport width, so no backdrop is left to tap.
      await expect(
        dialog.getByRole("button", { name: "Close tools menu" }),
      ).toBeVisible();

      // Focus is contained. Tabbing past the last item wraps back inside
      // instead of reaching the page behind the overlay.
      const insideCount = await dialog.locator("a[href], button").count();
      for (let i = 0; i < insideCount + 2; i += 1) {
        await page.keyboard.press("Tab");
        const contained = await dialog.evaluate((node) =>
          node.contains(document.activeElement),
        );
        expect(contained, `focus stays in the dialog after ${i + 1} tabs`).toBe(
          true,
        );
      }

      // Escape closes it and hands focus back to the trigger, which is only
      // possible because teardown lifts `inert` before focusing.
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Open tools menu" })).toBeFocused();

      // Every destination it offered is one this viewer may open.
      await page.getByRole("button", { name: "Open tools menu" }).click();
      await expect(dialog).toBeVisible();
      const hrefs = (
        await dialog.getByRole("link").evaluateAll((nodes) =>
          nodes.map((node) => (node as HTMLAnchorElement).getAttribute("href")),
        )
      ).filter((href): href is string => Boolean(href));
      expect(hrefs.length, "drawer offers destinations").toBeGreaterThan(1);
      for (const href of hrefs) {
        const response = await page.request.get(href);
        expect(response.status(), `drawer destination ${href}`).toBeLessThan(400);
      }
    } finally {
      await context.close().catch(() => undefined);
    }
  });
});
