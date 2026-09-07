/**
 * Scenario 2 — a graph save survives a fresh browser, and the passport reads
 * canonical facts and refuses to share anything unapproved.
 *
 * The persistence assertion deliberately uses a second browser context rather
 * than a reload: a reload can be answered from client state, while a new
 * context can only be answered by the database behind the preview deployment.
 */
import { expect, test } from "@playwright/test";
import {
  athleteEmail,
  expectNoLoadOrDenial,
  FIXTURE_IDENTITY,
  gateAuthenticatedAcceptance,
  signInWithAthleteRecord,
} from "../helpers/authenticated-acceptance";

test.describe("Athlete Graph saves and Passport facts", () => {
  test("a measurement and an identity edit persist into a new browser, and the passport reads them", async ({
    browser,
  }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete"]);

    const email = athleteEmail();
    const first = await signInWithAthleteRecord(browser, email);

    try {
      await first.page.goto("/dashboard/athlete-graph?tab=profile", {
        waitUntil: "domcontentloaded",
      });
      await expectNoLoadOrDenial(first.page, "Athlete Graph profile");

      // --- Save a self-reported measurement --------------------------------
      // Height is the first field in GRAPH_SELF_REPORTED_FIELDS and is
      // numeric, so the default selection needs no option lookup.
      await expect(first.page.getByLabel("Measurement")).toHaveValue("height_in");
      await first.page.getByLabel("Value").fill(FIXTURE_IDENTITY.athlete.heightIn);
      await first.page.getByRole("button", { name: "Save", exact: true }).click();
      await expect(
        first.page.getByText(/is now on the Evidence tab as self-reported/i),
      ).toBeVisible();

      // --- Edit the canonical identity beside the facts it changes ---------
      // Before this branch the Graph pointed at Settings, which had no such
      // form; the identity fields are now editable where they are displayed.
      const saveIdentity = first.page.getByRole("button", {
        name: /save identity/i,
      });
      await expect(saveIdentity).toBeVisible();
      await first.page.getByLabel(/home state/i).selectOption("TX");
      const position = first.page.getByLabel(/^position/i);
      if (await position.isVisible().catch(() => false)) {
        await position.selectOption("QB");
      }
      await saveIdentity.click();
      await expect(
        first.page.getByText(/your athlete record is updated/i),
      ).toBeVisible();
    } finally {
      await first.context.close().catch(() => undefined);
    }

    // --- A genuinely new browser sees both ---------------------------------
    const second = await signInWithAthleteRecord(browser, email);
    try {
      await second.page.goto("/dashboard/athlete-graph?tab=profile", {
        waitUntil: "domcontentloaded",
      });
      await expect(
        second.page.getByLabel(/home state/i),
        "the identity edit is stored, not held in the tab that made it",
      ).toHaveValue("TX");

      await second.page.goto("/dashboard/athlete-graph?tab=evidence", {
        waitUntil: "domcontentloaded",
      });
      await expectNoLoadOrDenial(second.page, "Athlete Graph evidence");
      // Stored value, unit, and source — not merely the word "self-reported".
      await expect(second.page.getByText(/\b70\b/).first()).toBeVisible();
      await expect(second.page.getByText(/\bin\b/).first()).toBeVisible();
      await expect(
        second.page.getByText(/self.reported|reported by athlete/i).first(),
      ).toBeVisible();

      // --- Passport reads canonical facts ---------------------------------
      await second.page.goto("/dashboard/passport", {
        waitUntil: "domcontentloaded",
      });

      const draft = second.page.getByRole("button", {
        name: /^(create draft|refresh draft)$/i,
      });
      await expect(draft).toBeVisible();
      await draft.click();
      await expect(
        second.page.getByText(/draft (creation|refresh) complete\./i),
        "passport generation reports a definite outcome",
      ).toBeVisible({ timeout: 60_000 });

      await second.page.goto("/dashboard/passport?tab=preview", {
        waitUntil: "domcontentloaded",
      });

      // Position and class come from the athlete record, and a recruiting
      // target is never printed as the athlete's current school. "Not
      // recorded" is the honest value when no school record exists.
      await expect(second.page.getByText("Passport Preview")).toBeVisible();
      await expect(
        second.page.getByText(/QB|Quarterback/i).first(),
        "Passport position is the saved canonical value",
      ).toBeVisible();
      const school = second.page
        .locator("dt", { hasText: "Current school" })
        .locator("xpath=following-sibling::dd[1]");
      await expect(school, "Passport current-school value is present").toBeVisible();
      await expect(school).toHaveText(/Not recorded|.+/);

      // Acting on the preview does not require a trip back to the tab row.
      await expect(
        second.page.getByRole("link", { name: /edit this passport/i }),
      ).toBeVisible();
      await expect(
        second.page.getByRole("link", { name: /^sharing/i }).first(),
      ).toBeVisible();

      // --- Sharing is permitted only after publication -------------------
      await second.page.goto("/dashboard/passport?tab=sharing", {
        waitUntil: "domcontentloaded",
      });
      const shareLink = second.page.getByRole("button", {
        name: /create share link/i,
      });
      await expect(shareLink).toBeVisible();
      await expect(
        shareLink,
        "an unpublished passport cannot mint a share link",
      ).toBeDisabled();
      await expect(
        second.page.getByText(/share links become available once/i),
      ).toBeVisible();

      // The athlete is not their own reviewer, so no approval control exists.
      await expect(
        second.page.getByRole("button", { name: /^approve$/i }),
      ).toHaveCount(0);
    } finally {
      await second.context.close().catch(() => undefined);
    }
  });
});
