import { defineConfig, devices } from "@playwright/test";
import dotenv from "dotenv";
import path from "node:path";

/**
 * Clerk keys are loaded only from the local ignored credentials file into this
 * test process. Values are never logged.
 */
dotenv.config({
  path: path.resolve(__dirname, ".env.clerk.testing.local"),
});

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
