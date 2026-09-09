/**
 * Scenario 3 — a parent who already has their own athlete accepts an
 * invitation, lands on the inviting athlete's board, files a parent check-in,
 * and still cannot author athlete outreach.
 *
 * The "already has their own athlete" part is the defect this covers: invite
 * acceptance used to leave the accepting user's previously active athlete in
 * place, so the parent landed on their own workspace and the board they were
 * invited to appeared empty.
 */
import { expect, test } from "@playwright/test";
import {
  acceptSupportInvite,
  activeAthleteId,
  activeAthleteName,
  athleteEmail,
  createSupportInvite,
  FIXTURE_IDENTITY,
  gateAuthenticatedAcceptance,
  offeredToolNames,
  parentEmail,
  resumeSupportInviteIfOffered,
  signInWithAthleteRecord,
} from "../helpers/authenticated-acceptance";

test.describe("parent invitation with another athlete already active", () => {
  test("acceptance switches the active athlete, opens the parent check-in, and withholds outreach", async ({
    browser,
  }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete", "parent"]);

    const athlete = await signInWithAthleteRecord(browser, athleteEmail());
    // Signing the parent in first is what puts a different athlete in their
    // session before the invitation is accepted.
    const parent = await signInWithAthleteRecord(browser, parentEmail());

    try {
      const athleteName = await activeAthleteName(athlete.page);
      const parentOwnAthlete = await activeAthleteName(parent.page);
      expect(athleteName).toBe(FIXTURE_IDENTITY.athlete.displayName);
      expect(parentOwnAthlete).toBe(FIXTURE_IDENTITY.parent.displayName);
      expect(
        parentOwnAthlete,
        "the parent starts on their own athlete",
      ).not.toBe(athleteName);
      const invitedAthleteId = await activeAthleteId(athlete.page);

      const invitePath = await createSupportInvite(athlete.page, "guardian");

      // --- Acceptance resolves the athlete the token was issued for --------
      await acceptSupportInvite(parent.page, invitePath);
      expect(
        await activeAthleteName(parent.page),
        "acceptance carries the invited athlete into the active context",
      ).toBe(athleteName);
      const parentActiveId = await activeAthleteId(parent.page);
      if (invitedAthleteId) {
        expect(parentActiveId, "authorized athlete ids match").toBe(
          invitedAthleteId,
        );
      }

      // A reload as the same user must be able to finish from the UI.
      // "Already used" is not successful recovery.
      await resumeSupportInviteIfOffered(parent.page, invitePath);
      expect(await activeAthleteName(parent.page)).toBe(athleteName);

      // --- The board opens on work, not on a roster -----------------------
      await parent.page.goto("/dashboard/support-team", {
        waitUntil: "domcontentloaded",
      });
      await expect(
        parent.page.getByRole("heading", { name: "Open requests for you" }),
        "the board defaults to tasks",
      ).toBeVisible();

      // Internal trigger keys are not customer copy.
      await expect(
        parent.page.getByText(/athlete_relevant_checkin|parent_pulse_relevant/),
      ).toHaveCount(0);

      // --- The parent files the check-in their role owns -------------------
      await expect(
        parent.page.getByRole("heading", { name: "Parent pulse" }),
      ).toBeVisible();

      for (const label of [
        "Observed change",
        "Logistical barrier",
        "Academic stability",
        "Support needed",
        "Progress noticed",
      ]) {
        await parent.page
          .getByLabel(label)
          .fill(`Synthetic acceptance-test note for ${label.toLowerCase()}.`);
      }
      await parent.page
        .getByRole("button", { name: /submit check-in/i })
        .click();
      await expect(
        parent.page.getByText(/check-in submitted/i),
      ).toBeVisible();

      // --- Member management stays with the athlete ------------------------
      await parent.page.goto("/dashboard/support-team?tab=members", {
        waitUntil: "domcontentloaded",
      });
      await expect(
        parent.page.getByRole("button", { name: /create secure invite/i }),
        "a parent may read the roster but not manage it",
      ).toHaveCount(0);
      await expect(
        parent.page.getByRole("heading", { name: "Access log" }),
      ).toHaveCount(0);
      // Invitation secrets never appear on the roster.
      await expect(parent.page.getByText(/token [A-Za-z0-9_-]{4}/)).toHaveCount(
        0,
      );

      // --- Athlete outreach remains unavailable ---------------------------
      // Outreach is draft-only for every role, so the check is that no
      // delivery control exists anywhere the parent can reach, and that the
      // board says so in customer copy rather than leaving it implied.
      await parent.page.goto("/dashboard/support-team", {
        waitUntil: "domcontentloaded",
      });
      await expect(
        parent.page.getByText(/parents cannot send athlete outreach/i).first(),
      ).toBeVisible();

      for (const surface of [
        "/dashboard/support-team",
        "/dashboard/recruiting-fitmap",
      ]) {
        await parent.page.goto(surface, { waitUntil: "domcontentloaded" });
        await expect(
          parent.page.getByRole("button", {
            name: /^(send|send email|send message|deliver)$/i,
          }),
          `${surface} offers no outreach delivery control`,
        ).toHaveCount(0);
      }

      // --- Passport authoring stays with the athlete ----------------------
      // A guardian's ceiling has `journey` read but no `passport_config`
      // write, so the passport opens read-only rather than denied.
      await parent.page.goto("/dashboard/passport", {
        waitUntil: "domcontentloaded",
      });
      await expect(
        parent.page.getByText(/you can review this passport but not edit it/i),
      ).toBeVisible();
      await expect(
        parent.page.getByRole("button", { name: /^(create draft|refresh draft)$/i }),
      ).toHaveCount(0);

      // --- The menu offers only what the parent may open ------------------
      await parent.page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      const offered = await offeredToolNames(parent.page);
      expect(offered, "a guardian keeps journey surfaces").toContain("Home");
      for (const name of offered) {
        const href = await parent.page
          .getByRole("navigation", { name: "Athlete tools" })
          .first()
          .getByRole("link", { name, exact: true })
          .first()
          .getAttribute("href");
        if (!href) continue;
        const response = await parent.page.request.get(href);
        expect(response.status(), `${name} -> ${href}`).toBeLessThan(400);
      }
    } finally {
      await parent.context.close().catch(() => undefined);
      await athlete.context.close().catch(() => undefined);
    }
  });
});
