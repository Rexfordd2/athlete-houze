/**
 * Zero-draft UX retest against preserved Batch 003 pilot boards + Pass 1 drafts.
 * Does not rebuild boards. Does not print full private IDs.
 */
import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";
import { and, desc, eq, sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { createFreshAuthenticatedContextForExistingUser } from "./helpers/fresh-authenticated-context";
import { emailForClerkSubject } from "./helpers/resolve-owned-verify-identity";
import {
  loadAllThreeUserAPasses,
  snapshotsEqual,
  type UserAIntegritySnapshot,
} from "./helpers/user-a-integrity";
import { ZERO_DRAFT_HEADLINE } from "../src/lib/recruiting-board/zero-draft-empty-state";
import { loadPreviewEnv } from "../src/lib/deployment/load-preview-env";
import { __resetDbClientForTests, getDb } from "../src/db/client";
import {
  recruitingBoardDrafts,
  recruitingBoardSessions,
  recruitingBoardTargets,
} from "../src/db/schema/recruiting-board";
import { anonymousAthleteClaims } from "../src/db/schema/ownership";
import { users } from "../src/db/schema/core";

const PREVIEW_BASE =
  process.env.PLAYWRIGHT_BASE_URL?.trim() ||
  "https://athlete-houze-football-beta-preview.athlete-houze.workers.dev";

type PilotBoard = {
  id: "d2" | "naia" | "cccaa";
  sessionId: string;
  jobPrefix: string;
  orderHash: string;
  /** Synthetic clerk_test email — never logged. */
  email: string;
};

const NOTE_MARKERS: Record<PilotBoard["id"], RegExp> = {
  d2: /Looking for Division II programs that value route running/i,
  naia: /Looking for an NAIA opportunity with strong player development/i,
  cccaa: /Looking for a California community-college pathway/i,
};

async function resolvePilotBoards(): Promise<PilotBoard[]> {
  loadPreviewEnv({ override: true });
  process.env.CLOUDFLARE_WORKERS = "1";
  __resetDbClientForTests();
  const db = getDb();
  const rows = await db
    .select({
      id: recruitingBoardSessions.id,
      job: recruitingBoardSessions.externalJobId,
      intake: recruitingBoardSessions.intakeSnapshotJson,
    })
    .from(recruitingBoardSessions)
    .where(eq(recruitingBoardSessions.status, "completed"))
    .orderBy(desc(recruitingBoardSessions.updatedAt))
    .limit(40);

  const found: Partial<Record<PilotBoard["id"], PilotBoard>> = {};
  for (const row of rows) {
    const intake = (row.intake ?? {}) as Record<string, unknown>;
    const notes = String(intake.notes || "");
    for (const id of Object.keys(NOTE_MARKERS) as PilotBoard["id"][]) {
      if (found[id]) continue;
      if (!NOTE_MARKERS[id].test(notes)) continue;
      if (String(intake.currentLevel) !== "high_school") continue;
      const desired = Array.isArray(intake.desiredLevels)
        ? intake.desiredLevels.map(String)
        : [];
      const expected =
        id === "d2" ? "college_d2" : id === "naia" ? "naia" : "cccaa";
      if (desired.length !== 1 || desired[0] !== expected) continue;

      const [claim] = await db
        .select({ userId: anonymousAthleteClaims.userId })
        .from(anonymousAthleteClaims)
        .where(eq(anonymousAthleteClaims.recruitingSessionId, row.id))
        .limit(1);
      if (!claim?.userId) continue;
      const [user] = await db
        .select({ clerkSubject: users.clerkSubject })
        .from(users)
        .where(eq(users.id, claim.userId))
        .limit(1);
      if (!user?.clerkSubject) continue;
      // Preview Workers store placeholder emails; sign-in needs the real Clerk address.
      const email = await emailForClerkSubject(user.clerkSubject);
      if (!email || !email.includes("+clerk_test")) continue;

      const targetRows = await db
        .select({
          rank: recruitingBoardTargets.rank,
          org: recruitingBoardTargets.organizationName,
          level: recruitingBoardTargets.level,
        })
        .from(recruitingBoardTargets)
        .where(
          and(
            eq(recruitingBoardTargets.sessionId, row.id),
            eq(recruitingBoardTargets.boardType, "best_25"),
          ),
        )
        .orderBy(recruitingBoardTargets.rank);
      const orderHash = createHash("sha256")
        .update(
          targetRows
            .map(
              (t) =>
                `${t.rank}:${String(t.org || "").toLowerCase()}:${t.level}`,
            )
            .join("|"),
        )
        .digest("hex")
        .slice(0, 16);

      found[id] = {
        id,
        sessionId: String(row.id),
        jobPrefix: String(row.job || "").slice(0, 8),
        orderHash,
        email,
      };
    }
  }

  const boards = (["d2", "naia", "cccaa"] as const)
    .map((id) => found[id])
    .filter((b): b is PilotBoard => Boolean(b));
  if (boards.length !== 3) {
    throw new Error(`Expected 3 pilot boards, found ${boards.length}`);
  }
  return boards;
}

test.describe.configure({ mode: "serial" });

let passesBefore: Awaited<ReturnType<typeof loadAllThreeUserAPasses>>;
let pilots: PilotBoard[] = [];

test.beforeAll(async () => {
  passesBefore = await loadAllThreeUserAPasses();
  expect(passesBefore.pass1).not.toBeNull();
  pilots = await resolvePilotBoards();
});

async function openZeroDraftCenter(
  page: import("@playwright/test").Page,
  draftsUrl: string,
) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const draftsRes = await page.goto(draftsUrl, {
        waitUntil: "domcontentloaded",
        timeout: 90_000,
      });
      expect(draftsRes?.status()).toBeLessThan(500);
      await expect(page.getByRole("heading", { name: "Recruiting Message Studio" })).toBeVisible({
        timeout: 60_000,
      });
      await expect(page.getByText(ZERO_DRAFT_HEADLINE)).toBeVisible({
        timeout: 60_000,
      });
      return;
    } catch (error) {
      lastError = error;
      await page.waitForTimeout(2_500);
    }
  }
  throw lastError;
}

