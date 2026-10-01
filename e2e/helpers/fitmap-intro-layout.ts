import { expect, type Page } from "@playwright/test";

export const FITMAP_INTRO_VIEWPORTS = [
  { width: 1280, height: 720, name: "desktop 1280" },
  { width: 1440, height: 900, name: "desktop 1440" },
  { width: 1920, height: 1080, name: "desktop 1920" },
  { width: 768, height: 1024, name: "tablet 768" },
  { width: 390, height: 844, name: "mobile 390" },
] as const;

function boxesIntersect(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

/**
 * The desktop defect was the intro column shrinking to ~1ch and overlapping
 * Explore. A readable line of copy is hundreds of pixels wide; 240px is still
 * well above a collapsed character column while remaining honest at 390px.
 */
export async function assertFitMapIntroLayout(
  page: Page,
  label: string,
): Promise<void> {
  const intro = page.locator("[data-fitmap-intro]");
  const explore = page.locator("[data-fitmap-subnav-item='explore']");
  await expect(intro, `${label}: intro`).toBeVisible();
  await expect(explore, `${label}: Explore`).toBeVisible();

  const introBox = await intro.boundingBox();
  const exploreBox = await explore.boundingBox();
  expect(introBox, `${label}: intro box`).toBeTruthy();
  expect(exploreBox, `${label}: Explore box`).toBeTruthy();

  expect(
    introBox!.width,
    `${label}: intro width ${Math.round(introBox!.width)}px must stay readable`,
  ).toBeGreaterThan(240);

  expect(
    boxesIntersect(introBox!, exploreBox!),
    `${label}: intro must not overlap Explore`,
  ).toBe(false);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `${label}: no meaningful horizontal overflow`).toBeLessThanOrEqual(1);
}
