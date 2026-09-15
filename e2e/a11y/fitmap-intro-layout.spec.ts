import { expect, test } from "@playwright/test";
import {
  assertFitMapIntroLayout,
  FITMAP_INTRO_VIEWPORTS,
} from "../helpers/fitmap-intro-layout";

/**
 * Layout contract for RecruitingFitMapShell. Authenticated FitMap is behind
 * Clerk, so this fixture reconstructs the dashboard chrome + header flex
 * rules (Tailwind v4 defaults) and asserts the intro cannot collapse beside
 * Explore. Source classes are locked in fitmap-surface.test.ts.
 */
const FIXTURE = `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      * { box-sizing: border-box; }
      body { margin: 0; background: #0b0b0b; color: #fff; font-family: ui-sans-serif, system-ui, sans-serif; }
      .shell { margin: 0 auto; display: flex; width: 100%; max-width: 80rem; gap: 2rem; padding: 0 1rem; }
      @media (min-width: 640px) { .shell { padding: 0 1.5rem; } }
      .sidebar { display: none; width: 14rem; flex-shrink: 0; }
      @media (min-width: 1024px) { .sidebar { display: block; } }
      .main { min-width: 0; flex: 1 1 0%; padding: 1.5rem 0; }
      .header { display: flex; flex-direction: column; gap: 0.75rem; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 0.75rem; }
      @media (min-width: 1024px) {
        .header { flex-direction: row; align-items: flex-end; justify-content: space-between; gap: 1.5rem; }
      }
      .intro { min-width: 0; flex: 1 1 0%; }
      .intro h1 { margin: 0; font-size: 1.5rem; line-height: 1.25; }
      .intro p { margin: 0.25rem 0 0; max-width: 42rem; font-size: 0.875rem; line-height: 1.625; color: rgba(255,255,255,0.6); }
      .subnav { display: flex; width: 100%; gap: 0.25rem; overflow-x: auto; border: 1px solid rgba(255,255,255,0.1); background: rgba(0,0,0,0.25); padding: 0.25rem; }
      @media (min-width: 1024px) {
        .subnav { width: auto; max-width: none; flex-shrink: 0; }
      }
      .subnav a { display: flex; min-height: 44px; flex-shrink: 0; align-items: center; padding: 0 1rem; font-size: 0.875rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: rgba(255,255,255,0.55); text-decoration: none; }
    </style>
  </head>
  <body>
    <div class="shell">
      <nav class="sidebar" aria-label="Athlete tools"></nav>
      <main class="main">
        <header class="header" data-fitmap-header="true">
          <div class="intro" data-fitmap-intro="true">
            <h1>Recruiting FitMap</h1>
            <p>Search programs, save serious options, and compare stored evidence. FitMap does not predict offers, scholarships, roster spots, or admissions outcomes.</p>
          </div>
          <nav class="subnav" aria-label="Recruiting FitMap sections" data-fitmap-subnav="true">
            <a href="#explore" data-fitmap-subnav-item="explore">Explore</a>
            <a href="#identity" data-fitmap-subnav-item="identity">Identity</a>
            <a href="#shortlist" data-fitmap-subnav-item="shortlist">Shortlist</a>
            <a href="#compare" data-fitmap-subnav-item="compare">Compare</a>
          </nav>
        </header>
      </main>
    </div>
  </body>
</html>`;

test.describe("FitMap intro layout contract", () => {
  for (const viewport of FITMAP_INTRO_VIEWPORTS) {
    test(`intro stays readable beside Explore at ${viewport.name}`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.setContent(FIXTURE, { waitUntil: "load" });
      await assertFitMapIntroLayout(page, viewport.name);

      const intro = page.locator("[data-fitmap-intro]");
      await expect(intro).toContainText("Search programs");
      const screenshot = testInfo.outputPath(`fitmap-intro-${viewport.width}x${viewport.height}.png`);
      await page.screenshot({ path: screenshot, fullPage: true });
    });
  }
});
