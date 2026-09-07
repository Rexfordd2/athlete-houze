/**
 * Responsive screenshot capture for the football beta cleanup review.
 *
 * Two passes, and the difference between them is the point:
 *
 * - **Anonymous**, against a locally built production server: the marketing
 *   and investor narrative pages, and the Highlight Library, which is the one
 *   retained tool that resolves no athlete record and therefore renders in
 *   full. The Highlight Library also carries the sidebar/drawer shell, so it
 *   doubles as the navigation evidence.
 * - **Authenticated**, against a deployment where Clerk and a preview database
 *   exist: Home and the other seven tools *populated*, plus parent and coach
 *   variants of the Parent/Coach Board, at every required width. Those records
 *   are synthetic preview data and are labeled as such in the manifest; none of
 *   it is live recruiting evidence.
 *
 * The authenticated pass runs only when the credentials it needs are present.
 * When they are absent the manifest names exactly what was missing instead of
 * photographing a redirect and calling it a tool.
 *
 *   npm run build
 *   npx next start --port 3100
 *   npx tsx scripts/capture-cleanup-screenshots.ts
 *
 * Authenticated pass, additionally:
 *
 *   SHOT_AUTH_BASE_URL=https://<preview> npx tsx scripts/capture-cleanup-screenshots.ts
 */
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import dotenv from "dotenv";
import { clerk, clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium, type Browser, type Page } from "@playwright/test";

const BASE_URL = process.env.SHOT_BASE_URL?.trim() || "http://127.0.0.1:3100";
/*
 * Default inside the checkout (gitignored) so a reviewer running the script
 * gets the evidence next to the code rather than in an agent-only path.
 */
const OUT_DIR =
  process.env.SHOT_OUT_DIR?.trim() ||
  path.resolve(__dirname, "..", "artifacts", "screenshots", "cleanup");

/** Where Clerk and a preview database actually exist. */
const AUTH_BASE_URL =
  process.env.SHOT_AUTH_BASE_URL?.trim() ||
  process.env.PLAYWRIGHT_BASE_URL?.trim() ||
  "https://athlete-houze-football-beta-preview.athlete-houze.workers.dev";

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
    slug: "highlight-library-player-fallback",
    url: "/dashboard/highlights",
    label:
      "Highlight Library after the provider refused the embed, with the source link still offered",
    prepare: async (page) => {
      // A genuine refusal, not a mocked message: the provider hosts are
      // blocked, the viewer asks for the player, and the component times out
      // into the state a private or removed clip produces.
      await page.route(
        /(hudl\.com|hudl-video|platform\.twitter\.com|twitter\.com|x\.com|twimg\.com)/,
        (route) => route.abort(),
      );
      const load = page.getByRole("button", { name: /load (hudl|x) player/i }).first();
      if (await load.isVisible().catch(() => false)) {
        await load.click();
        // The player's own embed timeout is 12s; wait past it.
        await page
          .getByText(/player did not load/i)
          .waitFor({ timeout: 20_000 })
          .catch(() => undefined);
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
    prepare: openToolDrawer,
  },
];

/**
 * Home and the seven other tools that resolve an athlete record.
 *
 * Captured only in the authenticated pass, because without an identity these
 * routes are a redirect and a redirect is not a screen.
 */
const POPULATED_TOOLS: Shot[] = [
  { slug: "home", url: "/dashboard", label: "Home, populated" },
  {
    slug: "recruiting-board",
    url: "/dashboard/recruiting-board",
    label: "Recruiting Board, saved board",
  },
  {
    slug: "recruiting-fitmap",
    url: "/dashboard/recruiting-fitmap",
    label: "Recruiting FitMap",
  },
  {
    slug: "athlete-graph",
    url: "/dashboard/athlete-graph",
    label: "Athlete Graph with editable identity",
  },
  { slug: "intelligence", url: "/dashboard/intelligence", label: "Intelligence" },
  { slug: "passport", url: "/dashboard/passport", label: "Athlete Passport preview" },
  { slug: "autopilot", url: "/dashboard/autopilot", label: "AI Autopilot" },
  {
    slug: "support-team-athlete",
    url: "/dashboard/support-team",
    label: "Parent/Coach Board as the athlete",
  },
  {
    slug: "home-tool-drawer-open",
    url: "/dashboard",
    label: "Mobile tool drawer over populated Home",
    widths: ["390", "320"],
    prepare: openToolDrawer,
  },
];

