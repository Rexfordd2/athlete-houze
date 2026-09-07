import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { formatOffenders, measureLayout } from "../helpers/measure-layout";

/**
 * Accessibility and responsive acceptance for the retained customer tools.
 *
 * What this file can honestly cover without credentials:
 *
 * - **Highlight Library** reads no athlete data, no session, and no database,
 *   so it renders fully and is checked with axe, at every required width, in
 *   its empty, filtered, and clip-detail states.
 * - **Every other retained tool** is checked for route existence and for
 *   failing closed: an anonymous visitor is redirected and no tool content
 *   leaks. The axe pass over their populated states needs a Clerk test
 *   identity and a preview `DATABASE_URL`; without those, those checks skip
 *   with the reason rather than being faked against mock data.
 *
 * `CLERK_SECRET_KEY` also decides which behavior is even possible: without it
 * `src/middleware.ts` deliberately stays on the www→apex path and cannot run
 * `auth.protect()`, so the fail-closed assertions skip instead of asserting
 * something the build cannot do.
 */

const CLERK_CONFIGURED = Boolean(process.env.CLERK_SECRET_KEY?.trim());

/** Widths the product decision requires the tools to hold up at. */
const REQUIRED_WIDTHS = [
  { width: 1440, height: 900, name: "desktop 1440" },
  { width: 768, height: 1024, name: "tablet 768" },
  { width: 390, height: 844, name: "phone 390" },
  { width: 320, height: 640, name: "small phone 320" },
];

const HIGHLIGHTS = "/dashboard/highlights";

/**
 * The retained customer tools, in navigation order. Home and the other eight
 * resolve an athlete record, so an anonymous visit redirects.
 */
const RETAINED_TOOLS = [
  { path: "/dashboard", name: "Home" },
  { path: "/dashboard/recruiting-board", name: "Recruiting Board" },
  { path: "/dashboard/recruiting-fitmap", name: "Recruiting FitMap" },
  { path: "/dashboard/athlete-graph", name: "Athlete Graph" },
  { path: "/dashboard/intelligence", name: "Intelligence" },
  { path: "/dashboard/passport", name: "Athlete Passport" },
  { path: "/dashboard/autopilot", name: "AI Autopilot" },
  { path: "/dashboard/support-team", name: "Parent/Coach Board" },
  { path: HIGHLIGHTS, name: "Highlight Library" },
];

/** Nested workflows that must still resolve after leaving top-level nav. */
const NESTED_WORKFLOWS = [
  "/dashboard/recruiting-board/drafts",
  "/dashboard/recruiting-board/plan",
  "/dashboard/recruiting-fitmap/colleges",
  "/dashboard/recruiting-fitmap/shortlist",
  "/dashboard/recruiting-fitmap/compare",
  "/dashboard/parent-summary",
  "/dashboard/profile",
  "/dashboard/progress",
  "/dashboard/journey",
  "/dashboard/proof-sprint",
];

/** Deprecated customer surfaces keep working URLs through alias redirects. */
const PRESERVED_ALIASES = ["/dashboard/fitmap", "/dashboard/recruiter-map"];

const BLOCKING = new Set(["critical", "serious"]);

function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(String(error)));
  return errors;
}

function meaningfulConsoleErrors(errors: string[]): string[] {
  return errors.filter(
    (text) =>
      !/favicon|third-party cookie|Download the React DevTools/i.test(text) &&
      !/clerk\.athletehouze\.com|accounts\.athletehouze\.com/i.test(text) &&
      !/Failed to load resource: the server responded with a status of 400/i.test(
        text,
      ),
  );
}

async function expectNoBlockingViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  const blocking = results.violations.filter((v) => BLOCKING.has(v.impact ?? ""));
  const minor = results.violations.filter((v) => !BLOCKING.has(v.impact ?? ""));

  if (minor.length > 0) {
    console.log(
      `[a11y:minor] ${label}: ${minor
        .map((v) => `${v.id}(${v.impact}, ${v.nodes.length})`)
        .join(", ")}`,
    );
  }

  expect(
    blocking.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      targets: v.nodes.map((node) => node.target.join(" ")),
    })),
    `${label} blocking violations`,
  ).toEqual([]);
}

