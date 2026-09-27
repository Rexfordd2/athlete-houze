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

      // --- A. Fresh acceptance ---------------------------------------------
      const acceptStarted = Date.now();
      await acceptSupportInvite(parent.page, invitePath);
      test.info().annotations.push({
        type: "fresh-acceptance-ms",
        description: String(Date.now() - acceptStarted),
      });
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

      // --- B. Reopen a completed invite without another acceptance --------
      const reopenStarted = Date.now();
      let acceptancePosts = 0;
      const countAcceptancePost = (request: {
        method: () => string;
        url: () => string;
        headers: () => Record<string, string>;
      }) => {
        if (request.method() !== "POST" || !request.headers()["next-action"]) return;
        const path = new URL(request.url()).pathname;
        if (path.startsWith("/invite/")) acceptancePosts += 1;
      };
      parent.page.on("request", countAcceptancePost);
      await parent.page.goto(invitePath, { waitUntil: "domcontentloaded" });
      await expect(parent.page.locator("[data-invite-hydrated='true']")).toBeVisible();
      await expect(
        parent.page.getByRole("heading", { level: 1 }),
      ).toContainText(/already on .+ support team/i);
      await expect(
        parent.page.getByText(/previous attempt did not finish/i),
      ).toHaveCount(0);
      await parent.page.getByRole("link", { name: "Open support team" }).click();
      await parent.page.waitForURL(/\/dashboard\/support-team/, {
        waitUntil: "domcontentloaded",
      });
      parent.page.off("request", countAcceptancePost);
      expect(acceptancePosts, "a completed reopen does not accept again").toBe(0);
      test.info().annotations.push({
        type: "completed-reopen-ms",
        description: String(Date.now() - reopenStarted),
      });
      expect(await activeAthleteName(parent.page)).toBe(athleteName);

      // --- C. Selection-only recovery after switching athletes ------------
      await parent.page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      const selector = parent.page.locator("#active-athlete-select").first();
      await expect(selector).toBeVisible();
      const options = selector.locator("option");
      const optionCount = await options.count();
      let ownAthleteId = "";
      for (let index = 0; index < optionCount; index += 1) {
        const option = options.nth(index);
        const text = (await option.innerText()).trim();
        const value = await option.getAttribute("value");
        if (
          text.startsWith(FIXTURE_IDENTITY.parent.displayName) &&
          value &&
          value !== parentActiveId
        ) {
          ownAthleteId = value;
          break;
        }
      }
      expect(ownAthleteId, "the parent can select their own athlete").toBeTruthy();
      await Promise.all([
        parent.page.waitForEvent("load"),
        selector.selectOption(ownAthleteId!),
      ]);
      await expect(parent.page.locator("#active-athlete-select").first()).toHaveAttribute(
        "data-active-athlete",
        FIXTURE_IDENTITY.parent.displayName,
      );
      const selectionStarted = Date.now();
      await parent.page.goto(invitePath, { waitUntil: "domcontentloaded" });
      await expect(parent.page.locator("[data-invite-hydrated='true']")).toBeVisible();
      await expect(
        parent.page.getByRole("heading", { level: 1 }),
      ).toContainText(/switch to .+ support team/i);
      await expect(
        parent.page.getByText(/previous attempt did not finish/i),
      ).toHaveCount(0);
      await parent.page
        .getByRole("button", { name: "Open this athlete's support team" })
        .click();
      await parent.page.waitForURL(/\/dashboard\/support-team/, {
        waitUntil: "domcontentloaded",
      });
      test.info().annotations.push({
        type: "selection-recovery-ms",
        description: String(Date.now() - selectionStarted),
      });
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
