import { describe, expect, it } from "vitest";
import { LEGAL_CONFIGURATION_ERROR_CODE } from "./legal-configuration-error";
import {
  PLACEHOLDER_PRIVACY_VERSION,
  PLACEHOLDER_TERMS_VERSION,
  TEST_CONFIGURED_LEGAL_ENV,
  TEST_POLICY_CONTENT_HASH,
  isPlaceholderPolicyVersion,
  readPolicyConfiguration,
  toLegalConfigurationHealthView,
} from "./policy-configuration";

describe("readPolicyConfiguration", () => {
  it("returns ready configuration with document type, URL, version, date, and hash", () => {
    const config = readPolicyConfiguration({
      ...TEST_CONFIGURED_LEGAL_ENV,
      SITE_URL: "https://athletehouze.com",
    });
    expect(config.ready).toBe(true);
    if (!config.ready) return;
    expect(config.privacy).toMatchObject({
      documentType: "privacy",
      publicUrl: "https://athletehouze.com/privacy",
      version: "privacy-2026-07-14",
      effectiveDate: "2026-08-10T00:00:00.000Z",
      contentHash: TEST_POLICY_CONTENT_HASH,
    });
    expect(config.terms).toMatchObject({
      documentType: "terms",
      publicUrl: "https://athletehouze.com/terms",
      version: "terms-2026-07-14",
      effectiveDate: "2026-08-10T00:00:00.000Z",
      contentHash: TEST_POLICY_CONTENT_HASH,
    });
  });

  it("never marks placeholder versions as approved", () => {
    expect(isPlaceholderPolicyVersion(PLACEHOLDER_PRIVACY_VERSION)).toBe(true);
    expect(isPlaceholderPolicyVersion(PLACEHOLDER_TERMS_VERSION)).toBe(true);
    const config = readPolicyConfiguration({
      ...TEST_CONFIGURED_LEGAL_ENV,
      LEGAL_PRIVACY_VERSION: PLACEHOLDER_PRIVACY_VERSION,
      LEGAL_TERMS_VERSION: PLACEHOLDER_TERMS_VERSION,
    });
    expect(config.ready).toBe(false);
    if (config.ready) return;
    expect(config.code).toBe(LEGAL_CONFIGURATION_ERROR_CODE);
    expect(config.reasonCodes).toContain("legal_placeholder_rejected");
  });

  it("fails closed with typed LEGAL_CONFIGURATION_ERROR when hashes are missing", () => {
    const config = readPolicyConfiguration({
      NODE_ENV: "production",
      LEGAL_PRIVACY_VERSION: "privacy-2026-07-14",
      LEGAL_TERMS_VERSION: "terms-2026-07-14",
      LEGAL_APPROVED_AT: "2026-07-14T12:00:00.000Z",
      LEGAL_APPROVED_BY: "ops@example.com",
    });
    expect(config.ready).toBe(false);
    if (config.ready) return;
    expect(config.code).toBe(LEGAL_CONFIGURATION_ERROR_CODE);
    expect(config.missing).toContain("LEGAL_PRIVACY_CONTENT_HASH");
    expect(config.missing).toContain("LEGAL_TERMS_CONTENT_HASH");
  });
});

describe("toLegalConfigurationHealthView", () => {
  it("exposes readiness booleans and reason codes without secrets or placeholder versions", () => {
    const view = toLegalConfigurationHealthView({ NODE_ENV: "production" });
    expect(view.ready).toBe(false);
    expect(view.privateOnboardingAllowed).toBe(false);
    expect(view.reasonCodes.length).toBeGreaterThan(0);
    expect(JSON.stringify(view)).not.toContain(PLACEHOLDER_PRIVACY_VERSION);
    expect(JSON.stringify(view)).not.toContain(PLACEHOLDER_TERMS_VERSION);
    expect(JSON.stringify(view)).not.toMatch(/ops@example\.com/);
    expect(JSON.stringify(view)).not.toMatch(/sk_/);
  });

  it("reports ready without leaking approval contact", () => {
    const view = toLegalConfigurationHealthView(TEST_CONFIGURED_LEGAL_ENV);
    expect(view).toEqual({
      ready: true,
      privateOnboardingAllowed: true,
      reasonCodes: [],
      missing: [],
    });
  });
});
