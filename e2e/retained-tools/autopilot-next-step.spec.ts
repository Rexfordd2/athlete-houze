/**
 * Scenario 5 — Home and Autopilot name the same next step, one identified
 * Autopilot task is finished, its persisted status survives a fresh load,
 * and the athlete is never offered their own approval.
 */
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  athleteEmail,
  expectNoLoadOrDenial,
  gateAuthenticatedAcceptance,
  signInWithAthleteRecord,
} from "../helpers/authenticated-acceptance";

/** Training is generated with every plan and is completable without review. */
const STABLE_ACTION_KEY = "training-primary";

async function emphasizedStep(
  page: Page,
): Promise<{ id: string; tier: string; actionId: string } | null> {
  const card = page.locator("[data-next-step-id]").first();
  if (!(await card.isVisible().catch(() => false))) return null;
  return {
    id: (await card.getAttribute("data-next-step-id")) ?? "",
    tier: (await card.getAttribute("data-next-step-tier")) ?? "",
    actionId: (await card.getAttribute("data-autopilot-action-id")) ?? "",
  };
}

function actionCard(page: Page, actionId: string): Locator {
  return page.locator(`[data-autopilot-action-id="${actionId}"]`).first();
}

async function ensurePlanExists(page: Page): Promise<void> {
  // Autopilot can sit on the dashboard Suspense shell under Worker load.
  await expect(
    page.getByText(/getting this page ready/i),
  ).toHaveCount(0, { timeout: 90_000 });

  const generate = page.getByRole("button", {
    name: /generate my first plan|regenerate plan/i,
  });
  const hasAction = async () =>
    page
      .locator(
        '[data-autopilot-action-status="todo"], [data-autopilot-action-status="in_progress"]',
      )
      .first()
      .isVisible()
      .catch(() => false);

  if (await hasAction()) return;

  // A temporary load failure still offers Retry rather than Generate.
  const retry = page.getByRole("button", { name: /retry/i });
  if (await retry.isVisible().catch(() => false)) {
    await retry.click();
    await expect(
      page.getByText(/getting this page ready|temporary problem/i),
    ).toHaveCount(0, { timeout: 90_000 });
  }

  // Prior runs may have finished every action. Regenerate until a saved todo
  // exists — a recruiting next-step card alone is not enough.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (await hasAction()) return;
    if (!(await generate.isVisible().catch(() => false))) {
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(
        page.getByText(/getting this page ready/i),
      ).toHaveCount(0, { timeout: 90_000 });
      if (!(await generate.isVisible().catch(() => false))) break;
    }
    await generate.click();
    await expect
      .poll(async () => hasAction(), { timeout: 90_000 })
      .toBeTruthy()
      .catch(() => undefined);
    if (await hasAction()) return;
  }

  if (await hasAction()) return;

  throw new Error(
    "Autopilot has no completable saved action after generate/regenerate. A next-step card alone is not enough.",
  );
}

/**
 * Prefer the emphasized Autopilot action; otherwise the stable training key;
 * otherwise the first remaining executable saved action.
 */
async function identifyActionableTask(page: Page): Promise<string> {
  const step = await emphasizedStep(page);
  if (step?.actionId) return step.actionId;

  await page.getByRole("tab", { name: /^today/i }).click().catch(() => undefined);

  const preferred = page
    .locator(`[data-autopilot-action-key="${STABLE_ACTION_KEY}"]`)
    .filter({
      has: page.locator(
        '[data-autopilot-action-status="todo"], [data-autopilot-action-status="in_progress"]',
      ),
    })
    .first();
  if (await preferred.isVisible().catch(() => false)) {
    const id = await preferred.getAttribute("data-autopilot-action-id");
    if (id) return id;
  }

  const executable = page
    .locator(
      '[data-autopilot-action-status="todo"], [data-autopilot-action-status="in_progress"]',
    )
    .first();
  await expect(
    executable,
    "a saved Autopilot task in todo or in_progress must exist so submit/complete is mandatory",
  ).toBeVisible({ timeout: 15_000 });
  const id = await executable.getAttribute("data-autopilot-action-id");
  expect(id, "the actionable task has a stable id").toBeTruthy();
  return id!;
}

