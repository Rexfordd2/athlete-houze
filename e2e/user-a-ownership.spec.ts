import { expect, test } from "@playwright/test";
import {
  createFreshAuthenticatedContextForExistingUser,
} from "./helpers/fresh-authenticated-context";
import {
  requireAcceptanceEmail,
  writeTestASessionId,
} from "./helpers/fitmap-acceptance-state";
import {
  buildRecruitingBoardPayload,
  RECRUITING_INTAKE_DEFAULTS,
} from "../src/lib/recruiting-board/intake-wizard";

test("Test A build is account-linked and opens in FitMap", async ({ browser }) => {
  const email = requireAcceptanceEmail("A");
  const { context, page } =
    await createFreshAuthenticatedContextForExistingUser(browser, email);

  try {
    const payload = buildRecruitingBoardPayload({
      ...RECRUITING_INTAKE_DEFAULTS,
      position: "QB",
      gradYear: String(new Date().getUTCFullYear() + 1),
      desiredLevels: [
        "college_fbs",
        "college_fcs",
        "college_d2",
        "college_d3",
        "cccaa",
      ],
      statesRegions: ["CA", "GA", "TX"],
      academicGpaOptional: "3.5+",
      urgency: "medium",
    });

    const build = await page.request.post("/api/recruiting-board/build", {
      data: payload,
      headers: { Accept: "application/json" },
    });
    expect(build.status()).toBe(202);

    const result = (await build.json()) as {
      sessionId?: unknown;
      authenticatedOwner?: unknown;
      claimToken?: unknown;
    };
    expect(result.authenticatedOwner).toBe(true);
    expect(result.claimToken).toBeUndefined();
    expect(result.sessionId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    const sessionId = String(result.sessionId);

    const owned = await page.request.get(
      `/api/recruiting-board/${encodeURIComponent(sessionId)}`,
      { headers: { Accept: "application/json" } },
    );
    expect(owned.status()).toBe(200);

    await page.goto(
      `/dashboard/recruiting-fitmap?session=${encodeURIComponent(sessionId)}`,
      { waitUntil: "domcontentloaded" },
    );
    await expect(
      page.getByText(/Review your top programs/i).first(),
    ).toBeVisible();
    await expect(page.getByText(/Build your board first/i)).toHaveCount(0);

    writeTestASessionId(sessionId);
  } finally {
    await context.close();
  }
});
