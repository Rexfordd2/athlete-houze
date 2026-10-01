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
    const athlete = FIXTURE_IDENTITY.athlete;
    const first = await signInWithAthleteRecord(browser, email);

    try {
      await first.page.goto("/dashboard/athlete-graph?tab=profile", {
        waitUntil: "domcontentloaded",
      });
      await expectNoLoadOrDenial(first.page, "Athlete Graph profile");

      // --- Save a self-reported measurement --------------------------------
      // The control's accessible name is Field. `name="measurement"` is the
      // form field, not the label an athlete or this test should look up.
      const measurement = first.page.getByLabel("Field", { exact: true });
      await expect(measurement).toHaveValue("height_in");
      await expect(measurement.locator("option:checked")).toHaveText(
        "Measurements and testing — Height",
      );
      const valueField = first.page.getByLabel("Value", { exact: true });
      await valueField.fill(athlete.heightIn);
      await expect(valueField).toHaveValue(athlete.heightIn);
      const saveMeasurement = first.page.getByRole("button", {
        name: "Save",
        exact: true,
      });
      await expect(saveMeasurement).toBeEnabled({ timeout: 15_000 });
      await saveMeasurement.click();
      await expect(
        first.page.getByText(/is now on the Evidence tab as self-reported/i),
      ).toBeVisible();

      // --- Edit the canonical identity; position is required for this fixture
      const saveIdentity = first.page.getByRole("button", {
        name: /save identity/i,
      });
      await expect(saveIdentity).toBeVisible();
      await first.page.getByLabel(/home state/i).selectOption("TX");
      const position = first.page.getByLabel(/^position/i);
      await expect(
        position,
        "the identity form offers a position control so the edit is mandatory",
      ).toBeVisible();
      await position.selectOption(athlete.position);
      await saveIdentity.click();
      await expect(
        first.page.getByText(/your athlete record is updated/i),
      ).toBeVisible();
    } finally {
      await first.context.close().catch(() => undefined);
    }

    const second = await signInWithAthleteRecord(browser, email);
    try {
      await second.page.goto("/dashboard/athlete-graph?tab=profile", {
        waitUntil: "domcontentloaded",
      });
      await expect(
        second.page.getByLabel(/home state/i),
        "the identity edit is stored, not held in the tab that made it",
      ).toHaveValue("TX");
      await expect(
        second.page.getByLabel(/^position/i),
        "the mandatory position edit persisted",
      ).toHaveValue(athlete.position);

      await second.page.goto("/dashboard/athlete-graph?tab=evidence", {
        waitUntil: "domcontentloaded",
      });
      await expectNoLoadOrDenial(second.page, "Athlete Graph evidence");

      const heightRow = second.page
        .locator("[data-graph-measurement]")
        .filter({ hasText: "Height" })
        .filter({ hasText: athlete.heightIn })
        .first();
      await expect(
        heightRow,
        "the saved height lives on one measurement record",
      ).toBeVisible();
      await expect(heightRow).toHaveAttribute(
        "data-graph-measurement-value",
        athlete.heightIn,
      );
      await expect(heightRow).toHaveAttribute(
        "data-graph-measurement-unit",
        athlete.heightUnit,
      );
      await expect(heightRow).toHaveAttribute(
        "data-graph-measurement-source",
        "athlete_self",
      );
      await expect(heightRow).toContainText(athlete.heightIn);
      await expect(heightRow).toContainText(athlete.heightUnit);
      await expect(heightRow).toContainText(athlete.heightSource);

      await second.page.goto("/dashboard/passport", {
        waitUntil: "domcontentloaded",
      });

      const draft = second.page.getByRole("button", {
        name: /^(create draft|refresh draft)$/i,
      });
      await expect(draft).toBeVisible();
      await draft.click();
      const draftOutcome = second.page
        .getByText(/draft (creation|refresh) complete\./i)
        .or(second.page.getByRole("alert"));
      await expect(
        draftOutcome,
        "passport generation reports a definite outcome",
      ).toBeVisible({ timeout: 60_000 });
      const alertText = (
        (await second.page.getByRole("alert").first().textContent().catch(() => null)) ??
        ""
      ).trim();
      expect(alertText, `passport draft must succeed, got: ${alertText}`).toBe(
        "",
      );

      await second.page.goto("/dashboard/passport?tab=preview", {
        waitUntil: "domcontentloaded",
      });

      await expect(second.page.getByText("Passport Preview")).toBeVisible();
      const positionFact = second.page.locator(
        '[data-passport-fact="Position"]',
      );
      await expect(
        positionFact,
        "Passport position is the saved canonical value",
      ).toHaveText(/QB|Quarterback/i);

      const school = second.page.locator('[data-passport-fact="Current school"]');
      await expect(school, "Passport current-school value is present").toBeVisible();
      await expect(
        school,
        "this fixture has no team record, so school must be exactly Not recorded",
      ).toHaveText(athlete.currentSchool);

      await expect(
        second.page.getByRole("link", { name: /edit this passport/i }),
      ).toBeVisible();
      await expect(
        second.page.getByRole("link", { name: /^sharing/i }).first(),
      ).toBeVisible();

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

      await expect(
        second.page.getByRole("button", { name: /^approve$/i }),
      ).toHaveCount(0);
    } finally {
      await second.context.close().catch(() => undefined);
    }
  });
});
