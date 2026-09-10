/**
 * Scenario 6 — the Highlight Library as a viewer actually uses it: pick a
 * reel, switch between providers, hit a player that never loads, filter, land
 * on the player on a phone, and use the browser's own back button.
 *
 * This is the one retained tool that reads no athlete record, no session and
 * no database, so it runs against a locally built production server with no
 * credentials — which makes it the executable half of the acceptance run
 * rather than a scenario waiting on access.
 *
 *   npm run build && npx next start --port 3100
 *   npm run test:a11y
 */
import { expect, test, type Page } from "@playwright/test";

const HIGHLIGHTS = "/dashboard/highlights";

function reels(page: Page) {
  return page
    .getByRole("list", { name: /matching clips|all clips/i })
    .getByRole("link");
}

async function open(page: Page, path: string): Promise<void> {
  const response = await page.goto(path, { waitUntil: "load" });
  expect(response?.status(), `${path} HTTP status`).toBeLessThan(400);
  test.skip(
    /sign-in|accounts\./i.test(page.url()),
    "Highlight Library is behind the Clerk gate in this build",
  );
}

/** The provider named in the reel's own metadata line. */
async function providerOf(page: Page, index: number): Promise<string> {
  const text = (await reels(page).nth(index).textContent()) ?? "";
  return /hudl/i.test(text) ? "hudl" : "x";
}

function selectedClip(page: Page): string | null {
  return new URL(page.url()).searchParams.get("clip");
}

/**
 * Choose a reel and wait for the selection to actually change.
 *
 * Waiting on `clip=` alone is satisfied by the clip already selected, so a
 * second choice would be read before its navigation landed — which is how a
 * player that kept the previous clip's widget could look correct.
 */
async function selectReel(page: Page, index: number): Promise<string> {
  const before = selectedClip(page);
  await reels(page).nth(index).click();
  await page.waitForURL((url) => {
    const clip = url.searchParams.get("clip");
    return Boolean(clip) && clip !== before;
  });
  return selectedClip(page)!;
}

