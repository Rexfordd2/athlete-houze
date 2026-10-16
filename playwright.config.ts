import { defineConfig, devices } from "@playwright/test";
import { loadClerkTestingEnv } from "./e2e/helpers/clerk-testing-env";
import { enforceAuthenticatedE2ePreviewSafety } from "./src/lib/deployment/authenticated-e2e-safety";
import { enforceP3PlaywrightTarget } from "./src/lib/deployment/p3-preview-isolation";
import { assertVercelAutomationBypassPresent } from "./src/lib/deployment/vercel-protection-bypass";

/**
 * Clerk keys load from `e2e/.env.clerk.testing.local` — the same file the
 * authenticated acceptance helper reads. Values are never logged.
 *
 * The safety check runs at config load, before Playwright starts a browser,
 * whenever Clerk keys are present or the run is required. Production database
 * URLs and live Clerk keys abort the process. There is no override.
 */
loadClerkTestingEnv();
enforceAuthenticatedE2ePreviewSafety(process.env);
assertVercelAutomationBypassPresent(process.env);
// AH_P3_ACCEPTANCE=required pins the run to the P3 Vercel preview. It does not
// replace AH_AUTHENTICATED_ACCEPTANCE=required, which a P3 run also sets.
enforceP3PlaywrightTarget(process.env);

const PREVIEW_BASE_URL =
  process.env.PLAYWRIGHT_BASE_URL?.trim() ||
  "https://athlete-houze-football-beta-preview.athlete-houze.workers.dev";

export default defineConfig({
  testDir: "./e2e",
  // Accessibility specs run against a local build with no Clerk dependency;
  // see playwright.a11y.config.ts.
  testIgnore: ["**/a11y/**"],
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  timeout: 180_000,
  expect: { timeout: 30_000 },
  use: {
    baseURL: PREVIEW_BASE_URL,
    trace: "off",
    screenshot: "off",
    video: "off",
    actionTimeout: 30_000,
    navigationTimeout: 60_000,
  },
  projects: [
    {
      name: "clerk-setup",
      testMatch: /clerk\.global\.setup\.ts/,
    },
    {
      name: "chromium",
      testMatch: /.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["clerk-setup"],
    },
  ],
  outputDir: "test-results",
});
