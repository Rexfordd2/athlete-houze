/**
 * Prompt 2 — authenticated production completion against athletehouze.com.
 *
 * Gated by AH_PRODUCTION_COMPLETION=required plus the Clerk ticket identities.
 * Never targets beta.athletehouze.com or the preview Worker.
 */
import { expect, test, type APIResponse, type Page } from "@playwright/test";
import {
  athleteEmail,
  coachEmail,
  createSupportInvite,
  acceptSupportInvite,
  expectNoLoadOrDenial,
  FIXTURE_IDENTITY,
  gateAuthenticatedAcceptance,
  parentEmail,
  readAthleteGateway,
  signInWithAthleteRecord,
  selectFixtureAthleteIfNeeded,
} from "./helpers/authenticated-acceptance";
import { gateProductionCompletion } from "./helpers/production-completion";
import {
  buildRecruitingBoardPayload,
  RECRUITING_INTAKE_DEFAULTS,
} from "../src/lib/recruiting-board/intake-wizard";
import { createEmptyReviewChecklist } from "../src/lib/recruiting-board/message-studio/types";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const COMPLETE_CHECKLIST = Object.fromEntries(
  Object.keys(createEmptyReviewChecklist()).map((key) => [key, true]),
);

type QueueItem = {
  targetId?: string;
  organizationName?: string;
  actionable?: boolean;
  doNotUse?: boolean;
  isPracticeOnly?: boolean;
  messageId?: string | null;
};

type MessageRecord = {
  id: string;
  targetId: string;
  organizationName: string;
  subject: string;
  body: string;
  greeting: string;
  closing: string;
  versionToken: string;
  status: string;
  copiedAt: string | null;
  manuallySentAt: string | null;
  parentReviewRequired: boolean;
  parentReviewStatus: string;
  isPracticeDraft: boolean;
};

function jsonHeaders(): Record<string, string> {
  return { Accept: "application/json", "Content-Type": "application/json" };
}

async function readJson<T>(res: APIResponse): Promise<T> {
  return (await res.json()) as T;
}

async function revokeShareRowByHref(page: Page, href: string): Promise<void> {
  const row = page
    .locator("[data-passport-share-link][data-passport-share-status='active']")
    .filter({ has: page.locator(`a[href="${href}"]`) });
  await expect(row, `active share row for ${href}`).toBeVisible();
  await row.getByRole("button", { name: /revoke link/i }).click();
  await expect(page.locator(`a[href="${href}"]`)).toHaveCount(0, {
    timeout: 30_000,
  });
}

async function drainActivePassportShares(page: Page): Promise<void> {
  for (let i = 0; i < 25; i += 1) {
    const leftover = page
      .locator("[data-passport-share-link][data-passport-share-status='active']")
      .first();
    if ((await leftover.count()) === 0) return;
    const leftoverHref = await leftover.locator("a").getAttribute("href");
    if (!leftoverHref) return;
    await leftover.getByRole("button", { name: /revoke link/i }).click();
    await expect(page.locator(`a[href="${leftoverHref}"]`)).toHaveCount(0, {
      timeout: 30_000,
    });
  }
  await expect(
    page.locator("[data-passport-share-link][data-passport-share-status='active']"),
  ).toHaveCount(0);
}

async function expectDraftFieldContains(
  page: Page,
  sessionId: string,
  messageId: string,
  field: "body" | "subject",
  snippet: string,
): Promise<void> {
  await expect
    .poll(
      async () => {
        const res = await page.request.get(
          `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(messageId)}`,
          { headers: { Accept: "application/json" } },
        );
        if (res.status() !== 200) return "";
        const json = await readJson<{ message?: MessageRecord }>(res);
        return json.message?.[field] ?? "";
      },
      { timeout: 30_000 },
    )
    .toContain(snippet);
}

async function expectDraftBodyContains(
  page: Page,
  sessionId: string,
  messageId: string,
  snippet: string,
): Promise<void> {
  await expectDraftFieldContains(page, sessionId, messageId, "body", snippet);
}

const PARENT_APPROVE_NAME =
  /^(approve|approve reviewed proof|re-approve new evidence)$/i;

