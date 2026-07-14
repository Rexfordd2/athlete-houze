import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { evaluateAgeGate } from "./age-gate";
import {
  createDataSubjectRequest,
  recordConsentEvent,
  resetPrivacyStoreForTests,
  scrubPrivacyNotes,
} from "./server";
import {
  checkRateLimit,
  resetRateLimitBucketsForTests,
} from "@/lib/security/rate-limit";
import { isPassportShareSafe } from "@/lib/athlete-graph/passport-allowlist";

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
  });

  it("records consent without claiming legal compliance", () => {
    const row = recordConsentEvent({
      source: "football_save",
      sessionId: "sess-1",
      youthPath: true,
      guardianAcknowledged: true,
      ageGate: "thirteen_plus",
    });
    expect(row.id).toBeTruthy();
    expect(row.policyVersion).toBe("placeholder-v1");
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

  it("support-team revoke engine remains documented", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/support-team/engine.ts"),
      "utf8",
    );
    expect(source).toContain("revokeLink");
    expect(source).toContain("changeLinkRole");
  });
});
