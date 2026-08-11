import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assertPrivateOnboardingLegalReady,
  PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE,
  PrivateOnboardingLegalBlockedError,
} from "./legal-documents";
import {
  buildLegalOnboardingStatusResult,
  deriveSaveBoardLegalUiState,
  type SaveBoardFormLegalInput,
} from "./legal-onboarding-status";
import { getLegalOnboardingStatusAction } from "@/app/actions/legal-status-action";

const completeForm: SaveBoardFormLegalInput = {
  ageGate: "thirteen_plus",
  termsAcknowledged: true,
  privacyNoticeAcknowledged: true,
  youthPath: false,
  guardianAcknowledged: false,
  unlockAcknowledged: true,
  noMassOutreachAcknowledged: true,
  isSignedIn: true,
  isAuthLoaded: true,
};

describe("claim / legal gate", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("claim action legal gate blocks when documents are not ready in production", () => {
    expect(() =>
      assertPrivateOnboardingLegalReady({ NODE_ENV: "production" }),
    ).toThrow(PrivateOnboardingLegalBlockedError);
    expect(() =>
      assertPrivateOnboardingLegalReady({ NODE_ENV: "production" }),
    ).toThrow(PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE);
  });

  it("non-ready legal status keeps canSubmitClaim false", () => {
    const status = buildLegalOnboardingStatusResult({ NODE_ENV: "production" });
    const ui = deriveSaveBoardLegalUiState(status, completeForm);
    expect(ui.canSubmitClaim).toBe(false);
    expect(ui.phase).toBe("action_required");
  });

  it("getLegalOnboardingStatusAction always resolves a serializable statusLoaded result", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LEGAL_PRIVACY_VERSION", "privacy-2026-07-14");
    vi.stubEnv("LEGAL_TERMS_VERSION", "terms-2026-07-14");
    vi.stubEnv("LEGAL_APPROVED_AT", "2026-07-14T12:00:00.000Z");
    vi.stubEnv("LEGAL_APPROVED_BY", "ops@example.com");

    const result = await getLegalOnboardingStatusAction();
    expect(result.statusLoaded).toBe(true);
    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
    expect(result.state).toBe("ready");
  });

  it("getLegalOnboardingStatusAction fails closed when production legal env is absent", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LEGAL_PRIVACY_VERSION", "");
    vi.stubEnv("LEGAL_TERMS_VERSION", "");
    vi.stubEnv("LEGAL_APPROVED_AT", "");
    vi.stubEnv("LEGAL_APPROVED_BY", "");

    const result = await getLegalOnboardingStatusAction();
    expect(result.statusLoaded).toBe(true);
    expect(result.state).toBe("action_required");
    if (result.state === "action_required") {
      expect(result.privateOnboardingAllowed).toBe(false);
      expect(result.ok).toBe(true);
    }
  });

  it("existing completed legal status remains durable after refresh-equivalent rebuild", () => {
    const first = buildLegalOnboardingStatusResult({
      NODE_ENV: "production",
      LEGAL_PRIVACY_VERSION: "privacy-2026-07-14",
      LEGAL_TERMS_VERSION: "terms-2026-07-14",
      LEGAL_APPROVED_AT: "2026-07-14T12:00:00.000Z",
      LEGAL_APPROVED_BY: "ops@example.com",
    });
    const second = buildLegalOnboardingStatusResult({
      NODE_ENV: "production",
      LEGAL_PRIVACY_VERSION: "privacy-2026-07-14",
      LEGAL_TERMS_VERSION: "terms-2026-07-14",
      LEGAL_APPROVED_AT: "2026-07-14T12:00:00.000Z",
      LEGAL_APPROVED_BY: "ops@example.com",
    });
    expect(first).toEqual(second);
    expect(first.state).toBe("ready");
  });
});
