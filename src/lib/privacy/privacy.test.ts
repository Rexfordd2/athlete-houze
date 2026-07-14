import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { evaluateAgeGate } from "./age-gate";
import {
  createDataSubjectRequest,
  findLatestConsentForSession,
  listConsentRecordsForTests,
  recordConsentEvent,
  resetPrivacyStoreForTests,
  scrubPrivacyNotes,
} from "./server";
import {
  checkRateLimit,
  resetRateLimitBucketsForTests,
} from "@/lib/security/rate-limit";
import { isPassportShareSafe } from "@/lib/athlete-graph/passport-allowlist";
import { canSaveFootballBoard } from "@/lib/football-lead-magnet/anonymous-store";
import {
  PLACEHOLDER_PRIVACY_VERSION,
  PLACEHOLDER_TERMS_VERSION,
  PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE,
  readLegalDocumentsStatus,
} from "./legal-documents";

describe("privacy age gate", () => {
  it("blocks under-thirteen", () => {
    const result = evaluateAgeGate("under_thirteen");
    expect(result.ok).toBe(false);
  });

  it("allows thirteen_plus", () => {
    expect(evaluateAgeGate("thirteen_plus").ok).toBe(true);
  });
});

describe("privacy store", () => {
  afterEach(() => {
    resetPrivacyStoreForTests();
    vi.unstubAllEnvs();
  });

  it("records consent with privacy and terms versions and timestamp", () => {
    const row = recordConsentEvent({
      source: "football_save",
      sessionId: "sess-1",
      youthPath: true,
      guardianAcknowledged: true,
      ageGate: "thirteen_plus",
    });
    expect(row.id).toBeTruthy();
    expect(row.policyVersion).toBe(PLACEHOLDER_PRIVACY_VERSION);
    expect(row.termsVersion).toBe(PLACEHOLDER_TERMS_VERSION);
    expect(row.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(row.metadata.acknowledgedAt).toBe(row.createdAt);
    expect(JSON.stringify(row).toLowerCase()).not.toMatch(
      /legally approved|compliant|coppa compliance/,
    );
  });

  it("stores configured policy versions on consent durability", () => {
    vi.stubEnv("LEGAL_PRIVACY_VERSION", "privacy-2026-07-14");
    vi.stubEnv("LEGAL_TERMS_VERSION", "terms-2026-07-14");
    vi.stubEnv("LEGAL_APPROVED_AT", "2026-07-14T12:00:00.000Z");
    vi.stubEnv("LEGAL_APPROVED_BY", "ops@example.com");

    const row = recordConsentEvent({
      source: "football_save",
      sessionId: "sess-durable",
      youthPath: false,
      guardianAcknowledged: false,
      ageGate: "thirteen_plus",
    });

    expect(row.policyVersion).toBe("privacy-2026-07-14");
    expect(row.termsVersion).toBe("terms-2026-07-14");

    const latest = findLatestConsentForSession("sess-durable", "football_save");
    expect(latest?.id).toBe(row.id);
    expect(latest?.policyVersion).toBe("privacy-2026-07-14");
    expect(listConsentRecordsForTests().length).toBeGreaterThanOrEqual(1);
  });

  it("queues dsar requests as operator-reviewed only", () => {
    const row = createDataSubjectRequest({
      requestType: "delete",
      contactEmail: "parent@example.com",
      notes: "Please remove my kid 555-123-4567 and kid@x.com",
    });
    expect(row.status).toBe("received");
    expect(row.metadata.autoFulfill).toBe(false);
    expect(row.notes).not.toMatch(/555/);
    expect(row.notes).not.toMatch(/@/);
  });

  it("scrubs emails and phones from notes", () => {
    expect(scrubPrivacyNotes("call 555-111-2222 or a@b.com")).toBe(
      "call [phone] or [email]",
    );
  });
});

describe("private save legal gates via football board", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("blocks private save when production documents are unapproved", () => {
    const pending = readLegalDocumentsStatus({ NODE_ENV: "production" });
    const gate = canSaveFootballBoard({
      unlockAcknowledged: true,
      youthPath: false,
      guardianAcknowledged: false,
      ageGate: "thirteen_plus",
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

  it("allows anonymous-preview posture without durable save acknowledgements", () => {
    // Anonymous preview does not call canSaveFootballBoard; durable save does.
    // Missing legal ack must not save.
    const configured = readLegalDocumentsStatus({
      NODE_ENV: "production",
      LEGAL_PRIVACY_VERSION: "privacy-2026-07-14",
      LEGAL_TERMS_VERSION: "terms-2026-07-14",
      LEGAL_APPROVED_AT: "2026-07-14T12:00:00.000Z",
      LEGAL_APPROVED_BY: "ops@example.com",
    });
    const gate = canSaveFootballBoard({
      unlockAcknowledged: true,
      youthPath: false,
      guardianAcknowledged: false,
      ageGate: "thirteen_plus",
      termsAcknowledged: false,
      privacyNoticeAcknowledged: false,
      legalStatus: configured,
      isProduction: true,
    });
    expect(gate.ok).toBe(false);
  });

  it("requires renewed acknowledgement after version change", () => {
    const configured = readLegalDocumentsStatus({
      NODE_ENV: "production",
      LEGAL_PRIVACY_VERSION: "privacy-2026-07-14",
      LEGAL_TERMS_VERSION: "terms-2026-07-14",
      LEGAL_APPROVED_AT: "2026-07-14T12:00:00.000Z",
      LEGAL_APPROVED_BY: "ops@example.com",
    });
    const gate = canSaveFootballBoard({
      unlockAcknowledged: true,
      youthPath: true,
      guardianAcknowledged: true,
      ageGate: "thirteen_plus",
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

  it("allows configured legal documents with guardian ack on youth path", () => {
    const configured = readLegalDocumentsStatus({
      NODE_ENV: "production",
      LEGAL_PRIVACY_VERSION: "privacy-2026-07-14",
      LEGAL_TERMS_VERSION: "terms-2026-07-14",
      LEGAL_APPROVED_AT: "2026-07-14T12:00:00.000Z",
      LEGAL_APPROVED_BY: "ops@example.com",
    });
    const gate = canSaveFootballBoard({
      unlockAcknowledged: true,
      youthPath: true,
      guardianAcknowledged: true,
      ageGate: "thirteen_plus",
      termsAcknowledged: true,
      privacyNoticeAcknowledged: true,
      acknowledgedPrivacyVersion: "privacy-2026-07-14",
      acknowledgedTermsVersion: "terms-2026-07-14",
      legalStatus: configured,
      isProduction: true,
    });
    expect(gate.ok).toBe(true);
  });
});

describe("rate limit", () => {
  afterEach(() => {
    resetRateLimitBucketsForTests();
  });

  it("allows then blocks after limit", () => {
    const key = "test:limit";
    expect(checkRateLimit(key, { limit: 2, windowMs: 60_000 }).ok).toBe(true);
    expect(checkRateLimit(key, { limit: 2, windowMs: 60_000 }).ok).toBe(true);
    expect(checkRateLimit(key, { limit: 2, windowMs: 60_000 }).ok).toBe(false);
  });
});

describe("passport allowlist still restrictive", () => {
  it("rejects non share-safe rows", () => {
    expect(
      isPassportShareSafe({
        archivedAt: null,
        visibility: "athlete_private",
        approvalStatus: "approved",
      }),
    ).toBe(false);
    expect(
      isPassportShareSafe({
        archivedAt: null,
        visibility: "share_safe_passport",
        approvalStatus: "approved",
      }),
    ).toBe(true);
  });
});

describe("security posture source checks", () => {
  it("does not invent auth cookies in security helpers", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/security/rate-limit.ts"),
      "utf8",
    );
    expect(source).toContain("Cookie-less");
    expect(source).not.toMatch(/setCookie|httpOnly|sameSite/i);
  });

  it("operator pages require soft gate", () => {
    const founder = readFileSync(
      path.join(process.cwd(), "src/app/founder/demand-crm/page.tsx"),
      "utf8",
    );
    expect(founder).toContain("requireOperatorUiPage");
  });

  it("opportunity graph CTA uses opaque labels", () => {
    const source = readFileSync(
      path.join(
        process.cwd(),
        "src/lib/athlete-houze/football-opportunity-graph.ts",
      ),
      "utf8",
    );
    expect(source).not.toContain(
      "tools/football-contact-engine/outputs/contact_lake_all_contacts.csv",
    );
    expect(source).toContain("Operator contact lake export");
  });

  it("privacy and terms pages label pending legal review when unconfigured", () => {
    const privacy = readFileSync(
      path.join(process.cwd(), "src/app/privacy/page.tsx"),
      "utf8",
    );
    const terms = readFileSync(
      path.join(process.cwd(), "src/app/terms/page.tsx"),
      "utf8",
    );
    expect(privacy).toMatch(/pending legal review/i);
    expect(terms).toMatch(/pending legal review/i);
    expect(privacy).not.toMatch(/legally approved|COPPA compliant/i);
    expect(terms).not.toMatch(/legally approved|COPPA compliant/i);
    expect(privacy).not.toContain("docs/LEGAL_REVIEW_QUEUE.md");
  });

  it("support-team revoke engine remains documented", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/support-team/engine.ts"),
      "utf8",
    );
    expect(source).toContain("revokeLink");
    expect(source).toContain("changeLinkRole");
  });
});