for (const id of ["d2", "naia", "cccaa"] as const) {
  test(`zero-draft UX ${id}`, async ({ browser }) => {
    test.setTimeout(8 * 60_000);
    const board = pilots.find((p) => p.id === id)!;
    const draftsUrl = `${PREVIEW_BASE}/dashboard/recruiting-board/drafts?session=${encodeURIComponent(board.sessionId)}`;
    const planUrl = `${PREVIEW_BASE}/dashboard/recruiting-board/plan?session=${encodeURIComponent(board.sessionId)}`;
    const boardUrl = `${PREVIEW_BASE}/dashboard/recruiting-board/board?session=${encodeURIComponent(board.sessionId)}`;

    const { context, page } = await createFreshAuthenticatedContextForExistingUser(
      browser,
      board.email,
    );

    await openZeroDraftCenter(page, draftsUrl);
    await expect(page.getByText(/Completed successfully/i)).toBeVisible();
    await expect(page.getByText(/did not invent/i)).toBeVisible();
    await expect(page.getByText(/No recruiting message was sent/i)).toBeVisible();
    await expect(page.getByText(/Personalize each draft/i)).toHaveCount(0);
    await expect(page.locator('[data-empty-state="zero-drafts"]')).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Return to your recruiting board" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "View your weekly plan" }),
    ).toBeVisible();

    await page.goto(planUrl, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await expect(page.getByRole("heading", { name: "Weekly Plan" })).toBeVisible({
      timeout: 60_000,
    });
    const planText = await page.locator("main").innerText();
    expect(planText).not.toMatch(/Make 3 message drafts/i);
    expect(planText).not.toMatch(/Send your first messages/i);
    expect(planText).not.toMatch(/Copy a message draft from Draft Center/i);
    expect(planText).not.toMatch(/guaranteed|auto-send|we sent/i);

    await page.goto(boardUrl, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await expect(
      page.getByRole("heading", { name: "What You Should Do Next" }),
    ).toBeVisible({ timeout: 60_000 });

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: "What You Should Do Next" }),
    ).toBeVisible({ timeout: 60_000 });
    await openZeroDraftCenter(page, draftsUrl);

    const page2 = await context.newPage();
    await setupClerkTestingToken({ page: page2 });
    await openZeroDraftCenter(page2, draftsUrl);
    await page2.close();

    await context.close();

    const { context: fresh, page: freshPage } =
      await createFreshAuthenticatedContextForExistingUser(browser, board.email);
    await openZeroDraftCenter(freshPage, draftsUrl);
    await freshPage.goto(planUrl, { waitUntil: "domcontentloaded" });
    const freshPlan = await freshPage.locator("main").innerText();
    expect(freshPlan).not.toMatch(/Make 3 message drafts/i);

    if (id === "d2") {
      await freshPage.goto("/dashboard/auth-check");
      await freshPage.getByRole("button", { name: "Sign out" }).click();
      await expect(freshPage).toHaveURL(/\/football\/?$/, { timeout: 60_000 });
      expect(
        (await freshPage.request.get(`${PREVIEW_BASE}/api/auth/check`)).status(),
      ).toBe(401);
      await freshPage.goto(draftsUrl);
      await expect(freshPage).toHaveURL(/\/sign-in/, { timeout: 60_000 });
      await freshPage.goto(planUrl);
      await expect(freshPage).toHaveURL(/\/sign-in/, { timeout: 60_000 });
      await freshPage.goto(boardUrl);
      await expect(freshPage).toHaveURL(/\/sign-in/, { timeout: 60_000 });
    }

    await fresh.close();

    loadPreviewEnv({ override: true });
    process.env.CLOUDFLARE_WORKERS = "1";
    __resetDbClientForTests();
    const db = getDb();
    const [session] = await db
      .select({ job: recruitingBoardSessions.externalJobId })
      .from(recruitingBoardSessions)
      .where(eq(recruitingBoardSessions.id, board.sessionId))
      .limit(1);
    expect(String(session?.job || "").slice(0, 8)).toBe(board.jobPrefix);
    const [drafts] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(recruitingBoardDrafts)
      .where(eq(recruitingBoardDrafts.sessionId, board.sessionId));
    expect(Number(drafts?.n ?? 0)).toBe(0);
  });
}