/** The support board seen by the two invited roles. */
const ROLE_VARIANTS: { capability: "parent" | "coach"; slug: string; label: string }[] =
  [
    {
      capability: "parent",
      slug: "support-team-parent",
      label: "Parent/Coach Board as an invited parent",
    },
    {
      capability: "coach",
      slug: "support-team-coach",
      label: "Parent/Coach Board as an invited coach",
    },
  ];

async function openToolDrawer(page: Page): Promise<void> {
  const trigger = page.getByRole("button", { name: /open tools menu/i });
  if (await trigger.isVisible().catch(() => false)) {
    await trigger.click();
    await page.waitForTimeout(400);
  }
}

/** Credentials the authenticated pass needs, by the variable that supplies it. */
const AUTH_REQUIREMENTS: { what: string; names: string[] }[] = [
  { what: "Clerk server key", names: ["CLERK_SECRET_KEY"] },
  {
    what: "Clerk publishable key",
    names: ["NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "CLERK_PUBLISHABLE_KEY"],
  },
  { what: "athlete test identity", names: ["E2E_USER_A_EMAIL", "CLERK_TEST_USER_A_EMAIL"] },
];

const ROLE_EMAIL_NAMES: Record<"parent" | "coach", string[]> = {
  parent: ["E2E_USER_B_EMAIL", "CLERK_TEST_USER_B_EMAIL"],
  coach: ["E2E_USER_C_EMAIL", "CLERK_TEST_USER_C_EMAIL"],
};

function envValue(names: readonly string[]): string | null {
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return null;
}

function missingAuthCredentials(): string[] {
  return AUTH_REQUIREMENTS.filter(
    (requirement) => envValue(requirement.names) === null,
  ).map((requirement) => `${requirement.what} (${requirement.names.join(" or ")})`);
}

async function writeWithRetry(file: string, data: Buffer | string): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await writeFile(file, data);
      return;
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
    }
  }
}

