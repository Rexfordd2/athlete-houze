import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildCommitmentKey,
  buildContactKey,
  buildMetricKey,
  buildOutreachDraftKey,
  buildPartnerKey,
} from "./normalize-contact-key";
import { toSafeGtmContact } from "./create-gtm-contact";
import { toSafeDiscoveryInterview } from "./record-customer-discovery-interview";
import { hasUnsafeGuaranteeLanguage, sanitizeOutreachLanguage } from "./sanitize-outreach-language";
import { buildRegistrationKey } from "@/lib/pilot-proof/register-athlete-for-assessment-event";

const migration0010Path = path.join(
  process.cwd(),
  "src/db/migrations/0010_sprint7_gtm_partner_pipeline.sql",
);

function chainSelect(rows: unknown[]) {
  return {
    from: vi.fn().mockReturnValue({
      where: vi.fn().mockReturnValue({
        limit: vi.fn().mockResolvedValue(rows),
        orderBy: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue(rows),
        }),
      }),
      orderBy: vi.fn().mockReturnValue({
        limit: vi.fn().mockResolvedValue(rows),
      }),
    }),
  };
}

describe("0010_sprint7_gtm_partner_pipeline migration", () => {
  it("creates GTM proof tables with metric_key unique and non-partial indexes", () => {
    const sql = readFileSync(migration0010Path, "utf8");
    expect(sql).toContain("gtm_contacts");
    expect(sql).toContain("customer_discovery_interviews");
    expect(sql).toContain("partner_pipeline_records");
    expect(sql).toContain("pilot_commitments");
    expect(sql).toContain("outreach_drafts");
    expect(sql).toContain("gtm_proof_metrics");
    expect(sql).toContain('"metric_key" text NOT NULL');
    expect(sql).toContain(
      'CONSTRAINT "gtm_proof_metrics_metric_key_unique" UNIQUE("metric_key")',
    );
    expect(sql).toContain(
      'CONSTRAINT "gtm_contacts_contact_key_unique" UNIQUE("contact_key")',
    );
    expect(sql).not.toMatch(/ON CONFLICT/i);
    expect(sql).not.toMatch(/WHERE\s+.*\s+IS\s+NOT\s+NULL/i);
    expect(sql).not.toContain("metric_date, cohort_id");
  });
});

describe("gtm proof schema exports", () => {
  it("exports GTM proof tables from schema index", async () => {
    const schema = await import("@/db/schema");
    expect(schema.gtmContacts).toBeDefined();
    expect(schema.customerDiscoveryInterviews).toBeDefined();
    expect(schema.partnerPipelineRecords).toBeDefined();
    expect(schema.pilotCommitments).toBeDefined();
    expect(schema.outreachDrafts).toBeDefined();
    expect(schema.gtmProofMetrics).toBeDefined();
  });

  it("metric_key is unique and non-null in schema", async () => {
    const { gtmProofMetrics } = await import("@/db/schema/gtm-proof");
    expect(gtmProofMetrics.metricKey.notNull).toBe(true);
    expect(gtmProofMetrics.metricKey.isUnique).toBe(true);
  });
});

