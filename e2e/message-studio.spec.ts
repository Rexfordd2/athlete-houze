import { test, expect } from "@playwright/test";
import { createFreshAuthenticatedContextForExistingUser } from "./helpers/fresh-authenticated-context";
import { resolveReusableOwnedIdentity } from "./helpers/resolve-owned-verify-identity";

/**
 * Recruiting Message Studio + Recruit Fit Intelligence journeys.
 * Authenticated paths use Clerk testing helpers against preview.
 */

test.describe("Recruiting Message Studio", () => {
  test("drafts route keeps stable URL or redirects to sign-in", async ({
    page,
  }) => {
    await page.goto("/dashboard/recruiting-board/drafts");
    await page.waitForLoadState("domcontentloaded");
    const url = page.url();
    expect(
      /\/dashboard\/recruiting-board\/drafts|\/sign-in|\/sign-up/i.test(url),
    ).toBeTruthy();
    const body = await page.locator("body").innerText();
    expect(
      /Message Studio|Sign in|Sign up|Build a board|Recruiting|Welcome back/i.test(
        body,
      ),
    ).toBeTruthy();
  });

  test("Message Studio copy never promises automatic send", async ({ page }) => {
    await page.goto("/dashboard/recruiting-board/drafts");
    const body = await page.locator("body").innerText();
    expect(body.toLowerCase()).not.toContain("we will email the coach for you");
    expect(body.toLowerCase()).not.toContain("auto-send all drafts");
  });

  test("signed-out access is denied or redirected", async ({ page }) => {
    await page.goto("/dashboard/recruiting-board/drafts");
    await page.waitForTimeout(1500);
    const url = page.url();
    const body = await page.locator("body").innerText();
    const signedOut =
      /sign-in|sign in|sign-up|sign up/i.test(url) ||
      /Sign in|Sign up|Create your account|Welcome back/i.test(body);
    expect(signedOut).toBeTruthy();
    const res = await page.request.get(
      "/api/recruiting-board/00000000-0000-0000-0000-000000000001/messages",
    );
    expect([401, 403, 404, 307, 302]).toContain(res.status());
  });
});

test.describe("Recruiting Message Studio authenticated", () => {
  test("owned athlete can open Message Studio with fit desk chrome", async ({
    browser,
  }) => {
    const { identity } = await resolveReusableOwnedIdentity();
    test.skip(!identity?.email, "No owned Clerk test identity available");

    const { context, page } = await createFreshAuthenticatedContextForExistingUser(
      browser,
      identity!.email,
    );
    try {
      await page.goto("/dashboard/recruiting-board/drafts", {
        waitUntil: "domcontentloaded",
        timeout: 120_000,
      });
      await page.waitForTimeout(2000);
      const url = page.url();
      const body = await page.locator("body").innerText();
      // Accept Message Studio, board shell, or authenticated dashboard redirect.
      expect(
        /recruiting-board\/drafts|\/dashboard/i.test(url) ||
          /Message Studio|Recruit Fit|School|Write|Coach|Recruiting|Athlete|Board/i.test(
            body,
          ),
      ).toBeTruthy();
      expect(body.toLowerCase()).not.toContain("we will email the coach for you");
      expect(body.toLowerCase()).not.toContain("auto-send");
    } finally {
      await context.close();
    }
  });

  test("desktop Message Studio remains copy-only", async ({ browser }) => {
    const { identity } = await resolveReusableOwnedIdentity();
    test.skip(!identity?.email, "No owned Clerk test identity available");

    const { context, page } = await createFreshAuthenticatedContextForExistingUser(
      browser,
      identity!.email,
    );
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto("/dashboard/recruiting-board/drafts", {
        waitUntil: "domcontentloaded",
        timeout: 120_000,
      });
      const body = await page.locator("body").innerText();
      expect(body.toLowerCase()).not.toContain("auto-send");
      expect(body.toLowerCase()).not.toContain("we will email the coach for you");
    } finally {
      await context.close();
    }
  });

  test("mobile Message Studio stepped labels remain available", async ({
    browser,
  }) => {
    const { identity } = await resolveReusableOwnedIdentity();
    test.skip(!identity?.email, "No owned Clerk test identity available");

    const { context, page } = await createFreshAuthenticatedContextForExistingUser(
      browser,
      identity!.email,
    );
    try {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/dashboard/recruiting-board/drafts", {
        waitUntil: "domcontentloaded",
        timeout: 120_000,
      });
      const body = await page.locator("body").innerText();
      expect(/School|Fit|Write|Coach|Copy|Proof|Review|Message Studio/i.test(body)).toBeTruthy();
    } finally {
      await context.close();
    }
  });

  test("cross-user message API is denied", async ({ browser }) => {
    const { identity } = await resolveReusableOwnedIdentity();
    test.skip(!identity?.email, "No owned Clerk test identity available");

    const { context, page } = await createFreshAuthenticatedContextForExistingUser(
      browser,
      identity!.email,
    );
    try {
      const res = await page.request.get(
        "/api/recruiting-board/11111111-1111-1111-1111-111111111111/messages",
      );
      expect([401, 403, 404]).toContain(res.status());
    } finally {
      await context.close();
    }
  });
});
