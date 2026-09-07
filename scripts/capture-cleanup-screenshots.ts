/**
 * Responsive screenshot capture for the football beta cleanup review.
 *
 * Captures what a locally built production server can honestly render without
 * credentials: the marketing and investor narrative pages, and the Highlight
 * Library, which is the one retained tool that resolves no athlete record and
 * therefore renders in full. The Highlight Library also carries the new
 * sidebar/drawer shell, so it doubles as the navigation evidence.
 *
 * The other eight tools resolve an athlete and redirect to sign-in without a
 * Clerk test identity and a preview DATABASE_URL; this script records that
 * refusal rather than photographing a redirect and calling it a tool.
 *
 *   npm run build
 *   npx next start --port 3100
 *   npx tsx scripts/capture-cleanup-screenshots.ts
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium, type Page } from "@playwright/test";

const BASE_URL = process.env.SHOT_BASE_URL?.trim() || "http://127.0.0.1:3100";
const OUT_DIR =
  process.env.SHOT_OUT_DIR?.trim() || "/opt/cursor/artifacts/screenshots/cleanup";

const WIDTHS = [
  { width: 1440, height: 900, name: "1440" },
  { width: 768, height: 1024, name: "768" },
  { width: 390, height: 844, name: "390" },
  { width: 320, height: 640, name: "320" },
];

interface Shot {
  slug: string;
  url: string;
  label: string;
  /** Runs after load, before capture. */
  prepare?: (page: Page) => Promise<void>;
  /** Only capture at these widths. */
  widths?: string[];
}

const SHOTS: Shot[] = [
  { slug: "marketing-home", url: "/", label: "Opening marketing page" },
  { slug: "football-lead-magnet", url: "/football", label: "Public football lead magnet" },
  { slug: "investors", url: "/investors", label: "Investor page" },
  {
    slug: "highlight-library",
    url: "/dashboard/highlights",
    label: "Highlight Library, all clips",
  },
  {
    slug: "highlight-library-filtered",
    url: "/dashboard/highlights?source=x",
    label: "Highlight Library filtered to X",
  },
  {
    slug: "highlight-library-empty",
    url: "/dashboard/highlights?q=zzzz-no-such-athlete",
    label: "Highlight Library with an over-narrow filter",
  },
  {
    slug: "highlight-library-player-loaded",
    url: "/dashboard/highlights",
    label: "Highlight Library with the player loaded on request",
    prepare: async (page) => {
      const load = page.getByRole("button", { name: /load (hudl|x) player/i }).first();
      if (await load.isVisible().catch(() => false)) {
        await load.click();
        await page.waitForTimeout(2500);
      }
    },
  },
  {
    slug: "recruiting-board-preclaim",
    url: "/dashboard/recruiting-board",
    label: "Recruiting Board pre-claim intake, the session-only state",
  },
  {
    slug: "tool-drawer-open",
    url: "/dashboard/highlights",
    label: "Mobile tool drawer open, showing the single registry",
    widths: ["768", "390", "320"],
    prepare: async (page) => {
      const trigger = page.getByRole("button", { name: /open tools menu/i });
      if (await trigger.isVisible().catch(() => false)) {
        await trigger.click();
        await page.waitForTimeout(400);
      }
    },
  },
];

/** Tools that need an identity we do not have locally. */
const BLOCKED_TOOLS = [
  "/dashboard",
  "/dashboard/recruiting-fitmap",
  "/dashboard/athlete-graph",
  "/dashboard/intelligence",
  "/dashboard/passport",
  "/dashboard/autopilot",
  "/dashboard/support-team",
];

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const browser = await chromium.launch();
  const captured: string[] = [];

  for (const viewport of WIDTHS) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: 2,
      isMobile: viewport.width <= 390,
      hasTouch: viewport.width <= 768,
    });
    const page = await context.newPage();
    page.setDefaultNavigationTimeout(30_000);

    for (const shot of SHOTS) {
      if (shot.widths && !shot.widths.includes(viewport.name)) continue;

      // `domcontentloaded`, not `load`: once a viewer has loaded a Hudl or X
      // player the page holds third-party sockets open, and waiting on `load`
      // makes the capture hostage to whether those hosts answer.
      await page.goto(`${BASE_URL}${shot.url}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(1200);
      await shot.prepare?.(page);

      const file = path.join(OUT_DIR, `${shot.slug}-${viewport.name}.png`);
      await page.screenshot({ path: file, fullPage: !shot.slug.startsWith("tool-drawer") });
      captured.push(`${shot.label} @ ${viewport.name}px -> ${path.basename(file)}`);
      console.log(`captured ${path.basename(file)}`);
    }

    await context.close();
  }

  // Record, once, what the anonymous build actually serves for the gated tools
  // so the evidence set states the limit instead of implying coverage.
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.setDefaultNavigationTimeout(30_000);
  const blocked: string[] = [];
  for (const route of BLOCKED_TOOLS) {
    await page.goto(`${BASE_URL}${route}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2500);
    blocked.push(`${route} -> ${page.url()}`);
  }
  await context.close();
  await browser.close();

  const manifest = [
    "# Football beta cleanup screenshot evidence",
    "",
    `Base URL: ${BASE_URL}`,
    `Captured: ${new Date().toISOString()}`,
    "",
    "## Captured",
    ...captured.map((line) => `- ${line}`),
    "",
    "## Not captured, and why",
    "",
    "This local build has no Clerk keys, so `src/middleware.ts` stays on the",
    "www->apex path and the edge gate never runs. What redirects below is the",
    "page-level athlete resolution, not `auth.protect()`. Either way these tools",
    "need a Clerk test identity and a preview DATABASE_URL to render populated,",
    "so they are reported as a gap rather than photographed empty:",
    "",
    ...blocked.map((line) => `- ${line}`),
    "",
    "The Recruiting Board is the exception and is captured above: before a claim",
    "it is a session-only intake that deliberately works signed out, which is the",
    "pre-claim conversion path the cleanup had to preserve. In production the edge",
    "gate does cover `/dashboard/recruiting-board(.*)`.",
  ].join("\n");

  await writeFile(path.join(OUT_DIR, "MANIFEST.md"), `${manifest}\n`, "utf8");
  console.log(`\n${captured.length} screenshots in ${OUT_DIR}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