describe("contact key normalization", () => {
  it("normalizes email for idempotent contactKey", () => {
    const keyA = buildContactKey({ email: " Parent@Email.com " });
    const keyB = buildContactKey({ email: "parent@email.com" });
    expect(keyA).toBe("email:parent@email.com");
    expect(keyA).toBe(keyB);
  });

  it("normalizes phone for idempotent contactKey", () => {
    const keyA = buildContactKey({ phone: "(555) 123-4567", displayName: "Test" });
    const keyB = buildContactKey({ phone: "5551234567", displayName: "Test" });
    expect(keyA).toBe("phone:5551234567");
    expect(keyA).toBe(keyB);
  });

  it("uses name + organization for contactKey fallback", () => {
    const keyA = buildContactKey({
      displayName: "Jane Doe",
      organizationName: "OC Elite",
    });
    const keyB = buildContactKey({
      displayName: "  jane   doe ",
      organizationName: " oc elite ",
    });
    expect(keyA).toBe("nameorg:jane doe:oc elite");
    expect(keyA).toBe(keyB);
  });

  it("rejects blank contact", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { createGtmContact } = await import("./create-gtm-contact");
    const { BlankGtmContactError } = await import("./types");
    await expect(
      createGtmContact({} as never, { contactType: "parent" }),
    ).rejects.toThrow(BlankGtmContactError);
    vi.unstubAllEnvs();
  });

  it("safe payload masks raw email/phone", () => {
    const safe = toSafeGtmContact({
      id: "c-1",
      contactKey: "email:secret@example.com",
      contactType: "parent",
      displayName: "Parent Name",
      organizationName: null,
      roleTitle: null,
      email: "secret@example.com",
      phone: "555-1234",
      location: null,
      source: "web",
      status: "new",
      relationshipStrength: null,
      notes: "private notes",
      metadata: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    expect(safe.displayName).toBe("Parent Name");
    expect(safe).not.toHaveProperty("email");
    expect(safe).not.toHaveProperty("phone");
    expect(safe).not.toHaveProperty("notes");
  });
});

describe("createGtmContact idempotency", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is idempotent by contactKey", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { createGtmContact } = await import("./create-gtm-contact");

    const existing = {
      id: "contact-1",
      contactKey: "email:parent@email.com",
      contactType: "parent" as const,
      displayName: "Parent",
      organizationName: null,
      roleTitle: null,
      email: "parent@email.com",
      phone: null,
      location: null,
      source: null,
      status: "new" as const,
      relationshipStrength: null,
      notes: null,
      metadata: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const insert = vi.fn();
    const db = {
      select: vi
        .fn()
        .mockReturnValueOnce(chainSelect([existing]))
        .mockReturnValue(chainSelect([existing])),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(undefined),
        }),
      }),
      insert,
    };

    const result = await createGtmContact(db as never, {
      contactType: "parent",
      displayName: "Parent Updated",
      email: "parent@email.com",
    });

    expect(result.created).toBe(false);
    expect(result.updated).toBe(true);
    expect(db.insert).not.toHaveBeenCalled();
  });
});

describe("customer discovery interviews", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is idempotent by interviewKey", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { recordCustomerDiscoveryInterview } = await import(
      "./record-customer-discovery-interview"
    );

    const existing = {
      id: "int-1",
      contactId: "c-1",
      interviewKey: "contact:c-1:parent:2026-06-15",
      segment: "parent" as const,
      status: "completed" as const,
      interviewDate: "2026-06-15",
      painScore: 4,
      willingnessToPayScore: 3,
      urgencyScore: null,
      trustScore: null,
      summary: "Test",
      keyPains: [],
      objections: [],
      requestedFeatures: [],
      quotedLanguage: "internal quote",
      followUpNeeded: false,
      metadata: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const insert = vi.fn();
    const db = {
      select: vi
        .fn()
        .mockReturnValueOnce(chainSelect([existing]))
        .mockReturnValue(chainSelect([existing])),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(undefined),
        }),
      }),
      insert,
    };

    const result = await recordCustomerDiscoveryInterview(db as never, {
      contactId: "c-1",
      segment: "parent",
      interviewDate: "2026-06-15",
      status: "completed",
      painScore: 5,
    });

    expect(result.created).toBe(false);
    expect(result.updated).toBe(true);
    expect(db.insert).not.toHaveBeenCalled();
  });

  it("rejects scores outside 1-5", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { recordCustomerDiscoveryInterview } = await import(
      "./record-customer-discovery-interview"
    );
    const { InvalidInterviewScoreError } = await import("./types");

    await expect(
      recordCustomerDiscoveryInterview({} as never, {
        segment: "parent",
        painScore: 6,
      }),
    ).rejects.toThrow(InvalidInterviewScoreError);
  });

  it("quoted language is operator-only in safe payload", () => {
    const safe = toSafeDiscoveryInterview({
      id: "int-1",
      contactId: "c-1",
      interviewKey: "key-1",
      segment: "parent",
      status: "completed",
      interviewDate: "2026-06-15",
      painScore: 4,
      willingnessToPayScore: null,
      urgencyScore: null,
      trustScore: null,
      summary: "Summary",
      keyPains: [],
      objections: [],
      requestedFeatures: [],
      quotedLanguage: "They said guaranteed scholarship",
      followUpNeeded: false,
      metadata: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    expect(safe).not.toHaveProperty("quotedLanguage");
    expect(safe.summary).toBe("Summary");
  });
});