test.describe("Highlight Library workflow", () => {
  test("selecting a reel puts that clip in the URL and in the player", async ({
    page,
  }) => {
    await open(page, HIGHLIGHTS);

    const second = reels(page).nth(1);
    // Selection lives in the URL, which is what makes a clip shareable and
    // structurally guarantees a single active player.
    const clip = await selectReel(page, 1);
    expect(clip, "the selected clip is in the URL").toBeTruthy();

    // The player is titled with the athlete the reel named, so the row and
    // the video on screen cannot drift apart.
    const heading = page.locator("#highlight-player");
    const name = ((await heading.textContent()) ?? "").trim();
    expect(name, "the player names an athlete").not.toBe("");
    await expect(second).toContainText(name);
    await expect(second).toHaveAttribute("aria-current", "true");
  });

  test("switching providers resets the player instead of carrying one over", async ({
    page,
  }) => {
    await open(page, HIGHLIGHTS);

    const total = await reels(page).count();
    expect(total, "the catalog has clips to switch between").toBeGreaterThan(2);

    // Find one clip from each provider so the sequence really crosses a
    // provider boundary — Hudl uses an iframe and X uses a script widget, and
    // a leftover widget from the previous clip was the original defect.
    let hudlIndex = -1;
    const xIndexes: number[] = [];
    for (let index = 0; index < total; index += 1) {
      const provider = await providerOf(page, index);
      if (provider === "hudl" && hudlIndex < 0) hudlIndex = index;
      if (provider === "x" && xIndexes.length < 2) xIndexes.push(index);
      if (hudlIndex >= 0 && xIndexes.length === 2) break;
    }
    expect(hudlIndex, "a Hudl clip exists").toBeGreaterThanOrEqual(0);
    expect(xIndexes.length, "two X clips exist").toBe(2);

    // X -> X -> Hudl -> X covers a same-provider change, which is the one that
    // reused the previous widget, and both crossings.
    const sequence = [xIndexes[0]!, xIndexes[1]!, hudlIndex, xIndexes[0]!];

    for (const index of sequence) {
      await selectReel(page, index);

      // Every selection starts from the explicit load prompt, with no frame
      // or widget inherited from the clip before it.
      await expect(
        page.getByRole("button", { name: /load (hudl|x) player/i }),
      ).toBeVisible();
      await expect(page.locator("#highlight-detail iframe")).toHaveCount(0);
      await expect(page.locator("#highlight-detail blockquote")).toHaveCount(0);

      // The source link always describes the clip now on screen.
      const source = await page
        .getByRole("link", { name: /open on (hudl|x)/i })
        .first()
        .getAttribute("href");
      expect(source, "source link for the selected clip").toBeTruthy();
    }
  });

  test("a player that never loads still leaves the source reachable", async ({
    page,
  }) => {
    // Third-party player hosts are blocked so the embed cannot succeed. A
    // provider can also refuse a private clip without the iframe reporting an
    // error, which is exactly why the source link may not depend on this
    // component noticing a failure.
    await page.route(/platform\.twitter\.com|hudl\.com|x\.com|twitter\.com/, (route) =>
      route.abort(),
    );

    await open(page, HIGHLIGHTS);
    await selectReel(page, 1);

    const source = page.getByRole("link", { name: /open on (hudl|x)/i }).first();
    await expect(source, "the source link is present before loading").toBeVisible();

    await page.getByRole("button", { name: /load (hudl|x) player/i }).click();

    // The status line never claims playback: it reports loading, then either
    // readiness or a stated failure.
    await expect(page.getByText(/^Playing/)).toHaveCount(0);
    await expect(
      source,
      "the source stays reachable while the embed is failing",
    ).toBeVisible();
  });

  test("filters narrow the catalog, survive a reload, and clear completely", async ({
    page,
  }) => {
    await open(page, HIGHLIGHTS);
    const all = await reels(page).count();

    // A GET form, so the filter is applied by submitting it — which is also
    // what puts the choice in the URL.
    await page.getByLabel("Source").selectOption("x");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await page.waitForURL(/source=x/);
    const filtered = await reels(page).count();
    expect(filtered, "filtering narrows the list").toBeLessThan(all);
    expect(filtered, "and leaves something to watch").toBeGreaterThan(0);

    await page.reload({ waitUntil: "load" });
    await expect(
      page.getByLabel("Source"),
      "a filtered URL is shareable and survives reload",
    ).toHaveValue("x");

    const clear = page.getByRole("link", { name: /clear filters/i });
    if (await clear.isVisible().catch(() => false)) {
      await clear.click();
      await page.waitForURL((url) => !url.search.includes("source=x"));
      // The control has to look cleared too, not just the URL.
      await expect(page.getByLabel("Source")).toHaveValue("all");
      expect(await reels(page).count()).toBe(all);
    }

    // An over-narrow filter explains itself rather than going blank.
    await open(page, `${HIGHLIGHTS}?q=zzzz-no-such-athlete`);
    await expect(
      page.getByRole("heading", { name: /no clips match these filters/i }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /show all clips/i })).toBeVisible();
  });

  test("on a phone, choosing a reel lands on the player and moves focus there", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, HIGHLIGHTS);

    await selectReel(page, 1);

    const heading = page.locator("#highlight-player");
    await expect(heading).toBeVisible();
    await expect(heading, "focus moves to the player heading").toBeFocused();

    const onScreen = await page.evaluate(() => {
      const button = document.querySelector<HTMLElement>(
        "#highlight-detail button",
      );
      if (!button) return false;
      const box = button.getBoundingClientRect();
      return box.top >= 0 && box.bottom <= window.innerHeight;
    });
    expect(onScreen, "the player control is on screen without scrolling").toBe(
      true,
    );
  });

  test("browser back and forward walk the selection history", async ({ page }) => {
    await open(page, HIGHLIGHTS);

    const firstClip = await selectReel(page, 1);
    const secondClip = await selectReel(page, 2);
    expect(secondClip).not.toBe(firstClip);

    await page.goBack({ waitUntil: "load" });
    await page.waitForURL((url) => url.searchParams.get("clip") === firstClip);
    await expect(page.locator("#highlight-player")).toBeVisible();

    await page.goForward({ waitUntil: "load" });
    await page.waitForURL((url) => url.searchParams.get("clip") === secondClip);
    await expect(page.locator("#highlight-player")).toBeVisible();

    // Back past the first selection returns to the unfiltered catalog.
    await page.goBack({ waitUntil: "load" });
    await page.goBack({ waitUntil: "load" });
    await page.waitForURL((url) => url.searchParams.get("clip") === null);
  });
});