/** Skip rather than assert nothing when the surface is behind a live gate. */
async function openHighlightLibrary(page: Page, path: string): Promise<void> {
  const response = await page.goto(path, { waitUntil: "load" });
  expect(response?.status(), `${path} HTTP status`).toBeLessThan(400);
  test.skip(
    /sign-in|accounts\./i.test(page.url()),
    "Highlight Library is behind the Clerk gate in this build; a signed-in axe pass needs a Clerk test identity",
  );
}

test.describe("Highlight Library accessibility", () => {
  test("has no critical or serious violations and reports its own limits", async ({
    page,
  }) => {
    const consoleErrors = collectConsoleErrors(page);
    await openHighlightLibrary(page, HIGHLIGHTS);

    // One H1, and the filter toolbar leads the results.
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.getByRole("form", { name: /filter highlights/i })).toBeVisible();
    await expect(page.getByLabel("Search")).toBeVisible();
    await expect(page.getByLabel("Position")).toBeVisible();
    await expect(page.getByLabel("Class")).toBeVisible();
    await expect(page.getByLabel("Source")).toBeVisible();

    // The hashtag control renders because curated posts now carry tags; how
    // the catalog's coverage was reached belongs to the maintenance doc, not
    // to a family's screen.
    await expect(page.getByLabel(/hashtag on the post/i)).toBeVisible();
    await expect(page.getByText(/API credential/i)).toHaveCount(0);

    // No ranking is claimed without a named ranking source.
    await expect(page.getByText("Featured film").first()).toBeVisible();

    await expectNoBlockingViolations(page, HIGHLIGHTS);
    expect(meaningfulConsoleErrors(consoleErrors), "console errors").toEqual([]);
  });

  test("loads no third-party player until the viewer asks for one", async ({
    page,
  }) => {
    const thirdParty: string[] = [];
    page.on("request", (request) => {
      const url = request.url();
      if (/hudl\.com|twitter\.com|twimg\.com|x\.com/i.test(url)) {
        thirdParty.push(url);
      }
    });

    await openHighlightLibrary(page, HIGHLIGHTS);
    await page.waitForTimeout(1500);

    expect(thirdParty, "third-party requests before interaction").toEqual([]);

    // The player is offered as an explicit action, with the source link beside it.
    await expect(
      page.getByRole("button", { name: /load (hudl|x) player/i }).first(),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /open on (hudl|x)/i }).first()).toBeVisible();
  });

  test("filtering and selecting a clip are shareable URLs that survive a reload", async ({
    page,
  }) => {
    await openHighlightLibrary(page, `${HIGHLIGHTS}?source=x`);

    // Only X clips remain, and the filter is reflected back in the control.
    await expect(page.getByLabel("Source")).toHaveValue("x");
    const cards = page
      .getByRole("list", { name: /matching clips|all clips/i })
      .getByRole("link");
    expect(await cards.count()).toBeGreaterThan(0);

    // Selecting a clip keeps the filter in the URL.
    await cards.first().click();
    await page.waitForURL(/clip=/);
    expect(page.url()).toContain("source=x");

    await page.reload({ waitUntil: "load" });
    await expect(page.getByLabel("Source")).toHaveValue("x");
    await expectNoBlockingViolations(page, `${HIGHLIGHTS} clip detail`);
  });

  for (const viewport of REQUIRED_WIDTHS.filter((w) => w.width <= 390)) {
    test(`selecting a reel at ${viewport.name} lands on the player, not the catalog`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await openHighlightLibrary(page, HIGHLIGHTS);

      const reels = page
        .getByRole("list", { name: /matching clips|all clips/i })
        .getByRole("link");
      // The second reel is never the default selection.
      await reels.nth(1).click();
      await page.waitForURL(/clip=/);

      const heading = page.locator("#highlight-player");
      await expect(heading).toBeVisible();

      // The fragment target takes focus, so the next Tab continues from the
      // player rather than from the top of the page.
      await expect(heading).toBeFocused();

      // And the player itself is on screen without scrolling further.
      const inView = await page.evaluate(() => {
        const button = document.querySelector<HTMLElement>(
          "#highlight-detail button",
        );
        if (!button) return false;
        const box = button.getBoundingClientRect();
        return box.top >= 0 && box.bottom <= window.innerHeight;
      });
      expect(inView, "player control within the viewport").toBe(true);
    });
  }

  test("switching clips resets the player instead of keeping the last one", async ({
    page,
  }) => {
    await openHighlightLibrary(page, HIGHLIGHTS);

    const reels = page
      .getByRole("list", { name: /matching clips|all clips/i })
      .getByRole("link");

    for (const index of [0, 1, 2]) {
      await reels.nth(index).click();
      await page.waitForURL(/clip=/);

      // Every selection starts from the explicit load prompt: no leftover
      // iframe or X widget from the clip before it.
      await expect(
        page.getByRole("button", { name: /load (hudl|x) player/i }),
      ).toBeVisible();
      await expect(page.locator("#highlight-detail iframe")).toHaveCount(0);
      await expect(page.locator("#highlight-detail blockquote")).toHaveCount(0);

      // Heading, source link, and title all describe the same clip.
      const heading = await page.locator("#highlight-player").textContent();
      const source = await page
        .getByRole("link", { name: /open on (hudl|x)/i })
        .first()
        .getAttribute("href");
      expect(heading?.trim(), "player heading").toBeTruthy();
      expect(source, "source link").toMatch(/^https:\/\/(www\.hudl\.com|x\.com)\//);
    }
  });

  test("a stale clip link says so instead of showing another athlete", async ({
    page,
  }) => {
    await openHighlightLibrary(page, `${HIGHLIGHTS}?clip=removed-clip-id`);
    await expect(page.getByText(/no longer in the library/i)).toBeVisible();
  });

  test("an over-narrow filter explains itself instead of showing a blank page", async ({
    page,
  }) => {
    await openHighlightLibrary(page, `${HIGHLIGHTS}?q=zzzz-no-such-athlete`);
    await expect(page.getByText(/no clips match these filters/i)).toBeVisible();
    await expect(page.getByRole("link", { name: /show all clips/i })).toBeVisible();
  });

  for (const viewport of REQUIRED_WIDTHS) {
    test(`holds up at ${viewport.name} with nothing clipped and no small targets`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await openHighlightLibrary(page, HIGHLIGHTS);

      /*
       * Measured per box, not from `documentElement.scrollWidth`: the global
       * `body { overflow-x: hidden }` and the mobile-safety wrappers make a
       * document-level scroll check read clean no matter what is clipped, so it
       * cannot fail. `docOverflow` is asserted to be the flat 0 it always is,
       * which is the point — it is reported here only so a future reader sees
       * that the real signal is the element walk.
       */
      const { overflow, targets, clipped, docOverflow } = await measureLayout(page);
      expect(docOverflow, "document-level scroll check (known to be blind)").toBe(0);
      expect(
        formatOffenders("past viewport", overflow),
        `${viewport.name} boxes past the viewport`,
      ).toEqual([]);
      expect(
        formatOffenders("clipped", clipped),
        `${viewport.name} controls cut off by a clip`,
      ).toEqual([]);
      expect(
        formatOffenders("target", targets),
        `${viewport.name} controls under 44px`,
      ).toEqual([]);
    });
  }

  test("the mobile tool drawer opens over the whole viewport, not inside the header", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openHighlightLibrary(page, HIGHLIGHTS);

    await page.getByRole("button", { name: /open tools menu/i }).click();
    const drawer = page.getByRole("dialog", { name: "Athlete tools" });
    await expect(drawer).toBeVisible();

    // The header is backdrop-blurred, which makes it a containing block for
    // `fixed` children. If the overlay is ever un-portalled it silently sizes
    // to the header instead of the viewport and the menu collapses.
    const height = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"][aria-label="Athlete tools"]');
      return dialog ? dialog.getBoundingClientRect().height : 0;
    });
    expect(height, "drawer panel height").toBeGreaterThan(600);

    // Every destination in the registry is reachable, and closing restores focus.
    for (const tool of RETAINED_TOOLS) {
      await expect(drawer.getByRole("link", { name: tool.name, exact: true })).toBeVisible();
    }

    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    await expect(page.getByRole("button", { name: /open tools menu/i })).toBeFocused();
  });

  test("respects reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openHighlightLibrary(page, HIGHLIGHTS);
    await expectNoBlockingViolations(page, `${HIGHLIGHTS} reduced motion`);

    /*
     * The preference is honored in `globals.css` for everything, rather than
     * per component, so this checks that nothing on the page still animates or
     * transitions for a viewer who asked it not to.
     */
    const moving = await page.evaluate(() => {
      const offenders: string[] = [];
      for (const el of document.querySelectorAll("body *")) {
        const style = getComputedStyle(el);
        const durations = [style.animationDuration, style.transitionDuration]
          .join(",")
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean);
        for (const duration of durations) {
          const ms = duration.endsWith("ms")
            ? Number.parseFloat(duration)
            : Number.parseFloat(duration) * 1000;
          if (Number.isFinite(ms) && ms > 1) {
            offenders.push(`${el.tagName}.${String(el.className).slice(0, 60)} ${duration}`);
          }
        }
      }
      return offenders;
    });
    expect(moving, "elements still animating under reduced motion").toEqual([]);
  });

  test("stays legible at 200% zoom", async ({ page }) => {
    // 1280x1024 zoomed to 200% leaves 640x512 CSS pixels.
    await page.setViewportSize({ width: 640, height: 512 });
    await openHighlightLibrary(page, HIGHLIGHTS);

    const { overflow, targets, clipped } = await measureLayout(page);
    expect(formatOffenders("past viewport", overflow), "200% zoom overflow").toEqual([]);
    expect(formatOffenders("clipped", clipped), "200% zoom clipped controls").toEqual([]);
    expect(formatOffenders("target", targets), "200% zoom targets").toEqual([]);
    await expect(page.locator("h1")).toBeVisible();

    // Selecting a clip still works at this size, which is what the zoom is for.
    await page
      .getByRole("list", { name: /matching clips|all clips/i })
      .getByRole("link")
      .nth(1)
      .click();
    await page.waitForURL(/clip=/);
    await expect(page.locator("#highlight-player")).toBeVisible();
  });
});

