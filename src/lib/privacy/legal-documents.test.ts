import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assertPrivateOnboardingLegalReady,
  evaluatePrivateProfileSaveLegalGate,
  getCurrentLegalDocumentVersions,
  hasCurrentLegalAcknowledgement,
  isPrivateOnboardingLegalAllowed,
  PLACEHOLDER_PRIVACY_VERSION,
  PLACEHOLDER_TERMS_VERSION,
  PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE,
  PrivateOnboardingLegalBlockedError,
  readLegalDocumentsStatus,
  toPublicLegalDocumentsView,
} from "./legal-documents";
import { LEGAL_CONFIGURATION_ERROR_CODE } from "./legal-configuration-error";
import { TEST_CONFIGURED_LEGAL_ENV } from "./policy-configuration";

const CONFIGURED_ENV = TEST_CONFIGURED_LEGAL_ENV;

describe("legal documents readiness", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("treats missing production legal configuration as pending review", () => {
    const status = readLegalDocumentsStatus({
      NODE_ENV: "production",
    });
    expect(status.ready).toBe(false);
    expect(status.mode).toBe("pending_legal_review");
    if (!status.ready) {
      expect(status.missing).toContain("LEGAL_PRIVACY_VERSION");
      expect(status.missing).toContain("LEGAL_TERMS_VERSION");
      expect(status.missing).toContain("LEGAL_APPROVED_AT");
      expect(status.missing).toContain("LEGAL_APPROVED_BY");
      expect(status.missing).toContain("LEGAL_APPROVAL_BASIS");
    }
    expect(status.privacyVersion).toBe("");
    expect(status.termsVersion).toBe("");
    if (!status.ready) {
      expect(status.code).toBe(LEGAL_CONFIGURATION_ERROR_CODE);
    }
  });

  it("rejects placeholder LEGAL_* values as configured", () => {
    const status = readLegalDocumentsStatus({
      NODE_ENV: "production",
      LEGAL_PRIVACY_VERSION: PLACEHOLDER_PRIVACY_VERSION,
      LEGAL_TERMS_VERSION: PLACEHOLDER_TERMS_VERSION,
      LEGAL_APPROVED_AT: "2026-07-14T12:00:00.000Z",
      LEGAL_APPROVED_BY: "ops@example.com",
    });
    expect(status.ready).toBe(false);
    expect(status.mode).toBe("pending_legal_review");
  });

  it("reads configured legal documents", () => {
    const status = readLegalDocumentsStatus(CONFIGURED_ENV);
    expect(status.ready).toBe(true);
    if (status.ready) {
      expect(status.privacyVersion).toBe("privacy-2026-07-14");
      expect(status.termsVersion).toBe("terms-2026-07-14");
      expect(status.approvedAt).toBe("2026-07-14T12:00:00.000Z");
    }
  });

  it("fails closed for private onboarding when production config is missing", () => {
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

  it("allows private onboarding in non-production without LEGAL_* config", () => {
    expect(
      isPrivateOnboardingLegalAllowed({ NODE_ENV: "development" }),
    ).toBe(true);
    const status = assertPrivateOnboardingLegalReady({
      NODE_ENV: "development",
    });
    expect(status.mode).toBe("pending_legal_review");
  });

  it("allows private onboarding when legal documents are configured in production", () => {
    expect(isPrivateOnboardingLegalAllowed(CONFIGURED_ENV)).toBe(true);
    expect(assertPrivateOnboardingLegalReady(CONFIGURED_ENV).ready).toBe(true);
  });

  it("requires matching privacy and terms version acknowledgement", () => {
    expect(
      hasCurrentLegalAcknowledgement({
        acknowledgedPrivacyVersion: "privacy-2026-07-14",
        acknowledgedTermsVersion: "terms-2026-07-14",
        currentPrivacyVersion: "privacy-2026-07-14",
        currentTermsVersion: "terms-2026-07-14",
      }),
    ).toBe(true);

    expect(
      hasCurrentLegalAcknowledgement({
        acknowledgedPrivacyVersion: "privacy-old",
        acknowledgedTermsVersion: "terms-2026-07-14",
        currentPrivacyVersion: "privacy-2026-07-14",
        currentTermsVersion: "terms-2026-07-14",
      }),
    ).toBe(false);
  });

  it("requires renewed acknowledgement when a policy version changes", () => {
    const configured = readLegalDocumentsStatus(CONFIGURED_ENV);
    const gate = evaluatePrivateProfileSaveLegalGate({
      unlockAcknowledged: true,
      youthPath: false,
      guardianAcknowledged: false,
      termsAcknowledged: true,
      privacyNoticeAcknowledged: true,
      acknowledgedPrivacyVersion: "privacy-old",
      acknowledgedTermsVersion: "terms-2026-07-14",
      legalStatus: configured,
      isProduction: true,
    });
    expect(gate.ok).toBe(false);
    if (!gate.ok) {
      expect(gate.reason).toMatch(/versions changed/i);
    }
  });

  it("blocks private save in production when documents are unapproved", () => {
    const pending = readLegalDocumentsStatus({ NODE_ENV: "production" });
    const gate = evaluatePrivateProfileSaveLegalGate({
      unlockAcknowledged: true,
      youthPath: false,
      guardianAcknowledged: false,
      termsAcknowledged: true,
      privacyNoticeAcknowledged: true,
      acknowledgedPrivacyVersion: PLACEHOLDER_PRIVACY_VERSION,
      acknowledgedTermsVersion: PLACEHOLDER_TERMS_VERSION,
      legalStatus: pending,
      isProduction: true,
    });
    expect(gate.ok).toBe(false);
    if (!gate.ok) {
      expect(gate.reason).toBe(PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE);
    }
  });

  it("requires guardian acknowledgement on youth paths", () => {
    const configured = readLegalDocumentsStatus(CONFIGURED_ENV);
    const gate = evaluatePrivateProfileSaveLegalGate({
      unlockAcknowledged: true,
      youthPath: true,
      guardianAcknowledged: false,
      termsAcknowledged: true,
      privacyNoticeAcknowledged: true,
      acknowledgedPrivacyVersion: "privacy-2026-07-14",
      acknowledgedTermsVersion: "terms-2026-07-14",
      legalStatus: configured,
      isProduction: true,
    });
    expect(gate.ok).toBe(false);
    if (!gate.ok) {
      expect(gate.reason).toMatch(/guardian/i);
    }
  });

  it("exposes public view without approval marketing language", () => {
    const view = toPublicLegalDocumentsView(
      readLegalDocumentsStatus({ NODE_ENV: "development" }),
    );
    expect(view.pendingLegalReview).toBe(true);
    expect(view.message).toMatch(/operator-approved policy documents/i);
    expect(view.message.toLowerCase()).not.toMatch(/pending legal review/);
    expect(JSON.stringify(view).toLowerCase()).not.toMatch(
      /legally approved|compliant|coppa/,
    );

    const configuredView = toPublicLegalDocumentsView(
      readLegalDocumentsStatus(CONFIGURED_ENV),
    );
    expect(configuredView.pendingLegalReview).toBe(false);
    expect(configuredView.message).toMatch(/Privacy and Terms/i);
    expect(configuredView.message.toLowerCase()).not.toMatch(/operator configuration/);
    expect(configuredView.message.toLowerCase()).not.toMatch(
      /legally approved|compliant/,
    );
  });

  it("returns current versions from env helpers", () => {
    const versions = getCurrentLegalDocumentVersions(CONFIGURED_ENV);
    expect(versions).toEqual({
      privacyVersion: "privacy-2026-07-14",
      termsVersion: "terms-2026-07-14",
      mode: "configured",
    });
  });
});
