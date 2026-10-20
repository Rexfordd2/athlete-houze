import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  authenticateAppReportRequest,
  assertSourceScopeMatchesPayload,
  buildSourceConnectivity,
  buildPassportFromReports,
  completeNilRosterConnect,
  currentNilOpportunityReport,
  forceNilOpportunityConsent,
  isNilCanaryReport,
  nilOpportunityRevisionIdentity,
  NIL_ROSTER_PAIRING_CODE_RE,
  publicSafeNilSummary,
  sanitizeNilRosterPayload,
  validateAppReport,
  nilOpportunityFixture,
  resolveAthleteIdentity,
} from "@/lib/intelligence-spine";
import type { AppReportRow } from "@/db/schema";
import type { DbExecutor } from "@/db/client";
import { buildNilRosterOpportunityReport } from "../../../integrations/nil-roster-reporter/report-to-houze";

const ATHLETE = "00000000-0000-4000-8000-000000000001";
const NIL_USER = "11111111-1111-4111-8111-111111111111";
const OTHER_NIL_USER = "22222222-2222-4222-8222-222222222222";

function asRow(
  input: ReturnType<typeof nilOpportunityFixture>,
  overrides?: Partial<AppReportRow>,
): AppReportRow {
  return {
    id: overrides?.id ?? "r0000000-0000-4000-8000-000000000001",
    schemaVersion: input.schemaVersion,
    eventId: input.eventId,
    eventType: input.eventType,
    sourceApp: input.sourceApp,
    sourceEnvironment: input.sourceEnvironment,
    externalAthleteId: input.externalAthleteId,
    athleteId: overrides?.athleteId ?? ATHLETE,
    identityStatus: overrides?.identityStatus ?? "linked",
    occurredAt: new Date(input.occurredAt),
    reportedAt: new Date(input.reportedAt),
    idempotencyKey: input.idempotencyKey,
    payload: input.payload as Record<string, unknown>,
    units: input.units,
    provenance: input.provenance as Record<string, unknown>,
    confidence: input.confidence as Record<string, unknown>,
    consent: input.consent as Record<string, unknown>,
    rawBodyHash: "abc",
    processingStatus: "accepted",
    createdAt: new Date(),
    ...overrides,
  };
}

describe("NIL Roster privacy", () => {
  it("strips deal amounts, contracts, and business contacts before projection", () => {
    const cleaned = sanitizeNilRosterPayload({
      title: "Local brand",
      summary: "Interest recorded",
      metrics: {
        status: "pitched",
        category: "local_brand_deal",
        dealAmount: 12500,
        compensation: 4000,
      },
      attributes: {
        contract: "private.pdf",
        businessContacts: [{ email: "brand@example.com", phone: "555-0100" }],
        sourceRevision: "rev-2",
      },
    });
    const serialized = JSON.stringify(cleaned);
    expect(serialized).not.toMatch(/12500|4000|private\.pdf|brand@example|555-0100/i);
    expect(cleaned.attributes).toMatchObject({
      notAthleticMerit: true,
      notGuaranteedEarnings: true,
      sourceRevision: "rev-2",
    });
    expect(publicSafeNilSummary(cleaned)).toMatch(/not athletic merit/i);
    expect(publicSafeNilSummary(cleaned)).toMatch(/not guaranteed earnings/i);
  });

  it("keeps canary consent on support_team and production on restricted", () => {
    expect(forceNilOpportunityConsent({ enrollmentKind: "canary" }).sharingScope).toBe(
      "support_team",
    );
    expect(
      forceNilOpportunityConsent({ enrollmentKind: "production" }).sharingScope,
    ).toBe("restricted");
  });

  it("does not treat canary identifiers as production enrollment", () => {
    expect(
      isNilCanaryReport({
        externalAthleteId: "nil-canary-0001",
        payload: { attributes: { synthetic_test_data: true } },
      }),
    ).toBe(true);
    expect(
      isNilCanaryReport({
        externalAthleteId: NIL_USER,
        payload: { attributes: { synthetic_test_data: false } },
      }),
    ).toBe(false);
  });
});

