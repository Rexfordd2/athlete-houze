import { expect, test } from "@playwright/test";
import {
  createFreshAuthenticatedContextForExistingUser,
} from "./helpers/fresh-authenticated-context";
import {
  readTestASessionId,
  requireAcceptanceEmail,
} from "./helpers/fitmap-acceptance-state";

test("Test A board survives a fresh signed-in context", async ({ browser }) => {
  const sessionId = readTestASessionId();
  const email = requireAcceptanceEmail("A");
  const { context, page } =
    await createFreshAuthenticatedContextForExistingUser(browser, email);

  try {
    const owned = await page.request.get(
      `/api/recruiting-board/${encodeURIComponent(sessionId)}`,
      { headers: { Accept: "application/json" } },
    );
    expect(owned.status()).toBe(200);

    await page.goto("/dashboard/recruiting-fitmap", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByText(/Review your top programs/i).first(),
    ).toBeVisible();
    await expect(page.getByText(/Build your board first/i)).toHaveCount(0);

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(
      page.getByText(/Review your top programs/i).first(),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});
