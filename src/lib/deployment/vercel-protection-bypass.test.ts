import { describe, expect, it } from "vitest";
import {
  assertVercelAutomationBypassPresent,
  vercelProtectionBypassHeaders,
} from "./vercel-protection-bypass";

const SECRET = "sentinel-bypass-secret";
const BASE = "https://athlete-houze-git-example-athleteledger.vercel.app";

describe("Vercel protection bypass headers", () => {
  it("attaches the bypass only to the configured preview origin", () => {
    const env = {
      PLAYWRIGHT_BASE_URL: BASE,
      VERCEL_AUTOMATION_BYPASS_SECRET: SECRET,
    };
    const sameOrigin = vercelProtectionBypassHeaders(`${BASE}/api/healthz`, env);
    expect(sameOrigin?.["x-vercel-protection-bypass"]).toBe(SECRET);
    expect(sameOrigin?.["x-vercel-set-bypass-cookie"]).toBeUndefined();
    expect(Object.keys(sameOrigin ?? {})).toEqual(["x-vercel-protection-bypass"]);
    expect(
      vercelProtectionBypassHeaders("https://clerk.accounts.dev/v1/client", env),
    ).toBeUndefined();
    expect(
      vercelProtectionBypassHeaders("https://beta.athletehouze.com/api/healthz", env),
    ).toBeUndefined();
  });

  it("resolves a relative app path against the preview origin", () => {
    const headers = vercelProtectionBypassHeaders("/dashboard", {
      PLAYWRIGHT_BASE_URL: BASE,
      VERCEL_AUTOMATION_BYPASS_SECRET: SECRET,
    });
    expect(headers?.["x-vercel-protection-bypass"]).toBe(SECRET);
  });

  it("refuses a required Vercel run when the bypass is absent, without echoing a value", () => {
    expect(() =>
      assertVercelAutomationBypassPresent({
        AH_AUTHENTICATED_ACCEPTANCE: "required",
        PLAYWRIGHT_BASE_URL: BASE,
        VERCEL_AUTOMATION_BYPASS_SECRET: "",
      }),
    ).toThrow(
      "Authenticated E2E refused: Vercel preview protection bypass is missing.",
    );
    try {
      assertVercelAutomationBypassPresent({
        AH_AUTHENTICATED_ACCEPTANCE: "required",
        PLAYWRIGHT_BASE_URL: BASE,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      expect(message).not.toContain(SECRET);
      expect(message).not.toContain("sentinel");
    }
  });

  it("does not require the bypass for a non-Vercel target or an optional run", () => {
    expect(() =>
      assertVercelAutomationBypassPresent({
        AH_AUTHENTICATED_ACCEPTANCE: "required",
        PLAYWRIGHT_BASE_URL: "https://beta.athletehouze.com",
      }),
    ).not.toThrow();
    expect(() =>
      assertVercelAutomationBypassPresent({
        PLAYWRIGHT_BASE_URL: BASE,
      }),
    ).not.toThrow();
  });
});