describe("NIL opportunity revision identity", () => {
  it("deduplicates retries of the same revision and keeps A→B→A distinct", () => {
    const record = "opportunity-owned-0001";
    const firstA = nilOpportunityRevisionIdentity({
      sourceRecordId: record,
      status: "idea",
      category: "local_brand_deal",
      sourceRevision: "2026-09-01T10:00:00.000Z:idea",
    });
    const retryA = nilOpportunityRevisionIdentity({
      sourceRecordId: record,
      status: "idea",
      category: "local_brand_deal",
      sourceRevision: "2026-09-01T10:00:00.000Z:idea",
    });
    const toB = nilOpportunityRevisionIdentity({
      sourceRecordId: record,
      status: "pitched",
      category: "local_brand_deal",
      sourceRevision: "2026-09-02T10:00:00.000Z:pitched",
    });
    const returnA = nilOpportunityRevisionIdentity({
      sourceRecordId: record,
      status: "idea",
      category: "local_brand_deal",
      sourceRevision: "2026-09-03T10:00:00.000Z:idea",
    });
    expect(firstA).toBe(retryA);
    expect(firstA).not.toBe(toB);
    expect(toB).not.toBe(returnA);
    expect(firstA).not.toBe(returnA);
  });

  it("uses occurredAt, not arrival order, for the current opportunity", () => {
    const older = asRow(
      nilOpportunityFixture({
        eventId: "nil-evt-opportunity-old",
        idempotencyKey: "nil:opportunity:001:rev-old",
        occurredAt: "2026-09-01T10:00:00.000Z",
        reportedAt: "2026-09-03T12:00:00.000Z",
        payload: {
          ...nilOpportunityFixture().payload,
          metrics: { status: "idea", category: "local_brand_deal" },
        },
      }),
      { id: "r-old" },
    );
    const newer = asRow(
      nilOpportunityFixture({
        eventId: "nil-evt-opportunity-new",
        idempotencyKey: "nil:opportunity:001:rev-new",
        occurredAt: "2026-09-02T10:00:00.000Z",
        reportedAt: "2026-09-02T10:00:01.000Z",
        payload: {
          ...nilOpportunityFixture().payload,
          metrics: { status: "pitched", category: "local_brand_deal" },
        },
      }),
      { id: "r-new" },
    );
    const current = currentNilOpportunityReport([older, newer]);
    expect(current?.eventId).toBe("nil-evt-opportunity-new");
    const passport = buildPassportFromReports({
      athleteId: ATHLETE,
      viewerRole: "athlete",
      reports: [older, newer],
    });
    const field = passport.fields.find((f) => f.key === "nil_readiness");
    expect(field && !field.restricted && String(field.value)).toMatch(/pitched/i);
    expect(field && !field.restricted && String(field.value)).not.toMatch(/12500|contract/i);
  });

  it("hides NIL commercial fields from recruiter and college-draft viewers", () => {
    const report = asRow(
      nilOpportunityFixture({
        payload: {
          title: "Deal",
          summary: "Local brand interest",
          metrics: { status: "launched", category: "local_brand_deal" },
        },
      }),
    );
    const recruiter = buildPassportFromReports({
      athleteId: ATHLETE,
      viewerRole: "recruiter",
      reports: [report],
    });
    const field = recruiter.fields.find((f) => f.key === "nil_readiness");
    expect(field?.restricted).toBe(true);
  });
});

describe("NIL Roster reporter revision keys", () => {
  it("keeps retries identical and A→B→A distinct on the sender", () => {
    const base = {
      externalAthleteId: NIL_USER,
      sourceRecordId: "opp-1",
      occurredAt: "2026-09-01T10:00:00.000Z",
      status: "idea",
      category: "local_brand_deal",
      sourceRevision: "2026-09-01T10:00:00.000Z:idea",
      enrollmentKind: "production" as const,
    };
    const first = buildNilRosterOpportunityReport(base);
    const retry = buildNilRosterOpportunityReport(base);
    const next = buildNilRosterOpportunityReport({
      ...base,
      status: "pitched",
      occurredAt: "2026-09-02T10:00:00.000Z",
      sourceRevision: "2026-09-02T10:00:00.000Z:pitched",
    });
    const returned = buildNilRosterOpportunityReport({
      ...base,
      status: "idea",
      occurredAt: "2026-09-03T10:00:00.000Z",
      sourceRevision: "2026-09-03T10:00:00.000Z:idea",
    });
    expect(first.idempotencyKey).toBe(retry.idempotencyKey);
    expect(first.eventId).toBe(retry.eventId);
    expect(first.idempotencyKey).not.toBe(next.idempotencyKey);
    expect(next.idempotencyKey).not.toBe(returned.idempotencyKey);
    expect(JSON.stringify(first)).not.toMatch(/dealAmount|contract|email|phone/i);
    expect(first.consentScope).toBe("restricted");
    expect(validateAppReport(first).ok).toBe(true);
  });
});

