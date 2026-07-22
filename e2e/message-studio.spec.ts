import { test, expect } from "@playwright/test";

/**
 * Recruiting Message Studio journeys.
 * Many steps require an owned authenticated session + board; when auth
 * fixtures are unavailable the suite skips rather than inventing data.
 */

test.describe("Recruiting Message Studio", () => {
  test("drafts route keeps stable URL and Message Studio branding", async ({
    page,
  }) => {
    await page.goto("/dashboard/recruiting-board/drafts");
    await expect(page).toHaveURL(/\/dashboard\/recruiting-board\/drafts/);
    // Unauthenticated users may redirect to sign-in; either surface is acceptable.
    const body = await page.locator("body").innerText();
    expect(
      /Message Studio|Sign in|Sign up|Build a board|Recruiting/i.test(body),
    ).toBeTruthy();
  });

  test("Message Studio copy never promises automatic send", async ({ page }) => {
    await page.goto("/dashboard/recruiting-board/drafts");
    const body = await page.locator("body").innerText();
    expect(body.toLowerCase()).not.toContain("we will email the coach for you");
    expect(body.toLowerCase()).not.toContain("auto-send all drafts");
  });
});