test("positive-draft Pass 1 regression", async ({ browser }) => {
  test.setTimeout(8 * 60_000);
  const pass1 = passesBefore.pass1 as UserAIntegritySnapshot;
  expect(pass1.draftCount).toBeGreaterThanOrEqual(1);

  loadPreviewEnv({ override: true });
  process.env.CLOUDFLARE_WORKERS = "1";
  __resetDbClientForTests();
  const db = getDb();
  const [user] = await db
    .select({ clerkSubject: users.clerkSubject })
    .from(users)
    .where(eq(users.id, pass1.userId))
    .limit(1);
  expect(user?.clerkSubject).toBeTruthy();
  const email = await emailForClerkSubject(user!.clerkSubject!);
  expect(email).toBeTruthy();

  const draftsUrl = `${PREVIEW_BASE}/dashboard/recruiting-board/drafts?session=${encodeURIComponent(pass1.sessionId)}`;
  const { context, page } = await createFreshAuthenticatedContextForExistingUser(
    browser,
    email!,
  );
  await page.goto(draftsUrl, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await expect(page.getByRole("heading", { name: "Recruiting Message Studio" })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByText(ZERO_DRAFT_HEADLINE)).toHaveCount(0);
  await expect(page.getByText(/Write one school message/i)).toBeVisible();
  await expect(page.locator('[data-empty-state="zero-drafts"]')).toHaveCount(0);

  const after = await loadAllThreeUserAPasses();
  expect(
    snapshotsEqual(pass1, after.pass1 as UserAIntegritySnapshot),
  ).toBe(true);
  await context.close();
});

test("pass integrity unchanged", async () => {
  const after = await loadAllThreeUserAPasses();
  expect(
    snapshotsEqual(
      passesBefore.pass1 as UserAIntegritySnapshot,
      after.pass1 as UserAIntegritySnapshot,
    ),
  ).toBe(true);
  expect(
    snapshotsEqual(
      passesBefore.pass2 as UserAIntegritySnapshot,
      after.pass2 as UserAIntegritySnapshot,
    ),
  ).toBe(true);
  expect(
    snapshotsEqual(
      passesBefore.pass3 as UserAIntegritySnapshot,
      after.pass3 as UserAIntegritySnapshot,
    ),
  ).toBe(true);
});
