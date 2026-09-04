import { expect, test } from "@playwright/test";
import {
  createFreshAuthenticatedContextForExistingUser,
} from "./helpers/fresh-authenticated-context";
import {
  readTestASessionId,
  requireAcceptanceEmail,
} from "./helpers/fitmap-acceptance-state";

test("Test B cannot discover or read Test A board", async ({ browser }) => {
  const sessionId = readTestASessionId();
  const email = requireAcceptanceEmail("B");
  const { context, page } =
    await createFreshAuthenticatedContextForExistingUser(browser, email);

  try {
    const denied = await page.request.get(
      `/api/recruiting-board/${encodeURIComponent(sessionId)}`,
      { headers: { Accept: "application/json" } },
    );
    expect(denied.status()).toBe(404);
    const deniedBody = await denied.text();
    expect(deniedBody).not.toMatch(
      /claimToken|clerkSubject|authenticatedOwnerUserId|SELECT |INSERT |stack/i,
    );

    const malformed = await page.request.get(
      "/api/recruiting-board/not-a-session",
      { headers: { Accept: "application/json" } },
    );
    expect(malformed.status()).toBe(404);
  } finally {
    await context.close();
  }
});
