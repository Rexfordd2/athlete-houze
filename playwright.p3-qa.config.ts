import { defineConfig, devices } from "@playwright/test";
import { loadClerkTestingEnv } from "./e2e/helpers/clerk-testing-env";
import { enforceAuthenticatedE2ePreviewSafety } from "./src/lib/deployment/authenticated-e2e-safety";
import { assertVercelAutomationBypassPresent } from "./src/lib/deployment/vercel-protection-bypass";
import { p3QaBaseUrlFailure } from "./src/lib/ops/p3-qa-fixtures";

/**
 * Authenticated P3 QA acceptance. There is no default host: the archived
 * football-beta worker and production apex are refused before a browser starts.
 */
loadClerkTestingEnv();
const baseFailure = p3QaBaseUrlFailure(process.env.PLAYWRIGHT_BASE_URL);
if (baseFailure) {
  throw new Error(`P3 QA acceptance refused: ${baseFailure}`);
}
enforceAuthenticatedE2ePreviewSafety(process.env);
assertVercelAutomationBypassPresent(process.env);

export default defineConfig({
  testDir: "./e2e/p3-qa",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  timeout: 180_000,
  expect: { timeout: 30_000 },
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL,
    trace: "retain-on-failure",
    screenshot: "on",
    video: "off",
    actionTimeout: 30_000,
    navigationTimeout: 60_000,
  },
  projects: [
    {
      name: "clerk-setup",
      testMatch: /.*clerk\.global\.setup\.ts/,
      testDir: "./e2e",
    },
    {
      name: "p3-qa-chromium",
      testMatch: /.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["clerk-setup"],
    },
  ],
  outputDir: "test-results/p3-qa",
});