test.describe("Autopilot next step", () => {
  test("Home and Autopilot agree, one identified task is finished, and the athlete cannot approve it", async ({
    browser,
  }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete"]);

    const { context, page } = await signInWithAthleteRecord(
      browser,
      athleteEmail(),
    );

    try {
      await page.goto("/dashboard/autopilot", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Autopilot");
      await expect(
        page.getByRole("heading", { level: 1, name: /your next step/i }),
      ).toBeVisible();

      await ensurePlanExists(page);

      const autopilotStep = await emphasizedStep(page);
      expect(
        autopilotStep,
        "Autopilot names a next step once a plan exists",
      ).not.toBeNull();

      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expect(page.locator("[data-next-step-id]").first()).toBeVisible({
        timeout: 60_000,
      });
      const homeStep = await emphasizedStep(page);
      expect(homeStep?.id, "Home and Autopilot emphasize one step").toBe(
        autopilotStep!.id,
      );
      expect(homeStep?.tier, "and place it in the same tier").toBe(
        autopilotStep!.tier,
      );
      await expect(page.locator("[data-next-step-id]")).toHaveCount(1);

      const emphasized = page.locator("[data-next-step-id]").first();
      await expect(
        emphasized.getByRole("button", { name: /^approve$/i }),
        "an athlete cannot approve their own work",
      ).toHaveCount(0);
      await expect(
        emphasized.getByRole("button", { name: /^reject$/i }),
      ).toHaveCount(0);

      await page.goto("/dashboard/autopilot", { waitUntil: "domcontentloaded" });
      await ensurePlanExists(page);

      const taskId = await identifyActionableTask(page);
      const task = actionCard(page, taskId);
      await expect(task, `task ${taskId} is on the page`).toBeVisible();

      const finish = task.getByRole("button", {
        name: /^(complete|submit for review)$/i,
      });
      await expect(
        finish,
        "the identified task offers Complete or Submit — not a first-button elsewhere",
      ).toBeVisible();
      await finish.click();
      await expect(
        actionCard(page, taskId),
        `task ${taskId} reaches a finished status before reload`,
      ).toHaveAttribute(
        "data-autopilot-action-status",
        /^(completed|submitted)$/,
        { timeout: 30_000 },
      );

      await page.reload({ waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Autopilot after finish");

      const persisted = actionCard(page, taskId);
      await expect(
        persisted,
        "the same task id is still on the page after a fresh load",
      ).toBeVisible();
      const persistedStatus = await persisted.getAttribute(
        "data-autopilot-action-status",
      );
      expect(
        persistedStatus,
        `task ${taskId} persisted a finished status`,
      ).toMatch(/^(completed|submitted)$/);

      const autopilotAfter = await emphasizedStep(page);
      expect(
        autopilotAfter?.id,
        "Autopilot still names a next step after the task is finished",
      ).toBeTruthy();

      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expect(page.locator("[data-next-step-id]").first()).toBeVisible({
        timeout: 60_000,
      });
      const homeAfter = await emphasizedStep(page);
      expect(
        homeAfter?.id,
        "Home and Autopilot agree on the next step after the finish",
      ).toBe(autopilotAfter!.id);
      expect(homeAfter?.tier).toBe(autopilotAfter!.tier);

      await page.goto("/dashboard/autopilot", { waitUntil: "domcontentloaded" });
      await expect(
        page.getByText(/openai|anthropic|gpt-|claude-/i),
        "no provider name is presented as the source of a recommendation",
      ).toHaveCount(0);
    } finally {
      await context.close().catch(() => undefined);
    }
  });
});
