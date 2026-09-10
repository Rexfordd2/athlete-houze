/**
 * Prompt 2 — authenticated production completion against athletehouze.com.
 *
 * Gated by AH_PRODUCTION_COMPLETION=required plus the Clerk ticket identities.
 * Never targets beta.athletehouze.com or the preview Worker.
 */
import { expect, test, type APIResponse, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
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
  selectFixtureAthleteIfNeeded,
  signInWithAthleteRecord,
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

async function approveThenPublishPassport(
  page: Page,
  parentPage: Page,
): Promise<{ passportId: string; published: boolean }> {
  await page.goto("/dashboard/passport?tab=sharing", {
    waitUntil: "domcontentloaded",
  });
  await expect(
    page.getByRole("button", { name: /^approve$/i }),
    "athlete cannot self-approve",
  ).toHaveCount(0);

  const invitePath = await createSupportInvite(page, "guardian");
  await acceptSupportInvite(parentPage, invitePath);
  await parentPage.goto("/dashboard", { waitUntil: "domcontentloaded" });
  const parentSelector = parentPage.locator("#active-athlete-select");
  if (await parentSelector.isVisible().catch(() => false)) {
    await selectFixtureAthleteIfNeeded(
      parentPage,
      FIXTURE_IDENTITY.athlete.displayName,
    );
  }
  await expect(parentPage.locator("[data-active-athlete]").first()).toHaveAttribute(
    "data-active-athlete",
    FIXTURE_IDENTITY.athlete.displayName,
    { timeout: 20_000 },
  );
  await parentPage.goto("/dashboard/passport?tab=sharing", {
    waitUntil: "domcontentloaded",
  });
  await expectNoLoadOrDenial(parentPage, "parent passport sharing");
  const parentApprove = parentPage.getByRole("button", { name: /^approve$/i });
  await expect(parentApprove, "invited parent can approve").toBeVisible({
    timeout: 30_000,
  });
  await parentApprove.click();
  await expect(
    parentPage.getByText(/approval complete|approve passport failed/i),
  ).toBeVisible({ timeout: 30_000 });
  const parentAlert = (
    (await parentPage.getByRole("alert").first().textContent().catch(() => null)) ??
    ""
  ).trim();
  expect(parentAlert, `parent approve must succeed, got: ${parentAlert}`).toBe("");
  await expect(parentPage.getByText(/approval complete/i)).toBeVisible();
  await parentPage.reload({ waitUntil: "domcontentloaded" });
  await expectNoLoadOrDenial(parentPage, "parent passport after approval");
  await expect(parentPage.getByText(/^Reviewed$/i).first()).toBeVisible();
  await expect(
    parentPage.getByRole("button", { name: /^(create draft|refresh draft)$/i }),
  ).toHaveCount(0);

  await page.goto("/dashboard/passport?tab=sharing", {
    waitUntil: "domcontentloaded",
  });
  const alreadyPublished = page.getByRole("button", { name: /^published$/i });
  if (await alreadyPublished.isVisible().catch(() => false)) {
    const existing = await page
      .locator("[data-passport-id]")
      .first()
      .getAttribute("data-passport-id");
    expect(existing, "published passport id").toMatch(UUID);
    return { passportId: existing!, published: true };
  }
  await expect(page.getByText(/needs reviewer approval/i)).toHaveCount(0);
  const publish = page.getByRole("button", { name: /publish passport/i });
  await expect(publish).toBeVisible();
  await publish.click();
  const publishNotice = page.getByText(/publish complete/i);
  const publishFailed = page.getByRole("alert");
  await expect(publishNotice.or(publishFailed)).toBeVisible({ timeout: 30_000 });
  if (await publishFailed.isVisible().catch(() => false)) {
    const proof = await page.request.post("/api/passport/proof-cards", {
      data: {},
      headers: jsonHeaders(),
    });
    expect([200, 201].includes(proof.status()), "proof cards retry").toBe(true);
    await page.goto("/dashboard/passport?tab=sharing", {
      waitUntil: "domcontentloaded",
    });
    await page.getByRole("button", { name: /publish passport/i }).click();
    await expect(page.getByText(/publish complete|publish passport failed/i)).toBeVisible({
      timeout: 30_000,
    });
  } else {
    await expect(publishNotice).toBeVisible();
  }
  const passportId = await page
    .locator("[data-passport-id]")
    .first()
    .getAttribute("data-passport-id");
  expect(passportId, "passport id").toMatch(UUID);
  const published = await page
    .getByText(/publish complete/i)
    .isVisible()
    .catch(() => false);
  if (!published) {
    const alertText = (
      (await page.getByRole("alert").first().textContent().catch(() => null)) ?? ""
    ).trim();
    writeFileSync(
      "/opt/cursor/artifacts/passport_publish_block.json",
      `${JSON.stringify({ ok: false, alert: alertText }, null, 2)}\n`,
    );
    await page.screenshot({
      path: "/opt/cursor/artifacts/passport_publish_blocked.png",
      fullPage: true,
    });
  }
  return { passportId: passportId!, published };
}

async function capturePassportReadiness(page: Page, label: string) {
  await page.goto("/dashboard/passport", { waitUntil: "domcontentloaded" });
  const scoreText = (
    (await page
      .getByText("Readiness Score", { exact: true })
      .locator("xpath=following-sibling::p[1]")
      .textContent()
      .catch(() => null)) ?? ""
  ).trim();
  const breakdown: Record<string, string> = {};
  for (const name of [
    "Profile",
    "Performance",
    "Content",
    "Recruiting",
    "Sponsor",
    "Review",
  ]) {
    const value = (
      (await page
        .getByText(name, { exact: true })
        .locator("xpath=following-sibling::p[1]")
        .textContent()
        .catch(() => null)) ?? ""
    ).trim();
    if (value) breakdown[name.toLowerCase()] = value;
  }
  const proofEmpty = await page
    .getByText(/no proof cards yet/i)
    .isVisible()
    .catch(() => false);
  const missing = (
    await page
      .locator("text=Missing Data")
      .locator("xpath=following-sibling::ul[1]//li")
      .allTextContents()
      .catch(() => [])
  ).map((item) => item.trim());
  const payload = {
    label,
    readinessScoreText: scoreText,
    breakdown,
    proofEmpty,
    missingItems: missing,
  };
  writeFileSync(
    `/opt/cursor/artifacts/passport_readiness_${label}.json`,
    `${JSON.stringify(payload, null, 2)}\n`,
  );
  await page.screenshot({
    path: `/opt/cursor/artifacts/passport_readiness_${label}.png`,
    fullPage: true,
  });
  return payload;
}

async function shareAndRevokeIfPublished(
  page: Page,
  coachPage: Page,
  passport: { passportId: string; published: boolean },
): Promise<boolean> {
  await coachPage.goto("/dashboard/passport", { waitUntil: "domcontentloaded" });
  await expectNoLoadOrDenial(coachPage, "coach own passport");
  await expect(
    coachPage.getByRole("heading", { name: FIXTURE_IDENTITY.coach.displayName }),
  ).toBeVisible();
  await expect(
    coachPage.getByRole("heading", { name: FIXTURE_IDENTITY.athlete.displayName }),
  ).toHaveCount(0);

  const foreignPublish = await coachPage.request.post("/api/passport/publish", {
    data: { passportId: passport.passportId },
    headers: jsonHeaders(),
  });
  expect(foreignPublish.status(), "coach cannot publish another athlete passport").toBe(
    404,
  );
  expect(await foreignPublish.text()).not.toMatch(
    /claimToken|clerkSubject|SELECT |INSERT |stack/i,
  );
  const foreignShare = await coachPage.request.post("/api/passport/share-link", {
    data: {
      passportId: passport.passportId,
      audience: "coach",
      expiresInDays: 7,
    },
    headers: jsonHeaders(),
  });
  expect(foreignShare.status(), "coach cannot mint another athlete share link").toBe(
    404,
  );

  if (!passport.published) {
    writeFileSync(
      "/opt/cursor/artifacts/passport_share_skipped.json",
      `${JSON.stringify(
        {
          ok: false,
          reason: "unpublished",
          passportId: passport.passportId,
          publishThreshold: 60,
          note: "Live readiness is captured in passport_readiness_*.json. Share links require status=published.",
        },
        null,
        2,
      )}\n`,
    );
    return false;
  }

  const shortExpiry = new Date(Date.now() + 4_000).toISOString();
  const shortShare = await page.request.post("/api/passport/share-link", {
    data: {
      passportId: passport.passportId,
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

  const publicShare = await page.request.get(shortShareBody.sharePath!, {
    headers: { Accept: "text/html" },
  });
  expect(publicShare.status(), "approved coach share is visible").toBe(200);
  const shareHtml = await publicShare.text();
  expect(shareHtml).toContain(FIXTURE_IDENTITY.athlete.displayName);
  expect(shareHtml.toLowerCase()).not.toContain("scholarship offer");

  await page.waitForTimeout(5_000);
  const expired = await page.request.get(shortShareBody.sharePath!, {
    headers: { Accept: "text/html" },
  });
  expect(expired.status(), "expired share is gone").toBe(404);

  const lastingShare = await page.request.post("/api/passport/share-link", {
    data: { passportId: passport.passportId, audience: "recruiter", expiresInDays: 7 },
    headers: jsonHeaders(),
  });
  expect(lastingShare.status()).toBe(200);
  await page.goto("/dashboard/passport?tab=sharing", {
    waitUntil: "domcontentloaded",
  });
  const revoke = page.getByRole("button", { name: /revoke link/i }).first();
  await expect(revoke).toBeVisible();
  const shareHref = await page
    .locator("[data-passport-share-link][data-passport-share-status='active'] a")
    .first()
    .getAttribute("href");
  expect(shareHref).toMatch(/\/passport\/share\//);
  await revoke.click();
  await expect(page.getByText(/link revoked/i).first()).toBeVisible();
  const revoked = await page.request.get(shareHref!, {
    headers: { Accept: "text/html" },
  });
  expect(revoked.status(), "revoked share is gone").toBe(404);
  return true;
}

async function readJson<T>(res: APIResponse): Promise<T> {
  return (await res.json()) as T;
}

async function waitForBoardQueue(page: Page, sessionId: string): Promise<QueueItem[]> {
  let queue: QueueItem[] = [];
  let lastHttp = 0;
  let lastSync = 0;
  let lastBuildStatus = "unknown";
  let lastStage = "unknown";
  let lastPublicError = "";
  await expect
    .poll(
      async () => {
        if (Date.now() - lastSync > 4_000) {
          lastSync = Date.now();
          const sync = await page.request.post(
            `/api/recruiting-board/${encodeURIComponent(sessionId)}/build-status`,
            { headers: { Accept: "application/json" } },
          );
          if (sync.status() === 200) {
            const built = await readJson<{
              status?: unknown;
              stage?: unknown;
              error?: unknown;
            }>(sync);
            lastBuildStatus =
              typeof built.status === "string" ? built.status : lastBuildStatus;
            lastStage = typeof built.stage === "string" ? built.stage : lastStage;
            lastPublicError =
              typeof built.error === "string" ? built.error : lastPublicError;
            const failure = (
              built as {
                failure?: { failureCode?: unknown; operatorReference?: unknown };
              }
            ).failure;
            if (lastBuildStatus === "failed") {
              throw new Error(
                [
                  "board build failed",
                  `stage=${lastStage}`,
                  `failureCode=${typeof failure?.failureCode === "string" ? failure.failureCode : "none"}`,
                  `operatorReference=${typeof failure?.operatorReference === "string" ? failure.operatorReference : "none"}`,
                  `publicError=${lastPublicError || "none"}`,
                ].join(" "),
              );
            }
            if (lastBuildStatus === "completed_empty") {
              throw new Error("board completed with no college targets");
            }
          }
        }
        const res = await page.request.get(
          `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages`,
          { headers: { Accept: "application/json" } },
        );
        lastHttp = res.status();
        if (res.status() !== 200) return 0;
        const body = await readJson<{ queue?: QueueItem[] }>(res);
        queue = body.queue ?? [];
        return queue.length;
      },
      { timeout: 180_000, intervals: [2_000, 3_000, 5_000] },
    )
    .toBeGreaterThan(0);
  expect(
    lastHttp,
    `messages HTTP for ${sessionId.slice(0, 8)} status=${lastBuildStatus} stage=${lastStage}`,
  ).toBe(200);
  return queue;
}

async function ensureOwnedBoard(page: Page): Promise<string> {
  const resume = await page.request.get("/api/recruiting-board/resume", {
    headers: { Accept: "application/json" },
  });
  let sessionId: string | null = null;
  if (resume.status() === 200) {
    const body = await readJson<{ sessionId?: unknown }>(resume);
    if (typeof body.sessionId === "string" && UUID.test(body.sessionId)) {
      const existing = await page.request.get(
        `/api/recruiting-board/${encodeURIComponent(body.sessionId)}/messages`,
        { headers: { Accept: "application/json" } },
      );
      if (existing.status() === 200) {
        const queued = await readJson<{ queue?: QueueItem[] }>(existing);
        if ((queued.queue ?? []).length > 0) {
          return body.sessionId;
        }
      }
    }
  }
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
    status?: unknown;
    stage?: unknown;
    error?: unknown;
    failure?: {
      failureCode?: unknown;
      operatorReference?: unknown;
    };
  }>(build);
  expect(built.authenticatedOwner).toBe(true);
  expect(built.claimToken).toBeUndefined();
  expect(String(built.sessionId)).toMatch(UUID);
  sessionId = String(built.sessionId);
  if (built.status === "failed" || built.failure) {
    throw new Error(
      [
        "board build returned failed session",
        `status=${String(built.status)}`,
        `stage=${String(built.stage)}`,
        `failureCode=${String(built.failure?.failureCode ?? "none")}`,
        `operatorReference=${String(built.failure?.operatorReference ?? "none")}`,
      ].join(" "),
    );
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

test.describe("production completion Prompt 2", () => {
  test("athlete shell, graph, intelligence, passport, next action, and mobile", async ({
    browser,
  }) => {
    test.setTimeout(8 * 60_000);
    gateProductionCompletion(["clerk", "athlete", "parent", "coach"]);
    gateAuthenticatedAcceptance(["clerk", "athlete", "parent", "coach"]);
    mkdirSync("/opt/cursor/artifacts", { recursive: true });

    const athlete = await signInWithAthleteRecord(browser, athleteEmail());
    const parent = await signInWithAthleteRecord(browser, parentEmail());
    const coach = await signInWithAthleteRecord(browser, coachEmail());

    try {
      const page = athlete.page;
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Home");

      const canary = await page.request.get("/api/auth/check", {
        headers: { Accept: "application/json" },
      });
      expect(canary.status(), "auth/check").toBe(200);
      const canaryBody = await readJson<{ authenticated?: unknown }>(canary);
      expect(canaryBody.authenticated).toBe(true);
      const gateway = await readAthleteGateway(page);
      expect(gateway.status, "athlete-context must not masquerade as signed-out").not.toBe(
        "SIGNED_OUT",
      );
      expect(gateway.httpStatus, "athlete-context").toBe(200);
      expect(gateway.status, "ready fixture athlete-context").toBe("READY");
      await expect(page.locator("[data-active-athlete]").first()).toHaveAttribute(
        "data-active-athlete",
        FIXTURE_IDENTITY.athlete.displayName,
      );
      await expect(page.locator("[data-next-step-id]").first()).toBeVisible();
      await page.screenshot({
        path: "/opt/cursor/artifacts/desktop_athlete_shell.png",
        fullPage: true,
      });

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

      await page.goto("/dashboard/athlete-graph?tab=profile", {
        waitUntil: "domcontentloaded",
      });
      await expectNoLoadOrDenial(page, "Athlete Graph profile");
      const fieldSelect = page.getByLabel(/^field$/i);
      await expect(fieldSelect).toBeVisible({ timeout: 20_000 });
      await fieldSelect.selectOption("height_in");
      await expect(fieldSelect).toHaveValue("height_in");
      const valueField = page.getByLabel("Value", { exact: true });
      await valueField.fill(FIXTURE_IDENTITY.athlete.heightIn);
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await expect(
        page.getByText(/is now on the Evidence tab as self-reported/i),
      ).toBeVisible();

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
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(
        page
          .locator("[data-graph-measurement]")
          .filter({ hasText: "Height" })
          .filter({ hasText: FIXTURE_IDENTITY.athlete.heightIn })
          .first(),
      ).toBeVisible();
      await page.screenshot({
        path: "/opt/cursor/artifacts/desktop_graph_evidence.png",
        fullPage: true,
      });

      await page.goto("/dashboard/intelligence", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Intelligence");
      await expect(page.getByText(/athlete intelligence/i).first()).toBeVisible();
      await page.screenshot({
        path: "/opt/cursor/artifacts/desktop_intelligence.png",
        fullPage: true,
      });

      await page.goto("/dashboard/passport", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Passport");
      const draftButton = page.getByRole("button", {
        name: /^(create draft|refresh draft)$/i,
      });
      await expect(draftButton).toBeVisible();
      await draftButton.click();
      await expect(
        page.getByText(/draft (creation|refresh) complete\./i).or(page.getByRole("alert")),
      ).toBeVisible({ timeout: 60_000 });
      const passportAlert = (
        (await page.getByRole("alert").first().textContent().catch(() => null)) ?? ""
      ).trim();
      expect(passportAlert, `passport draft must succeed, got: ${passportAlert}`).toBe("");
      const proofCards = await page.request.post("/api/passport/proof-cards", {
        data: {},
        headers: jsonHeaders(),
      });
      expect([200, 201].includes(proofCards.status()), "proof cards").toBe(true);
      await capturePassportReadiness(page, "shell_after_draft");

      const passport = await approveThenPublishPassport(page, parent.page);
      await capturePassportReadiness(page, "shell_after_approve");
      await shareAndRevokeIfPublished(page, coach.page, passport);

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

      await page.goto("/dashboard/autopilot", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Autopilot");
      const generatePlan = page.getByRole("button", {
        name: /generate my first plan|regenerate plan/i,
      });
      if (await generatePlan.isVisible().catch(() => false)) {
        await generatePlan.click();
        await expect(page.locator("[data-autopilot-action-id]").first()).toBeVisible({
          timeout: 90_000,
        });
      }
      const trainingCard = page
        .locator('[data-autopilot-action-key="training-primary"]')
        .first();
      if (await trainingCard.isVisible().catch(() => false)) {
        const completeTraining = trainingCard.getByRole("button", {
          name: /^(complete|submit for review)$/i,
        });
        if (await completeTraining.isEnabled().catch(() => false)) {
          await completeTraining.click();
          await expect(trainingCard).toHaveAttribute(
            "data-autopilot-action-status",
            /^(completed|submitted)$/,
            { timeout: 30_000 },
          );
        }
        const trainingCopy = (await trainingCard.innerText()).toLowerCase();
        expect(trainingCopy).not.toMatch(/workout logged|logged workout|measured workout recorded/);
      }
      const autopilotCopy = (await page.locator("body").innerText()).toLowerCase();
      expect(autopilotCopy).not.toContain("we will email the coach");
      expect(autopilotCopy).not.toMatch(/workout logged|logged workout/);

      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "mobile Home");
      await expect(page.locator("[data-active-athlete]").first()).toBeVisible();
      await expect(page.locator("[data-next-step-id]").first()).toBeVisible();
      await expect(page.getByRole("button", { name: /open tools menu/i })).toBeVisible();
      await page.screenshot({
        path: "/opt/cursor/artifacts/mobile_athlete_shell.png",
        fullPage: true,
      });
      await page.getByRole("button", { name: /open tools menu/i }).click();
      await expect(
        page.getByRole("dialog").getByRole("link", { name: "Message Studio", exact: true }),
      ).toBeVisible();
      await page.goto("/dashboard/athlete-graph", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "mobile Graph");
      await expect(page.getByRole("button", { name: /save identity/i })).toBeVisible();
      await page.goto("/dashboard/intelligence", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "mobile Intelligence");
      await page.goto("/dashboard/recruiting-board/drafts", {
        waitUntil: "domcontentloaded",
      });
      await expectNoLoadOrDenial(page, "mobile Studio");
      const mobileStudio = (await page.locator("body").innerText()).toLowerCase();
      expect(mobileStudio).not.toContain("we will email the coach for you");
      expect(mobileStudio).not.toContain("auto-send");
      await page.goto("/dashboard/passport", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "mobile Passport");
      await page.screenshot({
        path: "/opt/cursor/artifacts/mobile_passport.png",
        fullPage: true,
      });
      if (!passport.published) {
        throw new Error(
          "Passport publish did not complete after parent approval. See /opt/cursor/artifacts/passport_publish_block.json and passport_readiness_shell_after_approve.json.",
        );
      }
    } finally {
      await athlete.context.close().catch(() => undefined);
      await parent.context.close().catch(() => undefined);
      await coach.context.close().catch(() => undefined);
    }
  });

  test("Message Studio navigation, drafts, graph, passport, parent, and next actions", async ({
    browser,
  }) => {
    test.setTimeout(12 * 60_000);
    gateProductionCompletion(["clerk", "athlete", "parent", "coach"]);
    gateAuthenticatedAcceptance(["clerk", "athlete", "parent", "coach"]);
    mkdirSync("/opt/cursor/artifacts", { recursive: true });

    const athlete = await signInWithAthleteRecord(browser, athleteEmail());
    const parent = await signInWithAthleteRecord(browser, parentEmail());
    const coach = await signInWithAthleteRecord(browser, coachEmail());

    try {
      const page = athlete.page;
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Home");

      const canary = await page.request.get("/api/auth/check", {
        headers: { Accept: "application/json" },
      });
      expect(canary.status(), "auth/check").toBe(200);
      const canaryBody = await readJson<{ authenticated?: unknown }>(canary);
      expect(canaryBody.authenticated).toBe(true);
      const gateway = await readAthleteGateway(page);
      expect(gateway.status, "athlete-context must not masquerade as signed-out").not.toBe(
        "SIGNED_OUT",
      );
      expect(gateway.httpStatus, "athlete-context").toBe(200);
      expect(gateway.status, "ready fixture athlete-context").toBe("READY");
      await expect(page.locator("[data-active-athlete]").first()).toHaveAttribute(
        "data-active-athlete",
        /.+/,
      );
      await page.screenshot({
        path: "/opt/cursor/artifacts/desktop_athlete_shell.png",
        fullPage: true,
      });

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

      let sessionId: string | null = null;
      let boardEngineBlock: string | null = null;
      try {
        sessionId = await ensureOwnedBoard(page);
      } catch (error) {
        boardEngineBlock = error instanceof Error ? error.message : String(error);
        writeFileSync(
          "/opt/cursor/artifacts/board_engine_status.json",
          `${JSON.stringify(
            {
              ok: false,
              host: "athletehouze.com",
              message: boardEngineBlock,
            },
            null,
            2,
          )}\n`,
        );
      }
      if (sessionId) {
        writeFileSync(
          "/opt/cursor/artifacts/board_engine_status.json",
          `${JSON.stringify({ ok: true, host: "athletehouze.com" }, null, 2)}\n`,
        );
      }
      expect(sessionId, boardEngineBlock ?? "owned board missing").toBeTruthy();

      const parentDenied = await parent.page.request.get(
        `/api/recruiting-board/${encodeURIComponent(sessionId!)}`,
        { headers: { Accept: "application/json" } },
      );
      expect(
        [200, 404].includes(parentDenied.status()),
        "parent board read is existence-hiding or already invited",
      ).toBe(true);
      expect(await parentDenied.text()).not.toMatch(
        /claimToken|clerkSubject|authenticatedOwnerUserId|SELECT |INSERT |stack/i,
      );

      const coachDenied = await coach.page.request.get(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages`,
        { headers: { Accept: "application/json" } },
      );
      expect(coachDenied.status(), "uninvited coach cannot read studio messages").toBe(404);

      await page.goto(studioHref!, { waitUntil: "domcontentloaded" });
      await expect(
        page.getByRole("heading", { name: /Message Studio/i }).first(),
      ).toBeVisible();

      await page.goto("/dashboard/recruiting-board/drafts", {
        waitUntil: "domcontentloaded",
      });
      expect(page.url()).toMatch(/\/dashboard\/recruiting-board\/drafts/);
      await page.goto(
        `/dashboard/recruiting-board/drafts?session=${encodeURIComponent(sessionId!)}`,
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

      async function readFitBrief(messageId: string) {
        const res = await page.request.get(
          `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(messageId)}`,
          { headers: { Accept: "application/json" } },
        );
        expect(res.status(), "college fit brief").toBe(200);
        return readJson<{
          message?: { organizationName?: string };
          targetContext?: { schoolName?: string };
          fitBrief?: {
            whySchoolMayFit?: Array<{ explanation?: string }>;
            programEvidence?: Array<{ id?: string; value?: string }>;
          };
        }>(res);
      }
      const briefOne = await readFitBrief(draftOne.id);
      const briefTwo = await readFitBrief(draftTwo.id);
      expect(briefOne.targetContext?.schoolName).toBe(firstSchool.organizationName);
      expect(briefTwo.targetContext?.schoolName).toBe(secondSchool.organizationName);
      expect(briefOne.targetContext?.schoolName).not.toBe(briefTwo.targetContext?.schoolName);
      const schoolOneFacts = JSON.stringify(briefOne.fitBrief ?? {});
      const schoolTwoFacts = JSON.stringify(briefTwo.fitBrief ?? {});
      expect(schoolOneFacts).toContain(firstSchool.organizationName!);
      expect(schoolTwoFacts).toContain(secondSchool.organizationName!);
      expect(schoolOneFacts).not.toBe(schoolTwoFacts);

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
      if (await aiButton.isVisible().catch(() => false)) {
        await aiButton.click();
        await expect(
          page.getByText(/temporarily unavailable|continue editing/i).first(),
        ).toBeVisible();
      }
      const subjectField = page.getByLabel(/^subject$/i);
      await expect(subjectField).toBeVisible();
      await subjectField.fill(`Manual edit while AI is down — ${secondSchool.organizationName}`);
      await expect(page.getByText("Saved", { exact: true })).toBeVisible({ timeout: 30_000 });
      await page.unroute("**/messages/**/assist");

      await page.goto("/dashboard/athlete-graph?tab=profile", {
        waitUntil: "domcontentloaded",
      });
      await expectNoLoadOrDenial(page, "Athlete Graph profile");
      const fieldSelect = page.getByLabel(/^field$/i);
      await expect(fieldSelect).toBeVisible({ timeout: 20_000 });
      await fieldSelect.selectOption("height_in");
      await expect(fieldSelect).toHaveValue("height_in");
      const valueField = page.getByLabel("Value", { exact: true });
      await valueField.fill(FIXTURE_IDENTITY.athlete.heightIn);
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await expect(
        page.getByText(/is now on the Evidence tab as self-reported/i),
      ).toBeVisible();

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
      await draftButton.click();
      await expect(
        page.getByText(/draft (creation|refresh) complete\./i).or(page.getByRole("alert")),
      ).toBeVisible({ timeout: 60_000 });
      const passportAlert = (
        (await page.getByRole("alert").first().textContent().catch(() => null)) ?? ""
      ).trim();
      expect(passportAlert, `passport draft must succeed, got: ${passportAlert}`).toBe("");
      const proofCards = await page.request.post("/api/passport/proof-cards", {
        data: {},
        headers: jsonHeaders(),
      });
      expect([200, 201].includes(proofCards.status()), "proof cards").toBe(true);
      await capturePassportReadiness(page, "studio_after_draft");

      const passport = await approveThenPublishPassport(page, parent.page);
      await capturePassportReadiness(page, "studio_after_approve");
      await shareAndRevokeIfPublished(page, coach.page, passport);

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

      await page.goto("/dashboard/intelligence", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Intelligence");
      await expect(page.getByText(/athlete intelligence/i).first()).toBeVisible();

      await page.goto("/dashboard/autopilot", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Autopilot");
      const generatePlan = page.getByRole("button", {
        name: /generate my first plan|regenerate plan/i,
      });
      if (await generatePlan.isVisible().catch(() => false)) {
        await generatePlan.click();
        await expect(page.locator("[data-autopilot-action-id]").first()).toBeVisible({
          timeout: 90_000,
        });
      }
      const trainingCard = page
        .locator('[data-autopilot-action-key="training-primary"]')
        .first();
      if (await trainingCard.isVisible().catch(() => false)) {
        const completeTraining = trainingCard.getByRole("button", {
          name: /^(complete|submit for review)$/i,
        });
        if (await completeTraining.isEnabled().catch(() => false)) {
          await completeTraining.click();
          await expect(trainingCard).toHaveAttribute(
            "data-autopilot-action-status",
            /^(completed|submitted)$/,
            { timeout: 30_000 },
          );
        }
        const trainingCopy = (await trainingCard.innerText()).toLowerCase();
        expect(trainingCopy).not.toMatch(/workout logged|logged workout|measured workout recorded/);
      }
      const autopilotCopy = (await page.locator("body").innerText()).toLowerCase();
      expect(autopilotCopy).not.toContain("we will email the coach");
      expect(autopilotCopy).not.toMatch(/workout logged|logged workout/);

      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "mobile Home");
      await expect(page.locator("[data-active-athlete]").first()).toBeVisible();
      await expect(page.locator("[data-next-step-id]").first()).toBeVisible();
      await expect(page.getByRole("button", { name: /open tools menu/i })).toBeVisible();
      await page.screenshot({
        path: "/opt/cursor/artifacts/mobile_athlete_shell.png",
        fullPage: true,
      });
      await page.getByRole("button", { name: /open tools menu/i }).click();
      await expect(
        page.getByRole("dialog").getByRole("link", { name: "Message Studio", exact: true }),
      ).toBeVisible();
      await page.goto("/dashboard/athlete-graph", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "mobile Graph");
      await expect(page.getByRole("button", { name: /save identity/i })).toBeVisible();
      await page.goto("/dashboard/intelligence", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "mobile Intelligence");
      await page.goto(
        `/dashboard/recruiting-board/drafts?session=${encodeURIComponent(sessionId)}`,
        { waitUntil: "domcontentloaded" },
      );
      await expectNoLoadOrDenial(page, "mobile Studio");
      const mobileStudio = (await page.locator("body").innerText()).toLowerCase();
      expect(mobileStudio).not.toContain("we will email the coach for you");
      expect(mobileStudio).not.toContain("auto-send");
      await page.goto("/dashboard/passport", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "mobile Passport");
      await page.screenshot({
        path: "/opt/cursor/artifacts/mobile_passport.png",
        fullPage: true,
      });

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
      if (!passport.published) {
        throw new Error(
          "Passport publish did not complete after parent approval. See /opt/cursor/artifacts/passport_publish_block.json and passport_readiness_studio_after_approve.json.",
        );
      }
    } finally {
      await athlete.context.close().catch(() => undefined);
      await parent.context.close().catch(() => undefined);
      await coach.context.close().catch(() => undefined);
    }
  });
});
