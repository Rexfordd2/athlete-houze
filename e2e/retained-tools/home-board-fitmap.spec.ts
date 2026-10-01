/**
 * Scenario 1 — an athlete signs in, acts on the one emphasized next step,
 * saves a board, works it in the FitMap, and comes back to the same board.
 *
 * This is the path the cleanup exists to make legible, so it is asserted end
 * to end against a preview deployment and its own database, with a synthetic
 * Clerk identity. Nothing here is real recruiting evidence.
 */
import { expect, test, type Page } from "@playwright/test";
import {
  athleteEmail,
  expectNoLoadOrDenial,
  gateAuthenticatedAcceptance,
  offeredToolNames,
  signInWithAthleteRecord,
} from "../helpers/authenticated-acceptance";
import { assertFitMapIntroLayout } from "../helpers/fitmap-intro-layout";
import {
  buildRecruitingBoardPayload,
  RECRUITING_INTAKE_DEFAULTS,
} from "../../src/lib/recruiting-board/intake-wizard";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type ResearchSave = { listKind?: string; institutionPublicKey?: string };

async function shortlistKeys(page: Page): Promise<Set<string>> {
  const response = await page.request.get("/api/college-universe/research-saves", {
    headers: { Accept: "application/json" },
  });
  expect(response.status(), "research-saves GET").toBe(200);
  const body = (await response.json()) as { saves?: ResearchSave[] };
  return new Set(
    (body.saves ?? [])
      .filter((row) => row.listKind === "shortlist" && row.institutionPublicKey)
      .map((row) => row.institutionPublicKey as string),
  );
}

/**
 * Pick a verified-active program that the saved shortlist does not already
 * contain, then add that row. `.first()` on "Add to shortlist" is unsafe:
 * saved schools render that label until hydration finishes.
 */
async function addUnsavedVerifiedProgram(page: Page): Promise<string> {
  const alreadySaved = await shortlistKeys(page);
  const directory = page.locator('[data-college-directory="ready"]');

  for (let pageIndex = 0; pageIndex < 8; pageIndex += 1) {
    await expect(directory, "college directory finished loading").toBeVisible({
      timeout: 60_000,
    });
    const keys = await page
      .locator(
        '[data-football-status="verified_active"][data-institution-public-key]',
      )
      .evaluateAll((rows) =>
        rows
          .map((row) => row.getAttribute("data-institution-public-key"))
          .filter((key): key is string => Boolean(key)),
      );
    const publicKey = keys.find((key) => !alreadySaved.has(key));
    if (publicKey) {
      const row = page.locator(
        `[data-institution-public-key="${publicKey.replace(/"/g, "")}"]`,
      );
      const add = row.getByRole("button", { name: "Add to shortlist", exact: true });
      await expect(add, `add ${publicKey} rather than a hydrated save`).toBeVisible();
      await add.click();
      await expect(
        page.getByText(/added to your football shortlist/i).first(),
      ).toBeVisible({ timeout: 30_000 });

      const after = await shortlistKeys(page);
      expect(
        after.has(publicKey),
        "POST persistence must include the program that was clicked",
      ).toBe(true);
      return publicKey;
    }

    const next = page.getByRole("button", { name: "Next", exact: true });
    await expect(next, "another directory page may hold an unsaved program").toBeEnabled();
    const pageLabel = page.getByText(/^Page \d+ of \d+$/);
    const before = (await pageLabel.textContent()) ?? "";
    await next.click();
    await expect(pageLabel).not.toHaveText(before, { timeout: 60_000 });
  }

  throw new Error(
    "No verified-active program was displayed outside the existing shortlist.",
  );
}

