/**
 * Full Autopilot review lifecycle for one QA parent-review task.
 *
 * Fixture setup is separate from the clicks. An existing open review task is
 * reused. When none exists, a synthetic plan is saved and the domain action
 * builder creates the task. That save is not plan generation.
 */
import { expect, test, type Browser } from "@playwright/test";
import {
  acceptSupportInvite,
  activeAthleteName,
  createSupportInvite,
  expectNoLoadOrDenial,
  gateAuthenticatedAcceptance,
  selectFixtureAthleteIfNeeded,
  waitForReactHydration,
} from "../helpers/authenticated-acceptance";
import { createFreshAuthenticatedContextForExistingUser } from "../helpers/fresh-authenticated-context";
import { ensureQaParentReviewAction } from "../helpers/p3-qa-autopilot-fixture";
import * as qaDb from "../helpers/p3-qa-db";
import { p3QaBaseUrlFailure } from "../../src/lib/ops/p3-qa-fixtures";

test.describe("P3 QA Autopilot review lifecycle", () => {
  test.beforeEach(() => {
    const failure = p3QaBaseUrlFailure(process.env.PLAYWRIGHT_BASE_URL);
    test.skip(failure !== null, `Blocked, not passed: ${failure ?? ""}`);
    gateAuthenticatedAcceptance(["clerk", "athlete", "parent", "coach"]);
  });

  test.afterAll(async () => {
    await qaDb.closeP3QaDb();
  });

  test("athlete submits, guardian approves, athlete completes", async ({ browser }) => {
    const [football] = await qaDb.athletesByName("QA Football Lane");
    expect(football, "QA Football Lane from the journey suite").toBeTruthy();
    const fixture = await ensureQaParentReviewAction(football!.id);
    const before = await qaDb.autopilotActionDetail(fixture.actionId);
    expect(before?.human_review_required, "the task requires human review").toBe(true);
    expect(before?.action_key).toBe("parent-review");
    expect(["todo", "in_progress", "submitted"]).toContain(before?.status);

    const athlete = await createFreshAuthenticatedContextForExistingUser(
      browser,
      process.env.E2E_USER_A_EMAIL!.trim(),
    );
    const guardian = await createFreshAuthenticatedContextForExistingUser(
      browser,
      process.env.E2E_USER_B_EMAIL!.trim(),
    );
    try {
      await athlete.page.goto("/dashboard/autopilot", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(athlete.page, "athlete Autopilot");
      const card = athlete.page.locator(`[data-autopilot-action-id="${fixture.actionId}"]`).first();
      await expect(card, "the athlete can see the review-required action").toBeVisible({
        timeout: 30_000,
      });
      const submit = card.getByRole("button", { name: "Submit for review" });
      await expect(submit, "the athlete can submit the review-required action").toBeVisible();
      await expect(card.getByRole("button", { name: "Approve" })).toHaveCount(0);
      await expect(card.getByRole("button", { name: "Complete" })).toHaveCount(0);
      await waitForReactHydration(submit);
      await submit.click();
      await expect
        .poll(async () => (await qaDb.autopilotActionDetail(fixture.actionId))?.status)
        .toBe("submitted");
      const submittedRow = await qaDb.autopilotActionDetail(fixture.actionId);
      expect(submittedRow?.approval_status).toBe("needs_review");
      const submitterLabel = submittedRow?.reviewed_by;

      await athlete.page.reload({ waitUntil: "domcontentloaded" });
      const submitted = athlete.page.locator(`[data-autopilot-action-id="${fixture.actionId}"]`).first();
      await expect(submitted.getByRole("button", { name: "Approve" }), "the athlete cannot self-approve").toHaveCount(0);
      await expect(submitted.getByRole("button", { name: "Complete" }), "completion waits for approval").toHaveCount(0);

      await denyReview(browser, fixture.actionId, process.env.E2E_USER_C_EMAIL!.trim(), football!.id, "coach");
      if (process.env.E2E_USER_D_EMAIL?.trim()) {
        await denyReview(browser, fixture.actionId, process.env.E2E_USER_D_EMAIL.trim(), football!.id, "unrelated");
      }
      const held = await qaDb.autopilotActionDetail(fixture.actionId);
      expect(held?.approval_status).toBe("needs_review");
      expect(held?.status).toBe("submitted");
      expect(held?.reviewed_by, "an unauthorized visit does not replace the submitter").toBe(submitterLabel);

      await guardian.page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      if ((await activeAthleteName(guardian.page)) !== "QA Football Lane") {
        try {
          await selectFixtureAthleteIfNeeded(guardian.page, "QA Football Lane");
        } catch {
          const invitePath = await createSupportInvite(athlete.page, "guardian");
          await acceptSupportInvite(guardian.page, invitePath);
          await selectFixtureAthleteIfNeeded(guardian.page, "QA Football Lane");
        }
      }
      await guardian.page.goto("/dashboard/autopilot", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(guardian.page, "guardian Autopilot");
      const approve = guardian.page
        .locator(`[data-autopilot-action-id="${fixture.actionId}"]`)
        .getByRole("button", { name: "Approve" });
      await expect(approve).toBeVisible({ timeout: 30_000 });
      await approve.click();
      await expect
        .poll(async () => (await qaDb.autopilotActionDetail(fixture.actionId))?.approval_status)
        .toBe("approved");
      const approved = await qaDb.autopilotActionDetail(fixture.actionId);
      const guardianUser = await qaDb.userByEmail(process.env.E2E_USER_B_EMAIL!.trim());
      const guardianLabel = guardianUser?.full_name.trim() || guardianUser?.email;
      expect(approved?.reviewed_by, "the guardian is recorded as reviewer").toBe(guardianLabel);
      expect(approved?.reviewed_at, "the approval time is recorded").toBeTruthy();
      const events = await qaDb.reviewEventsFor(fixture.actionId);
      expect(events.map((event) => event.event_type)).toEqual(
        expect.arrayContaining(["submitted", "approved"]),
      );
      expect(events.find((event) => event.event_type === "approved")?.reviewer_label).toBe(guardianLabel);

      await athlete.page.reload({ waitUntil: "domcontentloaded" });
      const complete = athlete.page
        .locator(`[data-autopilot-action-id="${fixture.actionId}"]`)
        .getByRole("button", { name: "Complete" });
      await expect(complete).toBeVisible({ timeout: 30_000 });
      await complete.click();
      await expect
        .poll(async () => (await qaDb.autopilotActionDetail(fixture.actionId))?.status)
        .toBe("completed");
      const completed = await qaDb.autopilotActionDetail(fixture.actionId);
      expect(completed?.completed_at).toBeTruthy();
      const completedAt = new Date(completed!.completed_at!).toISOString();
      const eventsAfterComplete = (await qaDb.reviewEventsFor(fixture.actionId)).length;

      await athlete.page.reload({ waitUntil: "domcontentloaded" });
      await expect(
        athlete.page.locator(`[data-autopilot-action-id="${fixture.actionId}"]`).getByRole("button", { name: "Complete" }),
      ).toHaveCount(0);
      const again = await qaDb.autopilotActionDetail(fixture.actionId);
      expect(again?.status).toBe("completed");
      expect(new Date(again!.completed_at!).toISOString()).toBe(completedAt);
      expect(await qaDb.reviewEventsFor(fixture.actionId)).toHaveLength(eventsAfterComplete);
    } finally {
      await guardian.context.close();
      await athlete.context.close();
    }
  });
});

async function denyReview(
  browser: Browser,
  actionId: string,
  email: string,
  footballId: string,
  label: string,
) {
  const user = await qaDb.userByEmail(email);
  const relationships = user ? await qaDb.relationshipsForUser(user.id) : [];
  const activeOnFootball = relationships.some(
    (row) => row.athlete_id === footballId && row.status === "active",
  );
  expect(activeOnFootball, `${label} has no active relationship to this athlete`).toBe(false);
  const session = await createFreshAuthenticatedContextForExistingUser(browser, email);
  try {
    await session.page.goto("/dashboard/autopilot", { waitUntil: "domcontentloaded" });
    await expect(
      session.page.locator(`[data-autopilot-action-id="${actionId}"]`).getByRole("button", { name: "Approve" }),
      `${label} cannot approve this athlete's action`,
    ).toHaveCount(0);
  } finally {
    await session.context.close();
  }
}
