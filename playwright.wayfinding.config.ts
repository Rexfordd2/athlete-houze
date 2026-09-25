import { defineConfig, devices } from "@playwright/test";

/**
 * First-time athlete wayfinding at the three acceptance widths, against a
 * locally built production server (same pattern as `playwright.a11y.config.ts`).
 *
 *   npm run build
 *   npm run test:e2e:wayfinding
 *
 * Signed-out journeys need no credentials. The signed-out `/dashboard`
 * redirect needs CLERK_SECRET_KEY at runtime and skips without it. Signed-in
 * journeys live in `e2e/athlete-wayfinding.spec.ts` under the preview config.
 * Set WAYFINDING_BASE_URL to run against an already-running server instead.
 */
const PORT = Number(process.env.WAYFINDING_PORT ?? 3110);
const BASE_URL =
  process.env.WAYFINDING_BASE_URL?.trim() || `http://127.0.0.1:${PORT}`;

const desktop = devices["Desktop Chrome"];

export default defineConfig({
  testDir: "./e2e/wayfinding",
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
      name: "w390",
      use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } },
    },
    {
      name: "w768",
      use: { ...desktop, viewport: { width: 768, height: 1024 } },
    },
    {
      name: "w1440",
      use: { ...desktop, viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: process.env.WAYFINDING_BASE_URL
    ? undefined
    : {
        command: `npx next start --port ${PORT}`,
        url: BASE_URL,
        reuseExistingServer: true,
        timeout: 180_000,
        stdout: "ignore",
        stderr: "pipe",
      },
  outputDir: "test-results/wayfinding",
});
