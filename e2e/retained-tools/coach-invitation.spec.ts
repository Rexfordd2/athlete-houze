/**
 * Scenario 4 — an invited coach reaches the surfaces their ceiling allows,
 * files the verification only a coach can file, and is offered no menu item
 * that would end at Access denied.
 *
 * A coach's read ceiling is `coach_relevant`, `share_safe_passport` and
 * `recruiting_board` — it has no `journey`, so Home, the Graph, Intelligence,
 * the Passport and Autopilot are all withheld. Before this branch the menu
 * advertised all nine tools to everyone, so five of a coach's nine clicks
 * landed on the denial page.
 */
import { expect, test } from "@playwright/test";
import {
  acceptSupportInvite,
  activeAthleteId,
  activeAthleteName,
  athleteEmail,
  coachEmail,
  createSupportInvite,
  FIXTURE_IDENTITY,
  gateAuthenticatedAcceptance,
  offeredToolNames,
  selectFixtureAthleteIfNeeded,
  signInWithAthleteRecord,
} from "../helpers/authenticated-acceptance";

/** Withheld by the coach ceiling, so never offered and never rendered. */
const WITHHELD_TOOLS = [
  "Home",
  "Athlete Graph",
  "Intelligence",
  "Athlete Passport",
  "AI Autopilot",
];

test.describe("coach invitation and its ceiling", () => {
  test("a coach lands somewhere usable, verifies what they can, and sees no family detail", async ({
    browser,
  }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete", "coach"]);

    const athlete = await signInWithAthleteRecord(browser, athleteEmail());
    const coach = await signInWithAthleteRecord(browser, coachEmail());

    try {
      const athleteName = await activeAthleteName(athlete.page);
      expect(athleteName).toBe(FIXTURE_IDENTITY.athlete.displayName);
      const invitedAthleteId = await activeAthleteId(athlete.page);
      const invitePath = await createSupportInvite(athlete.page, "coach");

      await acceptSupportInvite(coach.page, invitePath);
      expect(
        await activeAthleteName(coach.page),
        "acceptance scopes the coach to the inviting athlete",
      ).toBe(athleteName);
      if (invitedAthleteId) {
        expect(await activeAthleteId(coach.page)).toBe(invitedAthleteId);
      }

      // --- No offered destination ends at Access denied -------------------
      const offered = await offeredToolNames(coach.page);
      expect(offered.length, "a coach is offered real destinations").toBeGreaterThan(
        0,
      );
      for (const withheld of WITHHELD_TOOLS) {
        expect(
          offered,
          `${withheld} is outside the coach ceiling and must not be offered`,
        ).not.toContain(withheld);
      }
      for (const name of offered) {
        const href = await coach.page
          .getByRole("navigation", { name: "Athlete tools" })
          .first()
          .getByRole("link", { name, exact: true })
          .first()
          .getAttribute("href");
        if (!href) continue;
        const response = await coach.page.request.get(href);
        expect(response.status(), `${name} -> ${href}`).toBeLessThan(400);
        expect(response.url(), `${name} -> ${href}`).not.toMatch(
          /access-denied/,
        );
      }

      // --- Home is not a dead end: the landing path is a tool they can open
      await coach.page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expect
        .poll(() => coach.page.url(), { timeout: 15_000 })
        .not.toMatch(/\/dashboard$/);
      expect(
        coach.page.url(),
        "a coach who cannot read journey is sent to their first usable tool",
      ).not.toMatch(/access-denied/);
      expect(coach.page.url()).not.toMatch(/\/dashboard$/);

      // --- The coach files the verification their role owns ---------------
      await coach.page.goto("/dashboard/support-team", {
        waitUntil: "domcontentloaded",
      });
      await expect(
        coach.page.getByRole("heading", { name: "Coach verification" }),
      ).toBeVisible();

      for (const label of [
        "Attendance or intent",
        "Current strength",
        "Limiting factor",
        "Recommendation",
      ]) {
        await coach.page
          .getByLabel(label)
          .fill(`Synthetic acceptance-test note for ${label.toLowerCase()}.`);
      }
      await coach.page.getByRole("button", { name: /submit check-in/i }).click();
      await expect(coach.page.getByText(/check-in submitted/i)).toBeVisible();

      // --- Protected information is absent, not merely collapsed ---------
      // Family, academic and recovery scopes are outside a coach's read
      // ceiling, so those fields must not appear in any tab of the board.
      for (const tab of ["tasks", "reviews", "members"]) {
        await coach.page.goto(`/dashboard/support-team?tab=${tab}`, {
          waitUntil: "domcontentloaded",
        });
        for (const forbidden of [
          /academic stability/i,
          /observed change/i,
          /logistical barrier/i,
          /household|financial/i,
        ]) {
          await expect(
            coach.page.getByText(forbidden),
            `${tab} tab withholds ${String(forbidden)}`,
          ).toHaveCount(0);
        }
      }

      // Member management and the access log belong to the athlete.
      await coach.page.goto("/dashboard/support-team?tab=members", {
        waitUntil: "domcontentloaded",
      });
      await expect(
        coach.page.getByRole("button", { name: /create secure invite/i }),
      ).toHaveCount(0);
      await expect(
        coach.page.getByRole("heading", { name: "Access log" }),
      ).toHaveCount(0);

      // --- The withheld URLs still fail closed ---------------------------
      // Hiding a menu item is presentation; the guard is what enforces it.
      // Re-scope to the invited athlete so athlete_self on the coach's own
      // record cannot accidentally open journey surfaces.
      await selectFixtureAthleteIfNeeded(coach.page, athleteName);
      expect(await activeAthleteName(coach.page)).toBe(athleteName);
      for (const path of [
        "/dashboard/athlete-graph",
        "/dashboard/intelligence",
        "/dashboard/autopilot",
        "/dashboard/passport",
      ]) {
        await coach.page.goto(path, { waitUntil: "domcontentloaded" });
        await expect
          .poll(() => {
            const url = coach.page.url();
            const pathname = new URL(url).pathname;
            return (
              /access-denied/.test(url) ||
              !new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`).test(
                pathname,
              )
            );
          }, { timeout: 15_000 })
          .toBeTruthy();
      }
    } finally {
      await coach.context.close().catch(() => undefined);
      await athlete.context.close().catch(() => undefined);
    }
  });
});