describe("partner pipeline", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("partner records idempotent by partnerKey", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { upsertPartnerPipelineRecord } = await import(
      "./upsert-partner-pipeline-record"
    );

    const existing = {
      id: "p-1",
      partnerKey: "school:mission viejo high school",
      partnerType: "school" as const,
      name: "Mission Viejo High School",
      primaryContactId: null,
      stage: "identified" as const,
      priority: "medium" as const,
      estimatedValueCents: 100000,
      probability: 30,
      targetCloseDate: null,
      notes: null,
      nextStep: null,
      metadata: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const insert = vi.fn();
    const db = {
      select: vi
        .fn()
        .mockReturnValueOnce(chainSelect([existing]))
        .mockReturnValue(chainSelect([existing])),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(undefined),
        }),
      }),
      insert,
    };

    const result = await upsertPartnerPipelineRecord(db as never, {
      partnerType: "school",
      name: "Mission Viejo High School",
      stage: "contacted",
    });

    expect(result.created).toBe(false);
    expect(result.updated).toBe(true);
    expect(buildPartnerKey("school", "Mission Viejo High School")).toBe(
      "school:mission viejo high school",
    );
  });

  it("probability must be 0-100", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { upsertPartnerPipelineRecord } = await import(
      "./upsert-partner-pipeline-record"
    );
    const { InvalidProbabilityError } = await import("./types");

    await expect(
      upsertPartnerPipelineRecord({} as never, {
        partnerType: "school",
        name: "Test School",
        probability: 150,
      }),
    ).rejects.toThrow(InvalidProbabilityError);
  });

  it("estimatedValueCents does not count as confirmed revenue (source contract)", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/gtm-proof/compute-gtm-proof-metrics.ts"),
      "utf8",
    );
    expect(source).toContain("isRevenueConfirmed");
    expect(source).toContain("confirmedRevenueCents");
    expect(source).toContain("pipelineValueCents");
    expect(source).not.toContain("estimatedValueCents + confirmedRevenueCents");
  });
});

