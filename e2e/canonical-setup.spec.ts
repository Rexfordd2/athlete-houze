/**
 * Canonical Setup browser contracts.
 * Anonymous cases run against preview or local. Authenticated cases require
 * Clerk testing helpers and skip when those credentials are absent.
 */
import { expect, test } from "@playwright/test";
import { createFreshAuthenticatedContextForExistingUser } from "./helpers/fresh-authenticated-context";
import { requireAcceptanceEmail } from "./helpers/fitmap-acceptance-state";

const ACCEPTANCE_EMAIL = (() => {
  try {
    return requireAcceptanceEmail("A");
  } catch {
    return "";
  }
})();

test.describe("canonical setup", () => {
  test("anonymous /dashboard/setup redirects to sign-in", async ({ page }) => {
    await page.goto("/dashboard/setup", {
      waitUntil: "domcontentloaded",
      timeout: 120_000,
    });
    await expect(page).toHaveURL(/sign-in/i, { timeout: 60_000 });
    await expect(page.getByTestId("canonical-setup-form")).toHaveCount(0);
  });

  test("anonymous protected dashboard and Intelligence routes redirect to sign-in", async ({
    page,
  }) => {
    await page.goto("/dashboard", {
      waitUntil: "domcontentloaded",
      timeout: 120_000,
    });
    await expect(page).toHaveURL(/sign-in/i, { timeout: 60_000 });

    await page.goto("/dashboard/intelligence", {
      waitUntil: "domcontentloaded",
      timeout: 120_000,
    });
    await expect(page).toHaveURL(/sign-in/i, { timeout: 60_000 });
    await expect(page.getByTestId("canonical-setup-form")).toHaveCount(0);
  });

  test("returning authenticated athlete is not asked to recreate a profile", async ({
    browser,
  }) => {
    test.skip(!ACCEPTANCE_EMAIL, "Clerk acceptance email required");
    const { context, page } = await createFreshAuthenticatedContextForExistingUser(
      browser,
      ACCEPTANCE_EMAIL as string,
    );
    try {
      await page.goto("/dashboard", {
        waitUntil: "domcontentloaded",
        timeout: 120_000,
      });
      await expect(page.getByText(/Create Athlete Profile/i)).toHaveCount(0);

      await page.goto("/dashboard/setup", {
        waitUntil: "domcontentloaded",
        timeout: 120_000,
      });
      const createButton = page.getByRole("button", {
        name: /Create Athlete Profile/i,
      });
      const editHeading = page.getByRole("heading", { name: /Edit Profile/i });
      const consentHeading = page.getByRole("heading", {
        name: /Privacy and Terms update/i,
      });
      const dashboard = page.getByText(
        /Home|What matters now|Recruiting FitMap|Recruiting Board|Command Center|Overview/i,
      );
      await expect
        .poll(async () => {
          return (
            (await editHeading.count()) +
            (await consentHeading.count()) +
            (await dashboard.count())
          );
        })
        .toBeGreaterThan(0);
      await expect(createButton).toHaveCount(0);
    } finally {
      await context.close();
    }
  });
});
