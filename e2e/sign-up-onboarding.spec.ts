/**
 * Sign-up / participant onboarding UI contracts against preview (or local base URL).
 * Primary public sign-up ownership proof remains a live journey without Testing Token.
 * This suite verifies visible Create account / Sign in and route availability.
 */
import { expect, test } from "@playwright/test";

test.describe("beta sign-up and auth entry", () => {
  test("signed-out /football shows Create account and Sign in", async ({
    page,
  }) => {
    await page.goto("/football", {
      waitUntil: "domcontentloaded",
      timeout: 120_000,
    });
    await expect(
      page.getByRole("link", { name: "Create account" }).first(),
    ).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Create account" }).first(),
    ).toHaveAttribute("href", /\/sign-up/);
    await expect(page.getByRole("link", { name: "Sign in" }).first()).toHaveAttribute(
      "href",
      /\/sign-in/,
    );
  });

  test("/sign-up loads and shows Sign in cross-link", async ({ page }) => {
    const response = await page.goto("/sign-up", {
      waitUntil: "domcontentloaded",
      timeout: 120_000,
    });
    expect(response?.ok() || response?.status() === 200).toBeTruthy();
    await expect(page.getByRole("heading", { name: /Create account/i })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/sign-in",
    );
  });

  test("/sign-in loads and shows Create account cross-link", async ({ page }) => {
    const response = await page.goto("/sign-in", {
      waitUntil: "domcontentloaded",
      timeout: 120_000,
    });
    expect(response?.ok() || response?.status() === 200).toBeTruthy();
    await expect(page.getByRole("heading", { name: /Sign in/i })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByRole("link", { name: "Create account" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Create account" })).toHaveAttribute(
      "href",
      "/sign-up",
    );
  });

  test("anonymous cannot open private dashboard setup without auth", async ({
    page,
  }) => {
    await page.goto("/dashboard/setup", {
      waitUntil: "domcontentloaded",
      timeout: 120_000,
    });
    await expect(page).toHaveURL(/sign-in/i, { timeout: 60_000 });
  });
});