describe("pilot commitments", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("commitments idempotent by commitmentKey", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { createPilotCommitment } = await import("./create-pilot-commitment");

    const existing = {
      id: "cm-1",
      commitmentKey: "founding:athlete-1:pkg-1",
      commitmentType: "founding_athlete_reservation" as const,
      contactId: null,
      partnerId: null,
      cohortId: null,
      athleteId: "athlete-1",
      packageId: "pkg-1",
      status: "verbal" as const,
      amountCents: 29900,
      isRevenueConfirmed: false,
      evidenceType: "note" as const,
      evidenceSummary: "Verbal interest",
      startDate: null,
      endDate: null,
      notes: null,
      metadata: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const insert = vi.fn();
    const db = {
      select: vi
        .fn()
        .mockReturnValueOnce(chainSelect([existing]))
        .mockReturnValue(chainSelect([existing])),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(undefined),
        }),
      }),
      insert,
    };

    const result = await createPilotCommitment(db as never, {
      commitmentType: "founding_athlete_reservation",
      athleteId: "athlete-1",
      packageId: "pkg-1",
      status: "written",
    });

    expect(result.created).toBe(false);
    expect(result.updated).toBe(true);
    expect(
      buildCommitmentKey({
        commitmentType: "founding_athlete_reservation",
        athleteId: "athlete-1",
        packageId: "pkg-1",
      }),
    ).toBe("founding:athlete-1:pkg-1");
  });

  it("isRevenueConfirmed=true requires evidence and positive amount", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { createPilotCommitment } = await import("./create-pilot-commitment");
    const { RevenueConfirmationError } = await import("./types");

    await expect(
      createPilotCommitment({} as never, {
        commitmentType: "sponsor_interest",
        isRevenueConfirmed: true,
        evidenceType: "none",
        amountCents: 10000,
      }),
    ).rejects.toThrow(RevenueConfirmationError);

    await expect(
      createPilotCommitment({} as never, {
        commitmentType: "sponsor_interest",
        isRevenueConfirmed: true,
        evidenceType: "note",
        amountCents: 0,
      }),
    ).rejects.toThrow(RevenueConfirmationError);
  });

  it("status alone does not create confirmed revenue (source contract)", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/gtm-proof/create-pilot-commitment.ts"),
      "utf8",
    );
    expect(source).toContain("isRevenueConfirmed");
    expect(source).not.toContain('status === "active"');
    expect(source).not.toContain("auto.*revenue");
  });

  it("no fake LOI or payment implication (source contract)", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/gtm-proof/create-pilot-commitment.ts"),
      "utf8",
    );
    expect(source).not.toContain("stripe");
    expect(source).not.toContain("docusign");
    expect(source).not.toContain("signed");
  });
});

describe("outreach drafts", () => {
  it("drafts created only as drafts (source contract)", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/gtm-proof/create-outreach-draft.ts"),
      "utf8",
    );
    expect(source).toContain('status: "draft"');
    expect(source).not.toContain("resend");
    expect(source).not.toContain("sendEmail");
    expect(source).not.toContain("fetch(");
  });

  it("unsafe guarantee language is detected and sanitized", () => {
    expect(hasUnsafeGuaranteeLanguage("We offer guaranteed scholarship")).toBe(true);
    const result = sanitizeOutreachLanguage("Get guaranteed NIL deal today");
    expect(result.hadUnsafeLanguage).toBe(true);
    expect(result.text).not.toMatch(/guaranteed NIL deal/i);
  });

  it("repeated generation uses deterministic draft keys", () => {
    const keyA = buildOutreachDraftKey({
      audience: "parent",
      draftType: "intro",
      contactId: "c-1",
    });
    const keyB = buildOutreachDraftKey({
      audience: "parent",
      draftType: "intro",
      contactId: "c-1",
    });
    expect(keyA).toBe(keyB);
    expect(keyA).toBe("draft:contact:c-1:parent:intro");
  });
});

describe("computeGtmProofMetrics", () => {
  it("is idempotent by metric_key", () => {
    expect(buildMetricKey(null, "2026-07-03")).toBe("global:2026-07-03");
    expect(buildMetricKey("cohort-1", "2026-07-03")).toBe(
      "cohort:cohort-1:2026-07-03",
    );

    const source = readFileSync(
      path.join(process.cwd(), "src/lib/gtm-proof/compute-gtm-proof-metrics.ts"),
      "utf8",
    );
    expect(source).toContain("metricKey");
    expect(source).toContain("existingRow");
    expect(source).not.toContain("ON CONFLICT");
  });

  it("confirmed revenue counts only confirmed commitments", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/gtm-proof/compute-gtm-proof-metrics.ts"),
      "utf8",
    );
    expect(source).toContain("c.isRevenueConfirmed");
    expect(source).toContain("confirmedRevenueCents");
  });

  it("pipeline value separates unconfirmed from confirmed", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/gtm-proof/compute-gtm-proof-metrics.ts"),
      "utf8",
    );
    expect(source).toContain("!c.isRevenueConfirmed");
    expect(source).toContain("unconfirmedCommitmentValue");
    expect(source).toContain("partnerPipelineValue");
  });
});

