import { defineConfig, devices } from "@playwright/test";

/**
 * Accessibility and public browser acceptance against a locally built
 * production server.
 *
 * Separate from `playwright.config.ts` on purpose: that config targets the
 * preview Worker and depends on the Clerk setup project. These specs cover
 * public surfaces and the unauthenticated redirect only, so they need no
 * credentials and no deployed environment.
 *
 *   npm run build
 *   npm run test:a11y
 */
const PORT = Number(process.env.A11Y_PORT ?? 3100);
const BASE_URL = process.env.A11Y_BASE_URL?.trim() || `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./e2e/a11y",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: BASE_URL,
    trace: "off",
    video: "off",
    screenshot: "only-on-failure",
    navigationTimeout: 45_000,
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"] },
    },
  ],
  webServer: process.env.A11Y_BASE_URL
    ? undefined
    : {
        command: `npx next start --port ${PORT}`,
        url: BASE_URL,
        reuseExistingServer: true,
        timeout: 180_000,
        stdout: "ignore",
        stderr: "pipe",
      },
  outputDir: "test-results/a11y",
});