async function captureShots(
  browser: Browser,
  baseUrl: string,
  shots: readonly Shot[],
  captured: string[],
  signIn?: (page: Page) => Promise<void>,
): Promise<void> {
  for (const viewport of WIDTHS) {
    const context = await browser.newContext({
      baseURL: baseUrl,
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: 2,
      isMobile: viewport.width <= 390,
      hasTouch: viewport.width <= 768,
    });
    const page = await context.newPage();
    page.setDefaultNavigationTimeout(60_000);

    if (signIn) await signIn(page);

    for (const shot of shots) {
      if (shot.widths && !shot.widths.includes(viewport.name)) continue;

      // `domcontentloaded`, not `load`: once a viewer has loaded a Hudl or X
      // player the page holds third-party sockets open, and waiting on `load`
      // makes the capture hostage to whether those hosts answer.
      await page.goto(`${baseUrl}${shot.url}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(1200);
      await shot.prepare?.(page);

      const file = path.join(OUT_DIR, `${shot.slug}-${viewport.name}.png`);
      const png = await page.screenshot({
        fullPage: !shot.slug.includes("tool-drawer"),
      });
      // Written from a buffer with a retry: a network-backed output directory
      // can fail one write and lose an otherwise complete run.
      await writeWithRetry(file, png);
      captured.push(`${shot.label} @ ${viewport.name}px -> ${path.basename(file)}`);
      console.log(`captured ${path.basename(file)}`);
    }

    await context.close();
  }
}

/**
 * Sign a synthetic identity in with the supported `@clerk/testing` ticket
 * path, the same helper the authenticated Playwright suite uses. No email,
 * token, or session value is printed.
 */
function clerkSignIn(email: string): (page: Page) => Promise<void> {
  return async (page) => {
    const context = page.context();
    await setupClerkTestingToken({ context });
    await setupClerkTestingToken({ page });
    await page.goto(`${AUTH_BASE_URL}/football`, { waitUntil: "domcontentloaded" });
    await clerk.signIn({ page, emailAddress: email });
  };
}

async function main() {
  const local = path.resolve(__dirname, "..", "e2e", ".env.clerk.testing.local");
  if (existsSync(local)) dotenv.config({ path: local, override: false });

  await mkdir(OUT_DIR, { recursive: true });
  const browser = await chromium.launch();
  const captured: string[] = [];

  await captureShots(browser, BASE_URL, SHOTS, captured);

  const missing = missingAuthCredentials();
  const authenticated: string[] = [];
  const skipped: string[] = [];

  if (missing.length === 0) {
    await clerkSetup();
    const athlete = envValue(AUTH_REQUIREMENTS[2]!.names)!;
    await captureShots(
      browser,
      AUTH_BASE_URL,
      POPULATED_TOOLS,
      authenticated,
      clerkSignIn(athlete),
    );

    for (const variant of ROLE_VARIANTS) {
      const email = envValue(ROLE_EMAIL_NAMES[variant.capability]);
      if (!email) {
        skipped.push(
          `${variant.label} — no ${variant.capability} identity ` +
            `(${ROLE_EMAIL_NAMES[variant.capability].join(" or ")})`,
        );
        continue;
      }
      // The invited role must already have accepted an invitation for this
      // to show a board; the authenticated suite creates that relationship,
      // so run it first. A viewer with no relationship photographs its own
      // honest empty state rather than a fabricated board.
      await captureShots(
        browser,
        AUTH_BASE_URL,
        [
          {
            slug: variant.slug,
            url: "/dashboard/support-team",
            label: variant.label,
          },
        ],
        authenticated,
        clerkSignIn(email),
      );
    }
  } else {
    // Record what the anonymous build actually serves for the gated tools, so
    // the evidence set states the limit instead of implying coverage.
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.setDefaultNavigationTimeout(30_000);
    for (const tool of POPULATED_TOOLS) {
      if (tool.url === "/dashboard/recruiting-board") continue;
      await page.goto(`${BASE_URL}${tool.url}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(2500);
      skipped.push(`${tool.url} -> ${page.url()}`);
    }
    await context.close();
  }

  await browser.close();

  const manifest = [
    "# Football beta cleanup screenshot evidence",
    "",
    `Anonymous base URL: ${BASE_URL}`,
    `Authenticated base URL: ${missing.length === 0 ? AUTH_BASE_URL : "not run"}`,
    `Captured: ${new Date().toISOString()}`,
    "",
    "## Anonymous pass",
    "",
    ...captured.map((line) => `- ${line}`),
    "",
    "## Authenticated pass",
    "",
    ...(authenticated.length > 0
      ? [
          "Records shown are synthetic preview data created through the",
          "application's own forms (Preview Athlete Reed, Preview Parent Cole,",
          "Preview Coach Hayes). They are not live recruiting evidence and not",
          "proof of a third-party API integration.",
          "",
          ...authenticated.map((line) => `- ${line}`),
        ]
      : [
          "Not run. Missing:",
          "",
          ...missing.map((line) => `- ${line}`),
          "",
          "Without them `src/middleware.ts` stays on the www->apex path and the edge",
          "gate never runs, so what redirects below is the page-level athlete",
          "resolution, not `auth.protect()`. Either way these routes cannot render",
          "populated here, so they are reported as a gap rather than photographed",
          "empty:",
          "",
          ...skipped.map((line) => `- ${line}`),
        ]),
    ...(authenticated.length > 0 && skipped.length > 0
      ? ["", "Partially skipped:", "", ...skipped.map((line) => `- ${line}`)]
      : []),
    "",
    "The Recruiting Board is captured in the anonymous pass too: before a claim it",
    "is a session-only intake that deliberately works signed out, which is the",
    "pre-claim conversion path the cleanup had to preserve. In production the edge",
    "gate does cover `/dashboard/recruiting-board(.*)`.",
  ].join("\n");

  await writeWithRetry(path.join(OUT_DIR, "MANIFEST.md"), `${manifest}\n`);
  console.log(
    `\n${captured.length} anonymous and ${authenticated.length} authenticated screenshots in ${OUT_DIR}`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
