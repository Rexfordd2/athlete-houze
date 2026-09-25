/**
 * Signed-out first-time athlete wayfinding at 390 / 768 / 1440.
 *
 * Runs under `playwright.wayfinding.config.ts` against a local production
 * build. Every assertion is about what a signed-out athlete actually sees.
 * Screenshots land in `test-results/wayfinding/screens/`.
 */
import { expect, test, type Page, type TestInfo } from "@playwright/test";

const NON_ATHLETE_HREF =
  /^\/(investor-deck|investor-package|investors|founder|dashboard\/demand-crm|dashboard\/demo|dashboard\/deployment|dashboard\/gtm-proof|dashboard\/pilot-proof|demo\/walkthrough|portfolio-preview|ecosystem-demo|experience)(\/|\?|#|$)/;

const NON_ATHLETE_LABEL =
  /^(Investor experience|Investors|Investor Deck|Founder Tools|Walkthrough|Portfolio Preview|Enter experience|Connected Experience)$/i;

async function screenshot(
  page: Page,
  info: TestInfo,
  name: string,
  fullPage = true,
) {
  await page.screenshot({
    path: `test-results/wayfinding/screens/${info.project.name}-${name}.png`,
    fullPage,
  });
}

async function athleteNavLinks(page: Page) {
  return page
    .locator("[data-athlete-public-nav] a")
    .evaluateAll((links) =>
      links.map((link) => ({
        href: link.getAttribute("href") ?? "",
        text: (link.textContent ?? "").trim(),
      })),
    );
}

test.describe("signed-out /experience", () => {
  test("shows the account transition, not the old session app", async ({
    page,
  }, info) => {
    const response = await page.goto("/experience", { waitUntil: "load" });
    expect(response?.status()).toBeLessThan(400);

    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Athlete Houze now uses a private athlete workspace so your approved progress can carry forward.",
      }),
    ).toBeVisible();

    const primary = page.locator("main [data-primary-action='true']");
    await expect(primary).toHaveCount(1);
    await expect(primary).toHaveText("Create Athlete Account");
    await expect(primary).toHaveAttribute("href", /^\/sign-up/);
    await expect(page.getByRole("link", { name: "Sign In", exact: true })).toHaveAttribute(
      "href",
      /^\/sign-in/,
    );
    await expect(
      page.getByRole("link", { name: "Explore the public demo" }),
    ).toBeVisible();

    // Private saving and sharing are stated separately.
    await expect(page.locator("[data-private-saving]")).toBeVisible();
    await expect(page.getByText(/^Sharing is separate/)).toBeVisible();

    // None of the old session-only Command Center.
    await expect(page.getByText(/Command Center/i)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /reset|start intake/i })).toHaveCount(0);

    await screenshot(page, info, "experience-signed-out");

    await primary.click();
    await page.waitForURL(/\/sign-up/);
  });
});

test.describe("athlete-facing header and footer", () => {
  for (const path of ["/", "/opportunity-scan", "/recruiting-board", "/experience", "/privacy", "/terms"]) {
    test(`${path} excludes investor, founder, operator, and demo tools`, async ({
      page,
    }) => {
      await page.goto(path, { waitUntil: "load" });

      const productLinks = await athleteNavLinks(page);
      const systemLinks = await page
        .locator("[data-system-nav-audience] a")
        .evaluateAll((links) =>
          links.map((link) => ({
            href: link.getAttribute("href") ?? "",
            text: (link.textContent ?? "").trim(),
          })),
        );
      const links = [...productLinks, ...systemLinks];
      expect(links.length, `${path} renders athlete navigation`).toBeGreaterThan(0);

      for (const link of links) {
        expect(link.href, `${path}: ${link.text}`).not.toMatch(NON_ATHLETE_HREF);
        expect(link.text, `${path}: ${link.href}`).not.toMatch(NON_ATHLETE_LABEL);
      }
      await expect(
        page.locator(
          "[data-system-nav-audience='investor'], [data-athlete-public-nav] a[href^='/founder']",
        ),
      ).toHaveCount(0);

      const texts = links.map((link) => link.text);
      expect(texts).toContain("Privacy");
      expect(texts).toContain("Terms");
      expect(texts.some((text) => /^create account$/i.test(text))).toBe(true);
      expect(texts.some((text) => /^sign in$/i.test(text))).toBe(true);
    });
  }

  test("header offers account entry at this width", async ({ page }, info) => {
    await page.goto("/", { waitUntil: "load" });
    const header = page.locator("header [data-athlete-public-nav='header']");
    await expect(header.getByRole("link", { name: "Create account" })).toBeVisible();
    await expect(header.getByRole("link", { name: "Sign in" })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(2);
    await screenshot(page, info, "home-header", false);
  });
});

test.describe("public recruiting board", () => {
  test("says it is a public research preview and links the private board", async ({
    page,
  }, info) => {
    await page.goto("/recruiting-board", { waitUntil: "load" });
    const banner = page.locator("[data-public-recruiting-preview='true']");
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(
      "This is a public research preview. Your private Recruiting Board is personalized to your Athlete Graph.",
    );
    const cta = banner.getByRole("link", { name: "Open my private Recruiting Board" });
    await expect(cta).toBeVisible();
    await expect(cta).toHaveAttribute("href", "/dashboard/recruiting-board");
    await expect(page.getByText(/Session Command Center|Portfolio Preview/)).toHaveCount(0);
    await screenshot(page, info, "public-recruiting-board", false);
  });

  test("the private board CTA authenticates a signed-out visitor", async ({ page }) => {
    test.skip(
      !process.env.CLERK_SECRET_KEY?.trim(),
      "CLERK_SECRET_KEY required for the private-board auth redirect",
    );
    await page.goto("/recruiting-board", { waitUntil: "load" });
    const cta = page
      .locator("[data-public-recruiting-preview='true']")
      .getByRole("link", { name: "Open my private Recruiting Board" });
    await cta.click();
    await page.waitForURL(/sign-in/);
    expect(decodeURIComponent(page.url())).toContain("/dashboard/recruiting-board");
  });
});

test.describe("signed-out /dashboard", () => {
  test("goes to authentication on the server", async ({ page }) => {
    test.skip(
      !process.env.CLERK_SECRET_KEY?.trim(),
      "CLERK_SECRET_KEY required for Clerk auth.protect() redirects",
    );
    const response = await page.goto("/dashboard", { waitUntil: "load" });
    expect(page.url()).toContain("/sign-in");
    expect(response?.request().redirectedFrom()).toBeTruthy();
    await expect(page.locator("[data-next-step-id]")).toHaveCount(0);
  });
});