async function waitForBoardQueue(page: Page, sessionId: string): Promise<QueueItem[]> {
  let queue: QueueItem[] = [];
  await expect
    .poll(
      async () => {
        await page.request.post(
          `/api/recruiting-board/${encodeURIComponent(sessionId)}/build-status`,
          { headers: jsonHeaders() },
        );
        const res = await page.request.get(
          `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages`,
          { headers: { Accept: "application/json" } },
        );
        if (res.status() !== 200) return 0;
        const body = await readJson<{ queue?: QueueItem[] }>(res);
        queue = body.queue ?? [];
        return queue.length;
      },
      { timeout: 120_000 },
    )
    .toBeGreaterThan(0);
  return queue;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function saveGraphField(
  page: Page,
  fieldId: string,
  value: string,
): Promise<void> {
  const field = page.getByLabel("Field", { exact: true });
  const form = page
    .locator("form")
    .filter({ has: page.getByLabel("Field", { exact: true }) });
  const save = form.getByRole("button", { name: /^save$/i });
  await expect(field).toBeVisible({ timeout: 20_000 });
  await expect(save, "previous Graph save finished").toHaveText(/^save$/i, {
    timeout: 15_000,
  });
  await field.selectOption(fieldId);
  const selectedLabel = (
    await field.evaluate((el) => {
      if (!(el instanceof HTMLSelectElement)) return "";
      return el.selectedOptions[0]?.textContent ?? "";
    })
  )
    .split("—")
    .pop()
    ?.trim();
  if (!selectedLabel) {
    throw new Error(`Graph field ${fieldId} did not expose a visible label`);
  }
  const valueField = page.getByLabel("Value", { exact: true });
  await expect(valueField).toBeVisible();
  const tagName = await valueField.evaluate((el) => el.tagName);
  const inputType = await valueField.evaluate((el) =>
    el instanceof HTMLInputElement ? el.type : "",
  );
  if (tagName === "SELECT") {
    await valueField.selectOption(value);
  } else if (inputType === "number") {
    await valueField.click();
    await valueField.press("ControlOrMeta+A");
    await valueField.press("Backspace");
    await valueField.pressSequentially(value, { delay: 40 });
    await expect(valueField, "ordinary typing populated the number field").toHaveValue(
      value,
    );
  } else {
    await valueField.click();
    await valueField.fill(value);
    await expect(valueField).toHaveValue(value);
  }
  await expect(save).toBeEnabled({ timeout: 10_000 });
  await save.click();
  await expect(form.getByRole("status")).toHaveText(
    new RegExp(
      `Saved\\.\\s+${escapeRegExp(selectedLabel)} is now on the Evidence tab as self-reported`,
      "i",
    ),
    { timeout: 30_000 },
  );
  await expect(save).toHaveText(/^save$/i);
}

async function seedAutopilotCompleteness(page: Page): Promise<void> {
  await page.goto("/dashboard/autopilot", { waitUntil: "domcontentloaded" });
  await expectNoLoadOrDenial(page, "Autopilot");
  const generate = page.getByRole("button", {
    name: /^(generate plan|regenerate plan)$/i,
  });
  if (await generate.isVisible().catch(() => false)) {
    await generate.click();
    await expect(page.locator("[data-autopilot-action-id]").first())
      .toBeVisible({ timeout: 180_000 })
      .catch(() => undefined);
  }
  const complete = page.getByRole("button", { name: /^complete$/i }).first();
  if (await complete.isVisible().catch(() => false)) {
    await complete.click();
    await expect(
      page
        .locator("[data-autopilot-action-status='completed']")
        .first()
        .or(page.getByText(/completion failed/i)),
    )
      .toBeVisible({ timeout: 60_000 })
      .catch(() => undefined);
  }
}

async function dumpReadiness(page: Page): Promise<string> {
  await page.goto("/dashboard/passport", { waitUntil: "domcontentloaded" });
  const dims = await page.locator("[data-readiness-dimension]").evaluateAll((els) =>
    els.map(
      (el) =>
        `${el.getAttribute("data-readiness-dimension")}=${el.getAttribute("data-readiness-dimension-value")}`,
    ),
  );
  const score = (
    (await page.locator("[data-readiness-score]").first().textContent()) ?? ""
  ).trim();
  return `score=${score} dims=${dims.join(",")}`;
}

async function ensureOwnedBoard(page: Page): Promise<string> {
  const resume = await page.request.get("/api/recruiting-board/resume", {
    headers: { Accept: "application/json" },
  });
  let sessionId: string | null = null;
  if (resume.status() === 200) {
    const body = await readJson<{ sessionId?: unknown }>(resume);
    if (typeof body.sessionId === "string" && UUID.test(body.sessionId)) {
      sessionId = body.sessionId;
    }
  }
  if (!sessionId) {
    const build = await page.request.post("/api/recruiting-board/build", {
      data: buildRecruitingBoardPayload({
        ...RECRUITING_INTAKE_DEFAULTS,
        position: "QB",
        gradYear: String(new Date().getUTCFullYear() + 1),
        desiredLevels: ["college_fbs", "college_fcs", "college_d2"],
        statesRegions: ["CA", "TX"],
        academicGpaOptional: "3.5+",
        urgency: "medium",
      }),
      headers: { Accept: "application/json" },
    });
    expect(build.status(), "authenticated board build").toBe(202);
    const built = await readJson<{
      sessionId?: unknown;
      authenticatedOwner?: unknown;
      claimToken?: unknown;
    }>(build);
    expect(built.authenticatedOwner).toBe(true);
    expect(built.claimToken).toBeUndefined();
    expect(String(built.sessionId)).toMatch(UUID);
    sessionId = String(built.sessionId);
  }
  await waitForBoardQueue(page, sessionId);
  return sessionId;
}

function supportedDraft(schoolName: string): {
  subject: string;
  greeting: string;
  body: string;
  closing: string;
} {
  const athlete = FIXTURE_IDENTITY.athlete;
  return {
    subject: `${athlete.position} interest in ${schoolName}`,
    greeting: `Hello ${schoolName} recruiting staff`,
    body: [
      `My name is ${athlete.displayName}.`,
      `I am a ${athlete.position} in the class of ${new Date().getUTCFullYear() + 1}.`,
      `I am ${athlete.heightIn} ${athlete.heightUnit} as recorded on my Athlete Graph.`,
      `I am writing only to ${schoolName} because the verified board listed this program as a fit.`,
      "I would like to complete your official recruiting questionnaire when you are ready.",
      "Thank you for your time.",
    ].join(" "),
    closing: "Thank you",
  };
}

function inventedDraft(schoolName: string): {
  subject: string;
  greeting: string;
  body: string;
  closing: string;
} {
  return {
    subject: `Guaranteed offer at ${schoolName}`,
    greeting: `Hello ${schoolName} staff`,
    body: "I run a 4.4s forty and weigh 185 lbs. You need a QB and I have scholarship offers from three schools. The roster spot is available.",
    closing: "Thanks",
  };
}

test.describe.configure({ mode: "serial" });

test.describe("production completion Prompt 2", () => {
  test("Message Studio navigation, drafts, graph, passport, parent, and next actions", async ({
    browser,
  }) => {
    test.setTimeout(20 * 60_000);
    gateProductionCompletion(["clerk", "athlete", "parent", "coach"]);
    gateAuthenticatedAcceptance(["clerk", "athlete", "parent", "coach"]);

    const athlete = await signInWithAthleteRecord(browser, athleteEmail());
    const parent = await signInWithAthleteRecord(browser, parentEmail());
    const coach = await signInWithAthleteRecord(browser, coachEmail());

    try {
      const page = athlete.page;
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Home");
      const authCheck = await page.request.get("/api/auth/check");
      expect(authCheck.status(), "repaired auth check stays 200").toBe(200);
      const gateway = await readAthleteGateway(page);
      expect(gateway.httpStatus, "athlete-context stays authorized").toBe(200);
      expect(gateway.status).toBe("READY");

      await page.goto("/dashboard/intelligence?tab=evidence", {
        waitUntil: "domcontentloaded",
      });
      await expectNoLoadOrDenial(page, "Intelligence");
      await expect(
        page.getByText(/not connected/i).first(),
        "GameSpeed and Ledger stay disconnected",
      ).toBeVisible();
      const intelligenceCopy = (await page.content()).toLowerCase();
      expect(intelligenceCopy).not.toMatch(/gamespeed[^<]{0,80}(?<!not )connected/);
      expect(intelligenceCopy).not.toMatch(/\bledger\b[^<]{0,80}(?<!not )connected/);

      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Home");

      const studioNav = page
        .locator("[data-athlete-tool-sidebar='true']")
        .getByRole("link", { name: "Message Studio", exact: true })
        .or(
          page
            .getByRole("navigation", { name: "Athlete tools" })
            .getByRole("link", { name: "Message Studio", exact: true }),
        )
        .first();
      await expect(studioNav, "Message Studio is a primary destination").toBeVisible();
      const studioHref = await studioNav.getAttribute("href");
      expect(studioHref).toMatch(/\/dashboard\/recruiting-board\/drafts/);

      const sessionId = await ensureOwnedBoard(page);

      const parentDenied = await parent.page.request.get(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}`,
        { headers: { Accept: "application/json" } },
      );
      expect(
        [200, 404].includes(parentDenied.status()),
        "parent board read is existence-hiding or leftover invite from a prior run",
      ).toBe(true);
      expect(await parentDenied.text()).not.toMatch(
        /claimToken|clerkSubject|authenticatedOwnerUserId|SELECT |INSERT |stack/i,
      );

      const coachDenied = await coach.page.request.get(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages`,
        { headers: { Accept: "application/json" } },
      );
      expect(coachDenied.status(), "uninvited coach cannot read studio messages").toBe(404);

      await page.goto(studioHref ?? "/dashboard/recruiting-board/drafts", {
        waitUntil: "domcontentloaded",
      });
      expect(page.url()).toMatch(/\/dashboard\/recruiting-board\/drafts/);
      await expect(
        page.getByRole("heading", { name: /Message Studio/i }).first(),
      ).toBeVisible();

      await page.goto("/dashboard/recruiting-board/drafts", {
        waitUntil: "domcontentloaded",
      });
      const afterDirect = page.url();
      expect(afterDirect).toMatch(/\/dashboard\/recruiting-board\/drafts/);
      if (/[?&]session=/.test(afterDirect)) {
        expect(afterDirect).toContain(sessionId);
      } else {
        const openBoard = page.getByRole("link", { name: /open this board/i }).first();
        if (await openBoard.isVisible().catch(() => false)) {
          await openBoard.click();
          await page.waitForLoadState("domcontentloaded");
        }
      }

      await page.goto(
        `/dashboard/recruiting-board/drafts?session=${encodeURIComponent(sessionId)}`,
        { waitUntil: "domcontentloaded" },
      );
      expect(page.url()).toContain(sessionId);
      await expectNoLoadOrDenial(page, "Message Studio direct session");
      await expect(page.getByRole("heading", { name: /Schools/i })).toBeVisible();

      const foreign = await page.request.get(
        `/api/recruiting-board/${encodeURIComponent("00000000-0000-4000-8000-000000000099")}/messages`,
        { headers: { Accept: "application/json" } },
      );
      expect(foreign.status()).toBe(404);

      const queue = await waitForBoardQueue(page, sessionId);
      const actionable = queue.filter(
        (item) =>
          item.actionable &&
          !item.doNotUse &&
          !item.isPracticeOnly &&
          typeof item.targetId === "string" &&
          typeof item.organizationName === "string",
      );
      expect(actionable.length, "two college targets are available").toBeGreaterThanOrEqual(2);
      const firstSchool = actionable[0]!;
      const secondSchool = actionable[1]!;
      expect(firstSchool.organizationName).not.toBe(secondSchool.organizationName);

      async function createAndSaveDraft(
        target: QueueItem,
        draft: ReturnType<typeof supportedDraft>,
      ): Promise<MessageRecord> {
        const created = await page.request.post(
          `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages`,
          {
            data: { targetId: target.targetId, createFromScratch: true },
            headers: jsonHeaders(),
          },
        );
        expect(created.status(), `create draft for ${target.organizationName}`).toBe(200);
        const createdBody = await readJson<{ message?: MessageRecord }>(created);
        expect(createdBody.message?.id).toBeTruthy();
        const message = createdBody.message!;
        const saved = await page.request.patch(
          `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(message.id)}`,
          {
            data: {
              versionToken: message.versionToken,
              subject: draft.subject,
              greeting: draft.greeting,
              body: draft.body,
              closing: draft.closing,
              checklist: COMPLETE_CHECKLIST,
              explicitSave: true,
            },
            headers: jsonHeaders(),
          },
        );
        expect(saved.status(), "draft save").toBe(200);
        const savedBody = await readJson<{ message?: MessageRecord }>(saved);
        expect(savedBody.message?.body).toContain(target.organizationName!);
        return savedBody.message!;
      }

      const draftOne = await createAndSaveDraft(
        firstSchool,
        supportedDraft(firstSchool.organizationName!),
      );
      const draftTwo = await createAndSaveDraft(
        secondSchool,
        supportedDraft(secondSchool.organizationName!),
      );

      await page.reload({ waitUntil: "domcontentloaded" });
      const afterReload = await page.request.get(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(draftOne.id)}`,
        { headers: { Accept: "application/json" } },
      );
      expect(afterReload.status()).toBe(200);
      const reloaded = await readJson<{ message?: MessageRecord }>(afterReload);
      expect(reloaded.message?.body).toContain(firstSchool.organizationName!);

      const staleToken = draftTwo.versionToken;
      const conflictBody = `${draftTwo.body} Concurrent edit from another tab.`;
      const firstWrite = await page.request.patch(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(draftTwo.id)}`,
        {
          data: {
            versionToken: staleToken,
            subject: draftTwo.subject,
            greeting: draftTwo.greeting,
            body: conflictBody,
            closing: draftTwo.closing,
            explicitSave: true,
          },
          headers: jsonHeaders(),
        },
      );
      expect(firstWrite.status()).toBe(200);
      const firstWriteBody = await readJson<{ message?: MessageRecord }>(firstWrite);
      const conflict = await page.request.patch(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(draftTwo.id)}`,
        {
          data: {
            versionToken: staleToken,
            subject: draftTwo.subject,
            greeting: draftTwo.greeting,
            body: `${draftTwo.body} Stale token should lose.`,
            closing: draftTwo.closing,
            explicitSave: true,
          },
          headers: jsonHeaders(),
        },
      );
      expect(conflict.status(), "stale edit is a version conflict").toBe(409);
      const conflictJson = await readJson<{ code?: string }>(conflict);
      expect(conflictJson.code).toBe("VERSION_CONFLICT");
      expect(firstWriteBody.message?.body).toContain("Concurrent edit");

      await page.goto(
        `/dashboard/recruiting-board/drafts?session=${encodeURIComponent(sessionId)}&target=${encodeURIComponent(firstSchool.targetId!)}`,
        { waitUntil: "domcontentloaded" },
      );
      const bodyField = page.getByLabel(/message body/i);
      await expect(bodyField).toBeVisible({ timeout: 60_000 });
      await page.context().setOffline(true);
      await bodyField.fill(`${draftOne.body} Offline note.`);
      await expect(page.getByText("Offline — changes not saved")).toBeVisible({
        timeout: 15_000,
      });
      await page.context().setOffline(false);
      await expect(page.getByText("Saved", { exact: true })).toBeVisible({ timeout: 30_000 });

      const invented = inventedDraft(firstSchool.organizationName!);
      const latest = await page.request.get(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(draftOne.id)}`,
        { headers: { Accept: "application/json" } },
      );
      const latestBody = await readJson<{ message?: MessageRecord }>(latest);
      const inventedSave = await page.request.patch(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(draftOne.id)}`,
        {
          data: {
            versionToken: latestBody.message!.versionToken,
            subject: invented.subject,
            greeting: invented.greeting,
            body: invented.body,
            closing: invented.closing,
            checklist: COMPLETE_CHECKLIST,
            status: "ready_to_copy",
            explicitSave: true,
          },
          headers: jsonHeaders(),
        },
      );
      expect(inventedSave.status(), "invented claims cannot be marked ready to copy").toBe(400);

      const restored = await createAndSaveDraft(
        firstSchool,
        supportedDraft(firstSchool.organizationName!),
      );
      const copyOutcome = await page.request.post(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(restored.id)}/outcome`,
        {
          data: { versionToken: restored.versionToken, outcome: "copied" },
          headers: jsonHeaders(),
        },
      );
      expect(copyOutcome.status(), "supported draft can be copied").toBe(200);
      const copied = await readJson<{
        message?: MessageRecord;
        copyOnlyReminder?: string | null;
      }>(copyOutcome);
      expect(copied.copyOnlyReminder).toMatch(/send it yourself/i);
      expect(copied.message?.status).toBe("copied");
      expect(copied.message?.copiedAt).toBeTruthy();
      expect(copied.message?.manuallySentAt).toBeNull();

      await page.route("**/messages/**/assist", (route) =>
        route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({
            error:
              "AI help is temporarily unavailable. Your message is saved and you can continue editing.",
          }),
        }),
      );
      await page.goto(
        `/dashboard/recruiting-board/drafts?session=${encodeURIComponent(sessionId)}&target=${encodeURIComponent(secondSchool.targetId!)}`,
        { waitUntil: "domcontentloaded" },
      );
      const aiButton = page.getByRole("button", { name: /improve this message/i });
      await expect(
        aiButton,
        "AI assist control must be present; a hidden control is a failure",
      ).toBeVisible();
      const intercepted = await page.evaluate(
        async ({ sessionId: sid, messageId }) => {
          const res = await fetch(
            `/api/recruiting-board/${encodeURIComponent(sid)}/messages/${encodeURIComponent(messageId)}/assist`,
            {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                operation: "improve",
                idempotencyKey: `e2e-ai-outage-${Date.now()}`,
              }),
            },
          );
          const json = (await res.json().catch(() => ({}))) as { error?: string };
          return { status: res.status, error: json.error ?? "" };
        },
        { sessionId, messageId: draftTwo.id },
      );
      expect(intercepted.status, "intercepted AI assist is 503").toBe(503);
      expect(intercepted.error).toMatch(/temporarily unavailable|continue editing/i);
      const subjectField = page.getByLabel(/^subject$/i);
      await expect(
        subjectField,
        "manual subject edit while AI is down",
      ).toBeVisible();
      const manualSubject = `Manual edit while AI is down — ${secondSchool.organizationName}`;
      await subjectField.click();
      await subjectField.press("ControlOrMeta+A");
      await subjectField.press("Backspace");
      await subjectField.pressSequentially(manualSubject, { delay: 20 });
      await expect(subjectField, "ordinary typing populated the subject").toHaveValue(
        manualSubject,
      );
      await subjectField.press("Tab");
      await expectDraftFieldContains(
        page,
        sessionId,
        draftTwo.id,
        "subject",
        "Manual edit while AI is down",
      );
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(page.getByLabel(/^subject$/i)).toHaveValue(manualSubject);
      const afterAiOutage = await page.request.get(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(draftTwo.id)}`,
        { headers: { Accept: "application/json" } },
      );
      expect(afterAiOutage.status(), "manual AI-outage edit persisted").toBe(200);
      const afterAiBody = await readJson<{ message?: MessageRecord }>(afterAiOutage);
      expect(afterAiBody.message?.subject).toContain("Manual edit while AI is down");
      await page.unroute("**/messages/**/assist");

      await page.goto("/dashboard/athlete-graph?tab=profile", {
        waitUntil: "domcontentloaded",
      });
      await expectNoLoadOrDenial(page, "Athlete Graph profile");
      await expect(page.getByLabel("Field", { exact: true })).toHaveValue("height_in");
      await saveGraphField(page, "height_in", FIXTURE_IDENTITY.athlete.heightIn);
      await saveGraphField(
        page,
        "athlete_strength",
        "Synthetic fixture: quick release from a clean pocket",
      );
      await saveGraphField(
        page,
        "development_goal",
        "Synthetic fixture: footwork under pressure",
      );
      await saveGraphField(
        page,
        "film_url",
        "https://example.com/synthetic-hudl/preview-athlete-reed",
      );
      await saveGraphField(page, "forty_yard_s", "4.72");
      await saveGraphField(page, "vertical_jump_in", "28");
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/dashboard/athlete-graph?tab=profile", {
        waitUntil: "domcontentloaded",
      });
      await expectNoLoadOrDenial(page, "Athlete Graph profile mobile");
      await saveGraphField(page, "vertical_jump_in", "29");
      await page.setViewportSize({ width: 1280, height: 720 });
      await saveGraphField(
        page,
        "competition_stat",
        "Synthetic fixture: 2026 spring 7-on-7, 12 attempts, 8 completions, athlete-reported",
      );
      await seedAutopilotCompleteness(page);

      await page.goto("/dashboard/athlete-graph?tab=evidence", {
        waitUntil: "domcontentloaded",
      });
      const heightRow = page
        .locator("[data-graph-measurement]")
        .filter({ hasText: "Height" })
        .filter({ hasText: FIXTURE_IDENTITY.athlete.heightIn })
        .first();
      await expect(heightRow).toBeVisible();
      await expect(heightRow).toHaveAttribute(
        "data-graph-measurement-value",
        FIXTURE_IDENTITY.athlete.heightIn,
      );
      await expect(heightRow).toHaveAttribute(
        "data-graph-measurement-unit",
        FIXTURE_IDENTITY.athlete.heightUnit,
      );
      await expect(heightRow).toHaveAttribute(
        "data-graph-measurement-source",
        "athlete_self",
      );
      await expect(heightRow).toHaveAttribute(
        "data-graph-measurement-observed-at",
        /.T/,
      );
      await expect(heightRow).toHaveAttribute(
        "data-graph-measurement-visibility",
        /support_team|coach_relevant|share_safe_passport|athlete/,
      );
      await expect(heightRow).toContainText(/observed/i);
      await expect(heightRow).toContainText(/visible to/i);

      await page.goto("/dashboard/passport", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Passport");
      const draftButton = page.getByRole("button", {
        name: /^(create draft|refresh draft)$/i,
      });
      await expect(draftButton).toBeVisible();
      await expect(draftButton).toBeEnabled();
      await draftButton.click();
      await expect(
        page.getByText(/draft (creation|refresh) complete\./i),
      ).toBeVisible({ timeout: 60_000 });
      await page.reload({ waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Passport after draft");

      const proofButton = page.getByRole("button", { name: /build proof cards/i });
      await expect(proofButton).toBeVisible();
      await expect(proofButton).toBeEnabled({ timeout: 30_000 });
      await proofButton.click();
      await expect(
        page.getByText(/proof card generation complete\./i),
      ).toBeVisible({ timeout: 60_000 });

      const scoreButton = page.getByRole("button", {
        name: /update completeness score|recalculate score/i,
      });
      await expect(scoreButton).toBeVisible();
      await expect(scoreButton).toBeEnabled({ timeout: 30_000 });
      await scoreButton.click();
      await expect(
        page.getByText(/completeness update complete\./i),
      ).toBeVisible({ timeout: 30_000 });

      await page.goto("/dashboard/passport?tab=sharing", {
        waitUntil: "domcontentloaded",
      });
      await drainActivePassportShares(page);
      await expect(page.locator("[data-passport-id]").first()).toBeVisible();
      await expect(page.locator("[data-passport-id]").first()).not.toHaveAttribute(
        "data-passport-status",
        "published",
      );
      await expect(page.locator("[data-passport-id]").first()).toHaveAttribute(
        "data-review-status",
        /needs_review|draft/,
      );
      await expect(
        page.getByRole("button", { name: /^approve$/i }),
        "athlete cannot self-approve",
      ).toHaveCount(0);

      const invitePath = await createSupportInvite(page, "guardian");
      await acceptSupportInvite(parent.page, invitePath);
      await parent.page.goto("/dashboard/passport?tab=sharing", {
        waitUntil: "domcontentloaded",
      });
      await selectFixtureAthleteIfNeeded(
        parent.page,
        FIXTURE_IDENTITY.athlete.displayName,
      );
      await parent.page.goto("/dashboard/passport?tab=sharing", {
        waitUntil: "domcontentloaded",
      });
      const parentApprove = parent.page.getByRole("button", {
        name: PARENT_APPROVE_NAME,
      });
      await expect(
        parentApprove,
        "fresh parent approval control is required; leftover approved state is a failure",
      ).toBeVisible();
      await expect(parentApprove).toBeEnabled();
      await parentApprove.click();
      await expect(parent.page.getByText(/approval complete/i)).toBeVisible({
        timeout: 30_000,
      });
      await expect(
        parent.page.locator("[data-review-status='approved']").first(),
      ).toBeVisible();
      await expect(
        parent.page.getByRole("button", { name: /^(create draft|refresh draft)$/i }),
      ).toHaveCount(0);

      await page.goto("/dashboard/passport?tab=sharing", {
        waitUntil: "domcontentloaded",
      });
      const sharingPanel = page.locator("[data-passport-id]").first();
      await expect(sharingPanel).toBeVisible();
      const passportId = await sharingPanel.getAttribute("data-passport-id");
      expect(passportId, "passport id").toMatch(UUID);
      const expectedUpdatedAt = await sharingPanel.getAttribute("data-passport-updated-at");
      const currentScore = Number(
        (await sharingPanel.getAttribute("data-readiness-score")) ?? "NaN",
      );
      const eligibleAttr = await sharingPanel.getAttribute("data-publication-eligible");
      const reviewStatus = await sharingPanel.getAttribute("data-review-status");
      const passportStatus = await sharingPanel.getAttribute("data-passport-status");

      if (Number.isFinite(currentScore) && currentScore < 60) {
        const denied = await page.request.post("/api/passport/publish", {
          data: { passportId, expectedUpdatedAt },
          headers: jsonHeaders(),
        });
        expect(denied.status(), "below-threshold publish is 4xx").toBe(422);
        const deniedBody = await readJson<{
          error?: string;
          code?: string;
          eligibility?: { nextAction?: { href?: string } };
        }>(denied);
        expect(deniedBody.code).toBe("below_threshold");
        expect(deniedBody.error).toMatch(/completeness|threshold|60/i);
        expect(deniedBody.eligibility?.nextAction?.href).toBeTruthy();
        const prematureShare = await page.request.post("/api/passport/share-link", {
          data: { passportId, audience: "coach", expiresInDays: 7 },
          headers: jsonHeaders(),
        });
        expect(prematureShare.status(), "ineligible passport cannot mint a share").not.toBe(200);
        const dump = await dumpReadiness(page);
        throw new Error(
          `Passport current score ${currentScore} is still below 60 after supported inputs (board, voice, film, testing, proof cards, autopilot). Positive publish journey cannot be declared complete. ${dump}`,
        );
      }

      expect(reviewStatus, "parent approval recorded").toBe("approved");
      expect(passportStatus, "fresh journey starts unpublished").not.toBe("published");
      expect(eligibleAttr, "approved eligible passport can publish").toBe("true");
      const publishBtn = page.getByRole("button", { name: /publish passport/i });
      await expect(publishBtn).toBeEnabled();
      await publishBtn.click();
      await expect(page.getByText(/publish complete/i)).toBeVisible({
        timeout: 30_000,
      });

      await page.goto("/dashboard/passport?tab=sharing", {
        waitUntil: "domcontentloaded",
      });
      await expect(page.locator("[data-passport-id]").first()).toHaveAttribute(
        "data-passport-status",
        "published",
      );

      const coachPublish = await coach.page.request.post("/api/passport/publish", {
        data: { passportId },
        headers: jsonHeaders(),
      });
      expect(coachPublish.status(), "cross-athlete publish is existence-hiding").toBe(404);

      const shortExpiry = new Date(Date.now() + 4_000).toISOString();
      const shortShare = await page.request.post("/api/passport/share-link", {
        data: {
          passportId,
          audience: "coach",
          expiresAt: shortExpiry,
        },
        headers: jsonHeaders(),
      });
      expect(shortShare.status(), "coach share with expiry").toBe(200);
      const shortShareBody = await readJson<{ sharePath?: string; shareToken?: string }>(
        shortShare,
      );
      expect(shortShareBody.sharePath).toMatch(/^\/passport\/share\//);

      const signedOut = await browser.newContext();
      try {
        const publicPage = await signedOut.newPage();
        const shareResponse = await publicPage.goto(shortShareBody.sharePath!, {
          waitUntil: "domcontentloaded",
        });
        expect(shareResponse?.status(), "signed-out coach share is visible").toBe(200);
        await expect(
          publicPage.getByRole("heading", { name: FIXTURE_IDENTITY.athlete.displayName }),
        ).toBeVisible();
        await expect(publicPage.getByText(/synthetic fixture/i).first()).toBeVisible();
        expect((await publicPage.content()).toLowerCase()).not.toContain("scholarship offer");
        expect(await publicPage.content()).not.toMatch(/parent note|internal draft/i);
        expect(await publicPage.content()).not.toMatch(
          /MARKER_REJECTED|MARKER_PRIVATE|MARKER_UNLINKED|MARKER_POST_APPROVAL/,
        );
      } finally {
        await signedOut.close().catch(() => undefined);
      }

      await page.waitForTimeout(5_000);
      const expired = await page.request.get(shortShareBody.sharePath!, {
        headers: { Accept: "text/html" },
      });
      expect(expired.status(), "expired share is gone").toBe(404);

      const lastingShare = await page.request.post("/api/passport/share-link", {
        data: { passportId, audience: "recruiter", expiresInDays: 7 },
        headers: jsonHeaders(),
      });
      expect(lastingShare.status()).toBe(200);
      const lastingBody = await readJson<{ sharePath?: string }>(lastingShare);
      expect(lastingBody.sharePath).toMatch(/^\/passport\/share\//);

      await page.goto(
        `/dashboard/recruiting-board/drafts?session=${encodeURIComponent(sessionId)}&target=${encodeURIComponent(firstSchool.targetId!)}`,
        { waitUntil: "domcontentloaded" },
      );
      const insertLink = page.getByRole("button", { name: /insert passport link/i });
      await expect(insertLink).toBeVisible();
      await insertLink.click();
      const bodyArea = page
        .locator("label")
        .filter({ hasText: /message body/i })
        .locator("textarea");
      await expect(bodyArea).toHaveValue(/\/passport\/share\//);
      expect(
        await bodyArea.inputValue(),
        "Studio inserted the lasting recruiter share",
      ).toContain(lastingBody.sharePath!);
      await expectDraftBodyContains(
        page,
        sessionId,
        draftOne.id,
        lastingBody.sharePath!,
      );

      await page.goto(
        `/dashboard/recruiting-board/drafts?session=${encodeURIComponent(sessionId)}&target=${encodeURIComponent(secondSchool.targetId!)}`,
        { waitUntil: "domcontentloaded" },
      );
      const insertSecond = page.getByRole("button", { name: /insert passport link/i });
      await expect(insertSecond).toBeVisible();
      await insertSecond.click();
      await expectDraftBodyContains(
        page,
        sessionId,
        draftTwo.id,
        lastingBody.sharePath!,
      );

      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/dashboard/passport?tab=sharing", {
        waitUntil: "domcontentloaded",
      });
      await expect(page.getByRole("button", { name: /revoke link/i }).first()).toBeVisible();
      await page.setViewportSize({ width: 1280, height: 720 });

      await page.goto("/dashboard/passport?tab=sharing", {
        waitUntil: "domcontentloaded",
      });
      const lastingPath = lastingBody.sharePath!;
      await revokeShareRowByHref(page, lastingPath);
      const revoked = await page.request.get(lastingPath, {
        headers: {
          Accept: "text/html",
          "Cache-Control": "no-cache",
          Pragma: "no-cache",
        },
      });
      expect(revoked.status(), "revoked share is gone").toBe(404);
      await drainActivePassportShares(page);

      const freshAnon = await browser.newContext();
      try {
        const freshPage = await freshAnon.newPage();
        const freshRes = await freshPage.goto(lastingPath, {
          waitUntil: "domcontentloaded",
        });
        expect(freshRes?.status(), "revoked share is gone in a fresh signed-out session").toBe(
          404,
        );
      } finally {
        await freshAnon.close().catch(() => undefined);
      }

      await page.goto(
        `/dashboard/recruiting-board/drafts?session=${encodeURIComponent(sessionId)}&target=${encodeURIComponent(firstSchool.targetId!)}`,
        { waitUntil: "domcontentloaded" },
      );
      await expect(page.getByRole("button", { name: /insert passport link/i })).toHaveCount(0);
      await expect(
        page.getByText(/create a published coach or recruiter passport share first/i),
      ).toBeVisible();
      await expect(page.getByLabel(/message body/i)).toHaveValue(/\/passport\/share\//);
      await expect(
        page.getByText(/no longer the active share|replace it before you copy/i),
      ).toBeVisible();

      const parentMessages = await parent.page.request.get(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages`,
        { headers: { Accept: "application/json" } },
      );
      expect(
        [200, 404].includes(parentMessages.status()),
        "parent board read is existence-hiding or authorized",
      ).toBe(true);
      const parentCreate = await parent.page.request.post(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages`,
        {
          data: { targetId: firstSchool.targetId, createFromScratch: true },
          headers: jsonHeaders(),
        },
      );
      expect(parentCreate.status(), "parent cannot author outreach").toBe(404);
      const parentReview = await parent.page.request.post(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(restored.id)}/parent-review`,
        {
          data: { versionToken: copied.message!.versionToken, decision: "approved" },
          headers: jsonHeaders(),
        },
      );
      expect(
        [400, 404, 409].includes(parentReview.status()),
        "adult fixture does not silently approve outreach",
      ).toBe(true);
      if (parentReview.status() === 400) {
        const reviewBody = await readJson<{ error?: string }>(parentReview);
        expect(reviewBody.error).toMatch(/not required|parent review/i);
      }

      const invitedRead = await parent.page.request.get(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}`,
        { headers: { Accept: "application/json" } },
      );
      expect(
        invitedRead.status(),
        "after invite the parent may read the board they were invited to",
      ).toBe(200);
      expect(await invitedRead.text()).not.toMatch(
        /claimToken|clerkSubject|SELECT |INSERT /i,
      );

      const stillCoachDenied = await coach.page.request.get(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages`,
        { headers: { Accept: "application/json" } },
      );
      expect(stillCoachDenied.status(), "coach stays denied without an invite").toBe(404);

      async function nextStepId(target: Page, path: string): Promise<string> {
        await target.goto(path, { waitUntil: "domcontentloaded" });
        await expectNoLoadOrDenial(target, path);
        const card = target.locator("[data-next-step-id]").first();
        await expect(card, `${path} emphasizes a next step`).toBeVisible();
        return (await card.getAttribute("data-next-step-id")) ?? "";
      }

      const homeStep = await nextStepId(page, "/dashboard");
      const intelligenceStep = await nextStepId(page, "/dashboard/intelligence");
      const autopilotStep = await nextStepId(page, "/dashboard/autopilot");
      expect(homeStep).toBeTruthy();
      expect(intelligenceStep).toBe(homeStep);
      expect(autopilotStep).toBe(homeStep);

      const returnVisit = await signInWithAthleteRecord(browser, athleteEmail());
      try {
        const persisted = await returnVisit.page.request.get(
          `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(draftTwo.id)}`,
          { headers: { Accept: "application/json" } },
        );
        expect(persisted.status()).toBe(200);
        const persistedBody = await readJson<{ message?: MessageRecord }>(persisted);
        expect(persistedBody.message?.body).toContain("Concurrent edit");
        expect(persistedBody.message?.organizationName).toBe(secondSchool.organizationName);
      } finally {
        await returnVisit.context.close().catch(() => undefined);
      }
    } finally {
      await athlete.context.close().catch(() => undefined);
      await parent.context.close().catch(() => undefined);
      await coach.context.close().catch(() => undefined);
    }
  });

  test("below-threshold reviewed synthetic passport cannot publish", async ({
    browser,
  }) => {
    test.setTimeout(12 * 60_000);
    gateProductionCompletion(["clerk", "athlete", "parent", "coach"]);
    gateAuthenticatedAcceptance(["clerk", "athlete", "parent", "coach"]);

    const incomplete = await signInWithAthleteRecord(
      browser,
      parentEmail(),
    );
    // Coaches are withheld from Passport (`journey` ceiling). The authorized
    // reviewer for this incomplete athlete is therefore another synthetic
    // guardian — Preview Athlete Reed — not Preview Coach Hayes.
    const reviewer = await signInWithAthleteRecord(browser, athleteEmail());

    try {
      const page = incomplete.page;
      await selectFixtureAthleteIfNeeded(
        page,
        FIXTURE_IDENTITY.incompleteAthlete.displayName,
      );
      await page.goto("/dashboard/passport", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Incomplete Passport");

      const draftButton = page.getByRole("button", {
        name: /^(create draft|refresh draft)$/i,
      });
      await expect(draftButton).toBeVisible();
      await draftButton.click();
      await expect(
        page.getByText(/draft (creation|refresh) complete\./i),
      ).toBeVisible({ timeout: 60_000 });

      const proofButton = page.getByRole("button", { name: /build proof cards/i });
      await expect(proofButton).toBeVisible();
      await expect(proofButton).toBeEnabled({ timeout: 30_000 });
      await proofButton.click();
      await expect(
        page.getByText(/proof card generation complete\./i),
      ).toBeVisible({ timeout: 60_000 });

      const scoreButton = page.getByRole("button", {
        name: /update completeness score|recalculate score/i,
      });
      await expect(scoreButton).toBeVisible();
      await expect(scoreButton).toBeEnabled({ timeout: 30_000 });
      await scoreButton.click();
      await expect(
        page.getByText(/completeness update complete\./i),
      ).toBeVisible({ timeout: 30_000 });

      await page.goto("/dashboard/passport?tab=sharing", {
        waitUntil: "domcontentloaded",
      });
      const sharingPanel = page.locator("[data-passport-id]").first();
      await expect(sharingPanel).toBeVisible();
      const passportId = await sharingPanel.getAttribute("data-passport-id");
      expect(passportId, "incomplete passport id").toMatch(UUID);
      const currentScore = Number(
        (await sharingPanel.getAttribute("data-readiness-score")) ?? "NaN",
      );
      const publicationStatus = await sharingPanel.getAttribute("data-passport-status");
      expect(
        Number.isFinite(currentScore) && currentScore < 60,
        `separate incomplete fixture must stay below 60 (got ${currentScore}); do not lower Reed`,
      ).toBe(true);
      expect(publicationStatus).not.toBe("published");

      const nextCopy = (await page.content()).toLowerCase();
      expect(nextCopy).toMatch(/completeness|threshold|60|not yet eligible|next:/);

      const invitePath = await createSupportInvite(page, "guardian");
      await acceptSupportInvite(reviewer.page, invitePath);
      await reviewer.page.goto("/dashboard/passport?tab=sharing", {
        waitUntil: "domcontentloaded",
      });
      await selectFixtureAthleteIfNeeded(
        reviewer.page,
        FIXTURE_IDENTITY.incompleteAthlete.displayName,
      );
      await reviewer.page.goto("/dashboard/passport?tab=sharing", {
        waitUntil: "domcontentloaded",
      });
      await expectNoLoadOrDenial(reviewer.page, "Incomplete Passport reviewer");
      const reviewerApprove = reviewer.page.getByRole("button", {
        name: PARENT_APPROVE_NAME,
      });
      await expect(reviewerApprove, "incomplete fixture still requires review").toBeVisible();
      await expect(reviewerApprove).toBeEnabled();
      await reviewerApprove.click();
      await expect(reviewer.page.getByText(/approval complete/i)).toBeVisible({
        timeout: 30_000,
      });

      await page.goto("/dashboard/passport?tab=sharing", {
        waitUntil: "domcontentloaded",
      });
      const afterReview = page.locator("[data-passport-id]").first();
      await expect(afterReview).toHaveAttribute("data-review-status", "approved");
      await expect(afterReview).not.toHaveAttribute("data-passport-status", "published");
      await expect(afterReview).toHaveAttribute("data-publication-eligible", "false");
      await expect(page.getByRole("button", { name: /publish passport/i })).toBeDisabled();
      const expectedUpdatedAt = await afterReview.getAttribute("data-passport-updated-at");
      expect(expectedUpdatedAt, "post-review expectedUpdatedAt").toBeTruthy();

      const denied = await page.request.post("/api/passport/publish", {
        data: { passportId, expectedUpdatedAt },
        headers: jsonHeaders(),
      });
      expect(denied.status(), "below-threshold publish is 422").toBe(422);
      const deniedBody = await readJson<{
        error?: string;
        code?: string;
        eligibility?: { nextAction?: { href?: string; label?: string } };
      }>(denied);
      expect(deniedBody.code).toBe("below_threshold");
      expect(deniedBody.error).toMatch(/completeness|threshold|60/i);
      expect(deniedBody.eligibility?.nextAction?.href).toBeTruthy();

      const prematureShare = await page.request.post("/api/passport/share-link", {
        data: { passportId, audience: "coach", expiresInDays: 7 },
        headers: jsonHeaders(),
      });
      expect(prematureShare.status(), "below-threshold passport cannot mint a share").not.toBe(
        200,
      );

      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(page.locator("[data-passport-id]").first()).not.toHaveAttribute(
        "data-passport-status",
        "published",
      );
    } finally {
      await incomplete.context.close().catch(() => undefined);
      await reviewer.context.close().catch(() => undefined);
    }
  });
});