test.describe("athlete Home to Board to FitMap and back", () => {
  test("the emphasized next step is one card with a control, and the board survives the round trip", async ({
    browser,
  }) => {
    gateAuthenticatedAcceptance(["clerk", "athlete"]);

    const { context, page } = await signInWithAthleteRecord(
      browser,
      athleteEmail(),
    );

    try {
      // --- Home: exactly one emphasized step, and it can be acted on --------
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Home");

      const emphasized = page.locator("[data-next-step-id]");
      await expect(
        emphasized,
        "Home emphasizes exactly one next step",
      ).toHaveCount(1);

      const homeStepId = await emphasized.getAttribute("data-next-step-id");
      expect(homeStepId, "next step carries a stable id").toBeTruthy();

      // The old Autopilot block showed a title with nothing to click. Every
      // emphasized step now carries a direct destination.
      const cta = emphasized.getByRole("link").first();
      await expect(cta).toBeVisible();
      const ctaHref = await cta.getAttribute("href");
      expect(ctaHref, "next step CTA destination").toBeTruthy();

      // Following it must not land on the denial page.
      await cta.click();
      await page.waitForLoadState("domcontentloaded");
      expect(page.url(), "next step destination").not.toMatch(/access-denied/);

      // The Best 25 document chrome intentionally omits the tool sidebar, so
      // assert the rail from a full dashboard surface after the CTA lands.
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(page, "Home after next-step CTA");

      // --- Every offered tool is one this athlete may actually open ---------
      const offered = await offeredToolNames(page);
      expect(offered.length, "tool rail offers destinations").toBeGreaterThan(1);
      for (const name of offered) {
        const link = page
          .locator("[data-athlete-tool-sidebar='true']")
          .getByRole("link", { name, exact: true })
          .or(
            page
              .getByRole("navigation", { name: "Athlete tools" })
              .getByRole("link", { name, exact: true }),
          )
          .first();
        await expect(link, `tool rail offers ${name}`).toBeVisible();
        const href = await link.getAttribute("href");
        if (!href) continue;
        const response = await page.request.get(href);
        expect(response.status(), `${name} -> ${href}`).toBeLessThan(400);
      }

      // --- A saved board, built or resumed through the real path ------------
      let sessionId: string | null = null;
      const resume = await page.request.get("/api/recruiting-board/resume", {
        headers: { Accept: "application/json" },
      });
      if (resume.status() === 200) {
        const body = (await resume.json()) as { sessionId?: unknown };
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
        const built = (await build.json()) as {
          sessionId?: unknown;
          authenticatedOwner?: unknown;
          claimToken?: unknown;
        };
        // A signed-in build is owned outright: no claim token is minted.
        expect(built.authenticatedOwner).toBe(true);
        expect(built.claimToken).toBeUndefined();
        expect(String(built.sessionId)).toMatch(UUID);
        sessionId = String(built.sessionId);
      }

      const board = `/dashboard/recruiting-board/board?session=${encodeURIComponent(sessionId)}`;
      await page.goto(board, { waitUntil: "domcontentloaded" });
      expect(page.url(), "board keeps its session selector").toContain(sessionId);
      await expectNoLoadOrDenial(page, "Best 25 document");

      // --- Add a program to the football shortlist, then compare it --------
      await page.goto(
        `/dashboard/recruiting-fitmap/colleges?session=${encodeURIComponent(sessionId)}&footballStatus=verified_active`,
        { waitUntil: "domcontentloaded" },
      );
      await expectNoLoadOrDenial(page, "FitMap colleges");
      await assertFitMapIntroLayout(page, "FitMap colleges default viewport");
      await addUnsavedVerifiedProgram(page);

      await page.goto(
        `/dashboard/recruiting-fitmap/shortlist?session=${encodeURIComponent(sessionId)}`,
        { waitUntil: "domcontentloaded" },
      );
      await expect(
        page.getByRole("heading", { name: "Football shortlist" }),
      ).toBeVisible();
      await expect(
        page.getByRole("alert").filter({ hasText: /could not be loaded/i }),
        "shortlist load failures must surface as recoverable errors, not empty lists",
      ).toHaveCount(0);
      await expect(
        page.getByText(/nothing saved here yet/i),
        "the football shortlist lists the program just saved",
      ).toHaveCount(0);

      const compareLink = page.getByRole("link", { name: /compare programs/i });
      await expect(compareLink).toBeVisible();
      await compareLink.click();
      await page.waitForURL(/recruiting-fitmap\/compare/, { timeout: 60_000 });
      await expectNoLoadOrDenial(page, "FitMap compare");
      await expect(
        page.getByRole("heading", { name: "Choose programs", exact: true }),
      ).toBeVisible();
      expect(
        page.url(),
        "compare inherits the board session, so returning is the same board",
      ).toContain(sessionId);

      // --- Back to the same board, not a new one ---------------------------
      await page.goto(board, { waitUntil: "domcontentloaded" });
      expect(page.url()).toContain(sessionId);

      const owned = await page.request.get(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}`,
        { headers: { Accept: "application/json" } },
      );
      expect(owned.status(), "the same board still reads as owned").toBe(200);
    } finally {
      await context.close().catch(() => undefined);
    }
  });
});