test.describe("retained tool routes", () => {
  for (const tool of RETAINED_TOOLS) {
    test(`${tool.name} resolves and never 404s`, async ({ page }) => {
      const response = await page.goto(tool.path, { waitUntil: "load" });
      expect(response?.status(), `${tool.path} HTTP status`).toBeLessThan(400);
    });
  }

  for (const path of [...NESTED_WORKFLOWS, ...PRESERVED_ALIASES]) {
    test(`${path} is still live after the navigation cleanup`, async ({ page }) => {
      const response = await page.goto(path, { waitUntil: "load" });
      expect(response?.status(), `${path} HTTP status`).toBeLessThan(400);
    });
  }

  test("anonymous visitors are redirected and no tool content leaks", async ({
    page,
  }) => {
    test.skip(
      !CLERK_CONFIGURED,
      "CLERK_SECRET_KEY required — without it middleware cannot run auth.protect()",
    );

    for (const tool of RETAINED_TOOLS) {
      if (tool.path === HIGHLIGHTS) continue;
      await page.goto(tool.path, { waitUntil: "load" });
      expect(page.url(), `${tool.path} redirect target`).toMatch(
        /sign-in|accounts\.|dashboard\/setup/i,
      );
      await expect(page.getByRole("heading", { level: 1 })).not.toContainText(
        /Recruiting Board|Athlete Graph|Athlete Passport/i,
      );
    }
  });

  test("populated tool surfaces need a Clerk test identity and a preview database", async () => {
    test.skip(
      true,
      "Blocked: axe over populated Home, Board, FitMap, Graph, Intelligence, Passport, Autopilot, and Parent/Coach Board needs a Clerk test identity and a preview DATABASE_URL. Reported as a blocker rather than run against mock data.",
    );
  });
});