describe("NIL Roster auth scoping", () => {
  it("accepts shared HMAC without X-AH-Source so the synthetic canary still works", () => {
    const prevToken = process.env.APP_REPORT_TOKEN;
    const prevHmac = process.env.APP_REPORT_HMAC_SECRET;
    process.env.APP_REPORT_TOKEN = "shared-token-value-32chars-minimum!!";
    process.env.APP_REPORT_HMAC_SECRET = "shared-hmac-secret-32chars-minimum";
    const body = JSON.stringify(nilOpportunityFixture());
    const ts = Math.floor(Date.now() / 1000);
    const sig = `sha256=${createHmac("sha256", process.env.APP_REPORT_HMAC_SECRET)
      .update(`${ts}.`)
      .update(body)
      .digest("hex")}`;
    const result = authenticateAppReportRequest({
      authorizationHeader: null,
      signatureHeader: sig,
      timestampHeader: String(ts),
      rawBody: body,
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.sourceScope).toBe("shared");
    process.env.APP_REPORT_TOKEN = prevToken;
    process.env.APP_REPORT_HMAC_SECRET = prevHmac;
  });

  it("rejects X-AH-Source nil_roster used against a non-NIL payload", () => {
    expect(
      assertSourceScopeMatchesPayload({
        sourceScope: "nil_roster",
        payloadSourceApp: "vanta",
      }).ok,
    ).toBe(false);
    expect(
      assertSourceScopeMatchesPayload({
        sourceScope: "nil_roster",
        payloadSourceApp: "nil_roster",
      }).ok,
    ).toBe(true);
  });
});

describe("NIL Roster CONNECTED honesty", () => {
  it("does not mark Connected from canary-only reports", () => {
    const connectivity = buildSourceConnectivity({
      credentialsConfigured: true,
      nilRosterConfigured: true,
      sync: [
        {
          sourceApp: "nil_roster",
          reportCount: 2,
          lastSuccessAt: new Date().toISOString(),
          stale: false,
        },
      ],
      connections: [
        {
          sourceApp: "nil_roster",
          status: "linked",
          enrollmentKind: "canary",
          consentedAt: new Date().toISOString(),
          productionReportCount: 0,
          canaryReportCount: 2,
        },
      ],
    });
    expect(connectivity.find((c) => c.sourceApp === "nil_roster")?.status).toBe(
      "Not connected",
    );
    expect(connectivity.find((c) => c.sourceApp === "nil_roster")?.reason).toMatch(
      /canary/i,
    );
  });

  it("marks Connected only with consented production enrollment and production delivery", () => {
    const connectivity = buildSourceConnectivity({
      credentialsConfigured: true,
      nilRosterConfigured: true,
      sync: [
        {
          sourceApp: "nil_roster",
          reportCount: 1,
          lastSuccessAt: new Date().toISOString(),
          stale: false,
        },
      ],
      connections: [
        {
          sourceApp: "nil_roster",
          status: "connected",
          enrollmentKind: "production",
          consentedAt: new Date().toISOString(),
          productionReportCount: 1,
          canaryReportCount: 0,
        },
      ],
    });
    expect(connectivity.find((c) => c.sourceApp === "nil_roster")?.status).toBe(
      "Connected",
    );
  });

  it("counts a linked account's test deliveries as evidence without marking Connected", () => {
    const row = buildSourceConnectivity({
      credentialsConfigured: true,
      nilRosterConfigured: true,
      sync: [{ sourceApp: "nil_roster", reportCount: 2, lastSuccessAt: new Date().toISOString(), stale: false }],
      connections: [
        {
          sourceApp: "nil_roster",
          status: "linked",
          enrollmentKind: "production",
          consentedAt: new Date().toISOString(),
          productionReportCount: 0,
          canaryReportCount: 2,
        },
      ],
    }).find((c) => c.sourceApp === "nil_roster")!;
    expect(row.status).toBe("Not connected");
    expect(row.reportCount).toBe(2);
    expect(row.lastSuccessAt).not.toBeNull();
    expect(row.reason).toMatch(/^2 test deliveries received, latest \d{4}-\d{2}-\d{2}\./);
    expect(row.reason).toMatch(/linked with consent, but no production/);
  });

  it("stays Not connected for pending mapping, missing consent, and disconnect", () => {
    const pending = buildSourceConnectivity({
      credentialsConfigured: true,
      nilRosterConfigured: true,
      sync: [{ sourceApp: "nil_roster", reportCount: 0, lastSuccessAt: null, stale: true }],
      connections: [{ sourceApp: "nil_roster", status: "pending", enrollmentKind: "none" }],
    });
    expect(pending.find((c) => c.sourceApp === "nil_roster")?.status).toBe("Not connected");

    const linkedNoDelivery = buildSourceConnectivity({
      credentialsConfigured: true,
      nilRosterConfigured: true,
      sync: [{ sourceApp: "nil_roster", reportCount: 0, lastSuccessAt: null, stale: true }],
      connections: [
        {
          sourceApp: "nil_roster",
          status: "linked",
          enrollmentKind: "production",
          consentedAt: new Date().toISOString(),
          productionReportCount: 0,
        },
      ],
    });
    expect(linkedNoDelivery.find((c) => c.sourceApp === "nil_roster")?.status).toBe(
      "Not connected",
    );

    const disconnected = buildSourceConnectivity({
      credentialsConfigured: true,
      nilRosterConfigured: true,
      sync: [
        {
          sourceApp: "nil_roster",
          reportCount: 1,
          lastSuccessAt: new Date().toISOString(),
          stale: false,
        },
      ],
      connections: [
        {
          sourceApp: "nil_roster",
          status: "disconnected",
          enrollmentKind: "production",
          productionReportCount: 1,
        },
      ],
    });
    expect(disconnected.find((c) => c.sourceApp === "nil_roster")?.status).toBe(
      "Not connected",
    );
  });
});

describe("NIL Roster connect ownership", () => {
  it("issues AHNR-XXXX-XXXX pairing codes and rejects malformed codes", () => {
    expect(NIL_ROSTER_PAIRING_CODE_RE.test("AHNR-ABCD-EFGH")).toBe(true);
    expect(NIL_ROSTER_PAIRING_CODE_RE.test("AHNR-ABCDEFGH")).toBe(false);
    expect(NIL_ROSTER_PAIRING_CODE_RE.test("AHGS-ABCD-EFGH")).toBe(false);
  });
  it("rejects canary identifiers on the production enrollment path", async () => {
    const db = {} as DbExecutor;
    const canaryBlocked = await completeNilRosterConnect(db, {
      connectCode: "AHNR-TEST-CODE",
      externalAthleteId: "nil-canary-0001",
      backfillConsented: false,
    });
    expect(canaryBlocked.ok).toBe(false);
    if (!canaryBlocked.ok) expect(canaryBlocked.errorCode).toBe("CANARY_ID_NOT_ALLOWED");
  });

  it("does not attach opportunity updates after disconnect", async () => {
    const db = {
      select: () => {
        const chain = {
          from: () => chain,
          where: () => chain,
          limit: () =>
            Promise.resolve([
              {
                id: "id-1",
                athleteId: ATHLETE,
                status: "disconnected",
                externalAthleteId: NIL_USER,
              },
            ]),
        };
        return chain;
      },
    } as unknown as DbExecutor;
    const result = await resolveAthleteIdentity(db, {
      sourceApp: "nil_roster",
      externalAthleteId: NIL_USER,
      claimedAthleteId: ATHLETE,
    });
    expect(result.status).toBe("unresolved");
    if (result.status === "unresolved") expect(result.reason).toBe("disconnected");
  });

  it("treats a missing mapping as missing consent, not ownership", async () => {
    const db = {
      select: () => {
        const chain = {
          from: () => chain,
          where: () => chain,
          limit: () => Promise.resolve([]),
        };
        return chain;
      },
    } as unknown as DbExecutor;
    const result = await resolveAthleteIdentity(db, {
      sourceApp: "nil_roster",
      externalAthleteId: NIL_USER,
    });
    expect(result.status).toBe("unresolved");
    expect(result.athleteId).toBeNull();
  });

  it("does not treat a claimed Houze athleteId as ownership proof", async () => {
    let selectCalls = 0;
    const db = {
      select: () => {
        const chain = {
          from: () => chain,
          where: () => chain,
          limit: () => {
            selectCalls += 1;
            if (selectCalls === 1) return Promise.resolve([]);
            return Promise.resolve([{ id: ATHLETE }]);
          },
        };
        return chain;
      },
    } as unknown as DbExecutor;
    const claimed = await resolveAthleteIdentity(db, {
      sourceApp: "nil_roster",
      externalAthleteId: OTHER_NIL_USER,
      claimedAthleteId: ATHLETE,
    });
    expect(claimed.status).toBe("unresolved");
    expect(claimed.athleteId).toBeNull();
  });
});

describe("college drafts keep NIL commercial data out", () => {
  it("blocks financial and NIL commercial attribute keys", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync(
      "src/lib/recruiting-board/message-studio/approved-evidence.ts",
      "utf8",
    );
    expect(source).toContain("deal_amount");
    expect(source).toContain("nil_contract");
    expect(source).toContain("business_contact");
    expect(source).toContain('attributeKey.startsWith("nil_")');
  });
});
