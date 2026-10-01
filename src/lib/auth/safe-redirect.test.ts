import { describe, expect, it } from "vitest";
import {
  DEFAULT_POST_AUTH_PATH,
  buildAuthEntryHref,
  readRedirectSearchParam,
  resolvePostAuthRedirect,
  sanitizeReturnPath,
} from "./safe-redirect";

describe("safe-redirect", () => {
  it("accepts athlete-facing relative paths", () => {
    expect(sanitizeReturnPath("/dashboard/setup")).toBe("/dashboard/setup");
    expect(sanitizeReturnPath("/dashboard/recruiting-board/board?session=abc")).toBe(
      "/dashboard/recruiting-board/board?session=abc",
    );
    expect(sanitizeReturnPath("/football")).toBe("/football");
    expect(sanitizeReturnPath("/opportunity-scan")).toBe("/opportunity-scan");
  });

  it("rejects external, protocol-relative, and javascript URLs", () => {
    expect(sanitizeReturnPath("https://evil.example/phish")).toBeNull();
    expect(sanitizeReturnPath("//evil.example/phish")).toBeNull();
    expect(sanitizeReturnPath("javascript:alert(1)")).toBeNull();
    expect(sanitizeReturnPath("http://localhost/dashboard")).toBeNull();
    expect(sanitizeReturnPath("/\\evil")).toBeNull();
    expect(sanitizeReturnPath("/dashboard/../../../etc/passwd")).toBeNull();
  });

  it("rejects operator and non-athlete destinations", () => {
    expect(sanitizeReturnPath("/dashboard/demo")).toBeNull();
    expect(sanitizeReturnPath("/dashboard/pilot-proof")).toBeNull();
    expect(sanitizeReturnPath("/founder/demand-crm")).toBeNull();
    expect(sanitizeReturnPath("/api/auth/check")).toBeNull();
    expect(sanitizeReturnPath("/investors")).toBeNull();
  });

  it("prioritizes pending Save Board, then requested route, then dashboard", () => {
    expect(
      resolvePostAuthRedirect({
        hasPendingSaveBoard: true,
        pendingSaveBoardPath: "/football",
        requestedPath: "/dashboard/profile",
      }),
    ).toBe("/football");

    expect(
      resolvePostAuthRedirect({
        requestedPath: "/dashboard/journey",
      }),
    ).toBe("/dashboard/journey");

    expect(resolvePostAuthRedirect({})).toBe(DEFAULT_POST_AUTH_PATH);
    expect(resolvePostAuthRedirect({ requestedPath: "https://evil.test" })).toBe(
      DEFAULT_POST_AUTH_PATH,
    );
  });

  it("builds auth entry hrefs with validated redirect", () => {
    expect(buildAuthEntryHref("sign-up", "/football")).toBe(
      "/sign-up?redirect=%2Ffootball",
    );
    expect(buildAuthEntryHref("sign-in", "https://evil.test")).toBe("/sign-in");
    expect(buildAuthEntryHref("sign-up", "/dashboard")).toBe("/sign-up");
  });

  it("reads redirect search params", () => {
    const params = new URLSearchParams(
      "redirect=%2Fdashboard%2Fsetup&returnTo=%2Ffootball",
    );
    expect(readRedirectSearchParam(params)).toBe("/dashboard/setup");
  });
});
