import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Accessibility and browser acceptance for public surfaces.
 *
 * Only routes reachable without credentials are covered. Authenticated
 * dashboards need a safe test identity plus migrations 0015-0020, neither of
 * which exists yet, so they are deliberately out of scope here rather than
 * being faked.
 */

const PUBLIC_ROUTES = [
  { path: "/", name: "homepage" },
  { path: "/opportunity-scan", name: "opportunity scan" },
  { path: "/proof-sprint", name: "proof sprint" },
  { path: "/football", name: "football lead magnet" },
  { path: "/recruiting-board", name: "recruiting board" },
  { path: "/experience", name: "session command center" },
  { path: "/portfolio-preview", name: "nilroster portfolio preview" },
  { path: "/founding-athlete", name: "founding athlete pilot" },
  { path: "/account/readiness", name: "account readiness" },
  { path: "/investors", name: "investors" },
  { path: "/investor-deck", name: "investor deck" },
  { path: "/sign-in", name: "sign in" },
  { path: "/privacy", name: "privacy" },
  { path: "/terms", name: "terms" },
];

/** Blocking severities. Lower severities are reported, not failed. */
const BLOCKING = new Set(["critical", "serious"]);

async function collectConsoleErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(String(error)));
  return errors;
}

for (const route of PUBLIC_ROUTES) {
  test(`${route.name} has no critical or serious accessibility violations`, async ({
    page,
  }) => {
    const consoleErrors = await collectConsoleErrors(page);

    const response = await page.goto(route.path, { waitUntil: "load" });
    expect(response?.status(), `${route.path} HTTP status`).toBeLessThan(400);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();

    const blocking = results.violations.filter((v) => BLOCKING.has(v.impact ?? ""));
    const minor = results.violations.filter((v) => !BLOCKING.has(v.impact ?? ""));

    if (minor.length > 0) {
      console.log(
        `[a11y:minor] ${route.path}: ${minor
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
      `${route.path} blocking violations`,
    ).toEqual([]);

    // Hydration and runtime failures surface as console errors.
    // Clerk host 400s appear when only the publishable key is baked locally
    // (no CLERK_SECRET_KEY). Production Workers carry both keys.
    const meaningful = consoleErrors.filter(
      (text) =>
        !/favicon|third-party cookie|Download the React DevTools/i.test(text) &&
        !/clerk\.athletehouze\.com|Failed to load resource: the server responded with a status of 400/i.test(
          text,
        ),
    );
    expect(meaningful, `${route.path} console errors`).toEqual([]);
  });

  test(`${route.name} has no horizontal overflow`, async ({ page }) => {
    await page.goto(route.path, { waitUntil: "load" });
    const overflow = await page.evaluate(() => {
      const doc = document.documentElement;
      return doc.scrollWidth - doc.clientWidth;
    });
    // A couple of pixels of subpixel rounding is tolerable; a broken layout is not.
    expect(overflow, `${route.path} horizontal overflow px`).toBeLessThanOrEqual(2);
  });
}

test("homepage exposes a single main landmark and a level-one heading", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "load" });
  await expect(page.locator("main")).toHaveCount(1);
  expect(await page.locator("h1").count()).toBeGreaterThanOrEqual(1);
});

test("keyboard focus is visible and never trapped on the homepage", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "load" });

  const seen: string[] = [];
  for (let i = 0; i < 25; i += 1) {
    await page.keyboard.press("Tab");
    const descriptor = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return "body";
      const style = window.getComputedStyle(el);
      const visible =
        style.outlineStyle !== "none" ||
        style.boxShadow !== "none" ||
        el.className.includes("focus");
      // Identify the element itself: a page whose first stops are all links
      // must still show focus moving between them.
      const identity =
        el.getAttribute("href") || el.id || (el.textContent ?? "").trim().slice(0, 40);
      return `${el.tagName}[${identity}]:${visible ? "visible" : "hidden"}`;
    });
    seen.push(descriptor);
  }

  // Focus must actually move rather than sticking on one element.
  expect(new Set(seen).size).toBeGreaterThan(1);
  const focusable = seen.filter((d) => d !== "body");
  expect(focusable.length).toBeGreaterThan(0);
  expect(focusable.every((d) => d.endsWith(":visible"))).toBe(true);
});

test("unknown routes render the custom 404 with a way back", async ({ page }) => {
  const response = await page.goto("/this-route-does-not-exist", {
    waitUntil: "load",
  });
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    /could not find/i,
  );
  await expect(page.getByRole("link", { name: "Home" })).toBeVisible();
});

/**
 * The redirect must happen on the server. A route-level `loading.tsx` turns
 * `/dashboard` into a streamed response that answers 200 with a shell and only
 * redirects once the client hydrates, which is weaker and was a real
 * regression here. Assert on the server response, not just the final URL.
 *
 * Requires CLERK_SECRET_KEY at runtime — without it middleware stays on the
 * legacy www→apex path and cannot enforce auth.protect().
 */
test("protected routes redirect unauthenticated visitors on the server", async ({
  page,
}) => {
  test.skip(
    !process.env.CLERK_SECRET_KEY?.trim(),
    "CLERK_SECRET_KEY required for Clerk auth.protect() redirects",
  );

  const response = await page.goto("/dashboard", { waitUntil: "load" });

  expect(page.url(), "final URL").toContain("/sign-in");

  const chain = response?.request().redirectedFrom();
  expect(chain, "server issued a redirect rather than streaming a shell").toBeTruthy();

  // Fail closed: no dashboard content may render for an anonymous visitor.
  await expect(page.getByText(/Command Center/i)).toHaveCount(0);
});

test("investor deck marks unproduced visuals instead of showing an error", async ({
  page,
}) => {
  await page.goto("/investor-deck", { waitUntil: "load" });
  await expect(page.getByText(/slide asset unavailable/i)).toHaveCount(0);
});

/**
 * Anonymous public pages must not RSC-prefetch auth-gated destinations.
 * Those prefetches follow Clerk's cross-origin accounts host and surface as
 * CORS console errors on mobile homepage / investors.
 */
async function assertNoAccountsCorsPrefetch(page: Page, path: string) {
  const corsHits: string[] = [];
  const consoleErrors: string[] = [];

  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    consoleErrors.push(text);
    if (/cors|access-control-allow-origin/i.test(text) && /accounts\.athletehouze\.com/i.test(text)) {
      corsHits.push(text);
    }
  });
  page.on("pageerror", (error) => consoleErrors.push(String(error)));
  page.on("requestfailed", (request) => {
    const url = request.url();
    const failure = request.failure()?.errorText ?? "";
    if (
      /accounts\.athletehouze\.com/i.test(url) &&
      (/cors/i.test(failure) || request.headers()["rsc"] === "1" || url.includes("_rsc"))
    ) {
      corsHits.push(`${url} :: ${failure}`);
    }
  });

  await page.goto(path, { waitUntil: "networkidle" });
  // Allow lazy viewport observers a beat without interacting.
  await page.waitForTimeout(1500);

  expect(corsHits, `${path} accounts CORS prefetch`).toEqual([]);

  const meaningful = consoleErrors.filter(
    (text) =>
      !/favicon|third-party cookie|Download the React DevTools/i.test(text) &&
      !/cors|access-control-allow-origin/i.test(text) &&
      !/clerk\.athletehouze\.com|Failed to load resource: the server responded with a status of 400/i.test(
        text,
      ),
  );
  expect(meaningful, `${path} console errors`).toEqual([]);
}

test("homepage does not issue failing Clerk CORS RSC prefetches", async ({
  page,
}) => {
  await assertNoAccountsCorsPrefetch(page, "/");
});

test("investors page does not issue failing Clerk CORS RSC prefetches", async ({
  page,
}) => {
  await assertNoAccountsCorsPrefetch(page, "/investors");
});

test("obsolete intake URLs redirect toward canonical Setup", async ({
  page,
}) => {
  const response = await page.goto("/onboarding", { waitUntil: "load" });
  expect(response?.status(), "/onboarding HTTP status").toBeLessThan(400);
  expect(page.url()).toMatch(/dashboard\/setup|sign-in/i);
});

test("anonymous /dashboard/setup does not render the intake form", async ({
  page,
}) => {
  test.skip(
    !process.env.CLERK_SECRET_KEY?.trim(),
    "CLERK_SECRET_KEY required for Clerk auth.protect() redirects",
  );
  await page.goto("/dashboard/setup", { waitUntil: "load" });
  await expect(page).toHaveURL(/sign-in/i);
  await expect(page.getByTestId("canonical-setup-form")).toHaveCount(0);
});

test("protected public links remain keyboard reachable and clickable", async ({
  page,
}) => {
  test.skip(
    !process.env.CLERK_SECRET_KEY?.trim(),
    "CLERK_SECRET_KEY required for Clerk auth.protect() redirects",
  );

  await page.goto("/", { waitUntil: "load" });

  const passport = page.getByRole("link", { name: /view passport|athlete passport/i }).first();
  await expect(passport).toBeVisible();
  await passport.focus();
  await expect(passport).toBeFocused();

  // Click navigates (full document or soft nav) toward Clerk sign-in without
  // relying on prefetch. Fail closed: never render Command Center anonymously.
  await Promise.all([
    page.waitForURL(/sign-in|accounts\.athletehouze\.com/i, { timeout: 45_000 }),
    passport.click(),
  ]);
  await expect(page.getByText(/Command Center/i)).toHaveCount(0);
});