describe("seedDemoGtmProof", () => {
  it("calls idempotent service chain (source contract)", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/gtm-proof/seed-demo-gtm-proof.ts"),
      "utf8",
    );
    expect(source).toContain("createGtmContact");
    expect(source).toContain("recordCustomerDiscoveryInterview");
    expect(source).toContain("upsertPartnerPipelineRecord");
    expect(source).toContain("createPilotCommitment");
    expect(source).toContain("createOutreachDraftIdempotent");
    expect(source).toContain("computeGtmProofMetrics");
    expect(source).toContain("isRevenueConfirmed: false");
  });
});

describe("dashboard read-only contract", () => {
  it("gtm-proof page does not mutate on render", () => {
    const page = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/gtm-proof/page.tsx"),
      "utf8",
    );
    expect(page).toContain("getGtmProofDashboard");
    expect(page).not.toContain("seedDemoGtmProof");
    expect(page).not.toContain("assertDemoMutationAllowed");
  });

  it("main dashboard does not seed GTM proof on render", () => {
    const page = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/page.tsx"),
      "utf8",
    );
    expect(page).not.toContain("getGtmProofSummary");
    expect(page).not.toContain("seedDemoGtmProof");
  });

  it("no raw emails/phones in dashboard component source", () => {
    const components = [
      "GtmProofDashboard.tsx",
      "DiscoveryInterviewSummary.tsx",
      "PartnerPipelineTable.tsx",
      "OutreachDraftsPanel.tsx",
    ];
    for (const file of components) {
      const source = readFileSync(
        path.join(process.cwd(), `src/components/gtm-proof/${file}`),
        "utf8",
      );
      expect(source).not.toContain(".email");
      expect(source).not.toContain(".phone");
      expect(source).not.toContain("prospectEmail");
    }
  });
});

describe("server actions are thin wrappers", () => {
  it("gtm-proof actions delegate to service layer", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/app/actions/gtm-proof-actions.ts"),
      "utf8",
    );
    expect(source).toContain("seedDemoGtmProof(db)");
    expect(source).toContain("revalidatePath");
    expect(source).not.toContain(".insert(");
    expect(source).not.toContain(".update(");
  });
});

describe("production mutation guard — gtm proof", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("blocks GTM proof mutations in production unless ENABLE_DEMO_MUTATIONS=true", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", "");
    const { createGtmContact } = await import("./create-gtm-contact");
    await expect(
      createGtmContact({} as never, {
        contactType: "parent",
        displayName: "Test",
        email: "test@example.com",
      }),
    ).rejects.toThrow("Demo mutations are disabled");
  });
});

describe("Sprint regression compatibility", () => {
  it("Sprint 4A action completion still uses completeAutopilotAction", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/autopilot/complete-action.ts"),
      "utf8",
    );
    expect(source).toContain("completeAutopilotAction");
  });

  it("Sprint 4B orchestration still uses assertDemoMutationAllowed", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/orchestration/run-houze-gm-orchestration.ts"),
      "utf8",
    );
    expect(source).toContain("assertDemoMutationAllowed");
  });

  it("Sprint 5 passport sharing still sanitizes language", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/passport/get-passport-by-share-token.ts"),
      "utf8",
    );
    expect(source).toContain("sanitizePassportLanguage");
  });

  it("Sprint 6 pilot proof registration idempotency still intact", () => {
    const keyA = buildRegistrationKey({
      prospectInfo: { prospectEmail: "dup@example.com" },
    });
    const keyB = buildRegistrationKey({
      prospectInfo: { prospectEmail: "dup@example.com" },
    });
    expect(keyA).toBe(keyB);
    expect(keyA).toBe("email:dup@example.com");
  });
});
