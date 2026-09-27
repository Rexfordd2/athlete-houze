import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT } from "./preview-environment";
import {
  authenticatedE2eSafetyFailures,
  enforceAuthenticatedE2ePreviewSafety,
} from "./authenticated-e2e-safety";

const PRODUCTION_URL =
  "postgresql://sentinel-user:sentinel-password@ep-rough-shadow-adoal8x9-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require";
const PRODUCTION_DIRECT_URL =
  "postgresql://sentinel-user:sentinel-password@ep-rough-shadow-adoal8x9.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require";
const PREVIEW_URL =
  "postgresql://sentinel-user:sentinel-password@ep-preview-example-pooler.c-9.us-east-1.aws.neon.tech/athlete_houze_football_beta_preview?sslmode=require";
const LIVE_SECRET = "sk_live_SENTINEL_SECRET_VALUE";
const LIVE_PUBLISHABLE = "pk_live_SENTINEL_PUBLISHABLE_VALUE";

function previewEnv(
  overrides: Record<string, string | undefined> = {},
): Record<string, string | undefined> {
  return {
    PREVIEW_DATABASE_ASSERTION: "confirmed_non_production",
    DATABASE_URL: PREVIEW_URL,
    PRODUCTION_DATABASE_HOST_FINGERPRINT: PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT,
    CLERK_SECRET_KEY: "sk_test_sentinel",
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_sentinel",
    ...overrides,
  };
}

function messages(env: Record<string, string | undefined>): string {
  return authenticatedE2eSafetyFailures(env).join("\n");
}

describe("authenticated E2E preview safety", () => {
  it("rejects a production database even when the operator fingerprint points elsewhere", () => {
    const text = messages(
      previewEnv({
        DATABASE_URL: PRODUCTION_URL,
        PRODUCTION_DATABASE_HOST_FINGERPRINT: "ep-preview-example-pooler.c-9.us-east-1.aws.neon.tech",
      }),
    );
    expect(text).toContain("Authenticated E2E refused: DATABASE_URL is classified as production.");
    expect(text).not.toContain("sentinel-password");
    expect(text).not.toContain(PRODUCTION_URL);
  });

  it("rejects the direct production host for the committed Neon endpoint", () => {
    expect(messages(previewEnv({ DATABASE_URL: PRODUCTION_DIRECT_URL }))).toContain(
      "DATABASE_URL is classified as production.",
    );
  });

  it("rejects a missing assertion", () => {
    expect(messages(previewEnv({ PREVIEW_DATABASE_ASSERTION: undefined }))).toContain(
      "Authenticated E2E refused: PREVIEW_DATABASE_ASSERTION is missing.",
    );
  });

  it("rejects a wrong assertion without echoing it", () => {
    const text = messages(
      previewEnv({ PREVIEW_DATABASE_ASSERTION: "sentinel-wrong-assertion" }),
    );
    expect(text).toContain(
      "Authenticated E2E refused: PREVIEW_DATABASE_ASSERTION is not confirmed_non_production.",
    );
    expect(text).not.toContain("sentinel-wrong-assertion");
  });

  it("rejects a live Clerk secret", () => {
    const text = messages(previewEnv({ CLERK_SECRET_KEY: LIVE_SECRET }));
    expect(text).toContain("Authenticated E2E refused: CLERK_SECRET_KEY is not a test key.");
    expect(text).not.toContain(LIVE_SECRET);
    expect(text).not.toContain("SENTINEL_SECRET");
  });

  it("rejects a live Clerk publishable key", () => {
    const text = messages(
      previewEnv({ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: LIVE_PUBLISHABLE }),
    );
    expect(text).toContain(
      "Authenticated E2E refused: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is not a test key.",
    );
    expect(text).not.toContain(LIVE_PUBLISHABLE);
    expect(text).not.toContain("SENTINEL_PUBLISHABLE");
  });

  it("accepts a preview database with test Clerk keys and the non-production assertion", () => {
    expect(authenticatedE2eSafetyFailures(previewEnv())).toEqual([]);
    expect(() => enforceAuthenticatedE2ePreviewSafety(previewEnv())).not.toThrow();
  });

  it("does not expose credential values when several checks fail together", () => {
    const text = messages({
      DATABASE_URL: PRODUCTION_URL,
      CLERK_SECRET_KEY: LIVE_SECRET,
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: LIVE_PUBLISHABLE,
      ALLOW_PRODUCTION_E2E: "true",
    });
    expect(text).toContain("PREVIEW_DATABASE_ASSERTION is missing.");
    expect(text).toContain("DATABASE_URL is classified as production.");
    expect(text).toContain("CLERK_SECRET_KEY is not a test key.");
    expect(text).toContain("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is not a test key.");
    expect(text).not.toContain("sentinel-password");
    expect(text).not.toContain("sk_live_");
    expect(text).not.toContain("pk_live_");
    expect(text).not.toContain("ALLOW_PRODUCTION_E2E");
  });

  it("still refuses production when an escape-hatch variable is set", () => {
    expect(() =>
      enforceAuthenticatedE2ePreviewSafety(
        previewEnv({
          DATABASE_URL: PRODUCTION_URL,
          ALLOW_PRODUCTION_E2E: "true",
          AH_AUTHENTICATED_ACCEPTANCE: "required",
        }),
      ),
    ).toThrow(/DATABASE_URL is classified as production/);
  });

  it("stays quiet for an ordinary run that has no Clerk keys", () => {
    expect(() =>
      enforceAuthenticatedE2ePreviewSafety({ AH_AUTHENTICATED_ACCEPTANCE: "optional" }),
    ).not.toThrow();
  });

  it("is invoked before Playwright starts and before authenticated sign-in", () => {
    const root = process.cwd();
    const config = readFileSync(path.join(root, "playwright.config.ts"), "utf8");
    const gate = readFileSync(path.join(root, "e2e/helpers/authenticated-acceptance.ts"), "utf8");
    const signIn = readFileSync(path.join(root, "e2e/helpers/fresh-authenticated-context.ts"), "utf8");
    expect(config.indexOf("enforceAuthenticatedE2ePreviewSafety")).toBeLessThan(
      config.indexOf("export default defineConfig"),
    );
    expect(gate).toContain("enforceAuthenticatedE2ePreviewSafety(process.env)");
    expect(signIn.indexOf("enforceAuthenticatedE2ePreviewSafety")).toBeLessThan(
      signIn.indexOf("browser.newContext"),
    );
    expect(config + gate + signIn).not.toContain("ALLOW_PRODUCTION_E2E");
  });
});
