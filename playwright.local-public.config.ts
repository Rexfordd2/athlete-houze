import { defineConfig, devices } from "@playwright/test";

/**
 * Public hydrated journeys against a local production server.
 * No Clerk credentials and no hosted environment.
 */
const PORT = Number(process.env.LOCAL_PUBLIC_PORT ?? 3110);
const BASE_URL = process.env.LOCAL_PUBLIC_BASE_URL?.trim() || `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./e2e/local-public",
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  timeout: 90_000,
  expect: { timeout: 20_000 },
  use: {
    baseURL: BASE_URL,
    trace: "off",
    video: "off",
    screenshot: "off",
  },
  projects: [
    { name: "width-375", use: { ...devices["Desktop Chrome"], viewport: { width: 375, height: 812 } } },
    { name: "width-390", use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 } } },
    { name: "width-768", use: { ...devices["Desktop Chrome"], viewport: { width: 768, height: 1024 } } },
    { name: "width-1440", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: process.env.LOCAL_PUBLIC_BASE_URL
    ? undefined
    : {
        command: `npx next start --port ${PORT}`,
        url: BASE_URL,
        reuseExistingServer: true,
        timeout: 180_000,
      },
});
