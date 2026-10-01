import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  assertPrivateOnboardingLegalReady,
  isPrivateOnboardingLegalAllowed,
  PrivateOnboardingLegalBlockedError,
  PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE,
} from "@/lib/privacy/legal-documents";
import { isBlockedOutreachUrl } from "@/lib/recruiting-board/safety-gates";

describe("private-beta legal and outreach defaults", () => {
  it("private athlete saving cannot persist by default in production", () => {
    expect(
      isPrivateOnboardingLegalAllowed({ NODE_ENV: "production" }),
    ).toBe(false);
    expect(() =>
      assertPrivateOnboardingLegalReady({ NODE_ENV: "production" }),
    ).toThrow(PrivateOnboardingLegalBlockedError);
    expect(() =>
      assertPrivateOnboardingLegalReady({ NODE_ENV: "production" }),
    ).toThrow(PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE);
  });

  it("automated outreach URL schemes remain blocked", () => {
    expect(isBlockedOutreachUrl("mailto:coach@school.edu")).toBe(true);
    expect(isBlockedOutreachUrl("sms:+15551234567")).toBe(true);
    expect(isBlockedOutreachUrl("tel:+15551234567")).toBe(true);
    expect(isBlockedOutreachUrl("https://example.edu/football/recruits")).toBe(
      false,
    );
  });

  it("message studio remains copy-only with no auto-send path", () => {
    const composer = readFileSync(
      path.join(
        process.cwd(),
        "src/components/recruiting-board/message-studio/MessageComposer.tsx",
      ),
      "utf8",
    );
    expect(composer).toMatch(/Copy final message/);
    expect(composer).not.toMatch(/Send email|Auto-send|Connect Gmail/i);
  });
});
