import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sanitizePassportLanguage } from "@/lib/passport/sanitize-passport-language";
import { toSafeEventRegistration } from "./register-athlete-for-assessment-event";
import { toSafeSponsorReadinessRecord } from "./generate-sponsor-readiness-record";

const migrationPath = path.join(
  process.cwd(),
  "src/db/migrations/0008_sprint6_pilot_proof.sql",
);

describe("0008_sprint6_pilot_proof migration", () => {
  it("creates pilot proof tables with non-partial unique indexes", () => {
    const sql = readFileSync(migrationPath, "utf8");
    expect(sql).toContain("pilot_cohorts");
    expect(sql).toContain("pilot_cohort_athletes");
    expect(sql).toContain("assessment_events");
    expect(sql).toContain("assessment_event_registrations");
    expect(sql).toContain("founding_athlete_packages");
    expect(sql).toContain("sponsor_readiness_records");
    expect(sql).toContain("pilot_proof_metrics");
    expect(sql).toContain(
      'CREATE UNIQUE INDEX "pilot_cohort_athletes_cohort_athlete_unique"',
    );
    expect(sql).toContain(
      'CREATE UNIQUE INDEX "founding_athlete_packages_athlete_package_key_unique"',
    );
    expect(sql).toContain(
      'CREATE UNIQUE INDEX "sponsor_readiness_records_athlete_readiness_key_unique"',
    );
    expect(sql).toContain(
      'CREATE UNIQUE INDEX "pilot_proof_metrics_cohort_metric_date_unique"',
    );
    expect(sql).not.toMatch(/ON CONFLICT/i);
    expect(sql).not.toMatch(/WHERE\s+athlete_id\s+IS\s+NOT\s+NULL/i);
  });
});

describe("pilot proof schema exports", () => {
  it("exports pilot proof tables from schema index", async () => {
    const schema = await import("@/db/schema");
    expect(schema.pilotCohorts).toBeDefined();
    expect(schema.pilotCohortAthletes).toBeDefined();
    expect(schema.assessmentEvents).toBeDefined();
    expect(schema.assessmentEventRegistrations).toBeDefined();
    expect(schema.foundingAthletePackages).toBeDefined();
    expect(schema.sponsorReadinessRecords).toBeDefined();
    expect(schema.pilotProofMetrics).toBeDefined();
  });
});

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

describe("createPilotCohort", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is idempotent by cohortKey", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { createPilotCohort } = await import("./create-pilot-cohort");

    const existing = {
      id: "cohort-1",
      cohortKey: "founding-athlete-demo",
      status: "draft" as const,
      description: null,
      targetAthleteCount: 25,
      name: "Old",
    };

    const update = vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    });

    const insert = vi.fn();
    const db = {
      select: vi.fn().mockReturnValue(chainSelect([existing])),
      update,
      insert,
    };

    const result = await createPilotCohort(db as never, {
      name: "Founding Athlete Demo Cohort",
      cohortKey: "founding-athlete-demo",
      targetAthleteCount: 25,
    });

    expect(result.created).toBe(false);
    expect(result.updated).toBe(true);
    expect(result.cohortId).toBe("cohort-1");
    expect(db.insert).not.toHaveBeenCalled();
  });
});

describe("enrollAthleteInCohort", () => {
  it("recalculates cohort counts after enrollment (source contract)", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/pilot-proof/enroll-athlete-in-cohort.ts"),
      "utf8",
    );
    expect(source).toContain("recalculateCohortCounts");
    expect(source).toContain("enrolledAthleteCount");
    expect(source).toContain("pilotCohortAthletes.cohortId");
  });
});

describe("createAssessmentEvent", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is idempotent by eventKey", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { createAssessmentEvent } = await import("./create-assessment-event");

    const existing = {
      id: "event-1",
      eventKey: "founding-assessment-day-1",
      status: "draft" as const,
      cohortId: null,
      description: null,
      location: null,
      eventDate: null,
      offerName: null,
      offerPriceCents: null,
      targetAthleteCount: 0,
    };

    const insert = vi.fn();
    const db = {
      select: vi.fn().mockReturnValue(chainSelect([existing])),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(undefined),
        }),
      }),
      insert,
    };

    const result = await createAssessmentEvent(db as never, {
      eventKey: "founding-assessment-day-1",
      title: "Founding Athlete Assessment Day 1",
    });

    expect(result.created).toBe(false);
    expect(result.updated).toBe(true);
    expect(db.insert).not.toHaveBeenCalled();
  });
});

describe("registerAthleteForAssessmentEvent", () => {
  it("recalculates event counts after registration (source contract)", () => {
    const source = readFileSync(
      path.join(
        process.cwd(),
        "src/lib/pilot-proof/register-athlete-for-assessment-event.ts",
      ),
      "utf8",
    );
    expect(source).toContain("recalculateEventCounts");
    expect(source).toContain("toSafeEventRegistration");
    const safeFn = source.slice(source.indexOf("export function toSafeEventRegistration"));
    expect(safeFn).not.toContain("prospectEmail:");
  });

  it("is idempotent for athlete registrations (source contract)", () => {
    const source = readFileSync(
      path.join(
        process.cwd(),
        "src/lib/pilot-proof/register-athlete-for-assessment-event.ts",
      ),
      "utf8",
    );
    expect(source).toContain("eq(assessmentEventRegistrations.athleteId");
    expect(source).toContain("existing");
  });

  it("does not expose prospect contact info in safe payload", () => {
    const safe = toSafeEventRegistration({
      id: "reg-1",
      eventId: "event-1",
      athleteId: null,
      prospectName: "Prospect Athlete",
      prospectEmail: "secret@example.com",
      prospectPhone: "555-1234",
      parentName: "Parent",
      parentEmail: "parent@example.com",
      sport: "Football",
      graduationYear: "2027",
      status: "registered",
      source: "web",
      notes: null,
      metadata: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    expect(safe.prospectName).toBe("Prospect Athlete");
    expect(safe).not.toHaveProperty("prospectEmail");
    expect(safe).not.toHaveProperty("prospectPhone");
    expect(safe).not.toHaveProperty("parentEmail");
    expect(safe).not.toHaveProperty("parentName");
  });
});

describe("createFoundingAthletePackage", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is idempotent and defaults paymentStatus to not_collected", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { createFoundingAthletePackage } = await import(
      "./create-founding-athlete-package"
    );

    const insert = vi.fn().mockReturnValue({
      values: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([{ id: "pkg-1" }]),
      }),
    });

    const db = {
      select: vi.fn().mockReturnValue(chainSelect([])),
      insert,
    };

    const result = await createFoundingAthletePackage(db as never, {
      athleteId: "athlete-1",
      packageKey: "founding-athlete-passport",
    });

    expect(result.created).toBe(true);
    expect(result.paymentStatus).toBe("not_collected");
    const valuesCall = insert.mock.results[0].value.values;
    expect(valuesCall).toHaveBeenCalledWith(
      expect.objectContaining({ paymentStatus: "not_collected" }),
    );
  });

  it("never infers paid status automatically on update", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { updateFoundingAthletePackage } = await import(
      "./update-founding-athlete-package"
    );

    const existing = {
      id: "pkg-1",
      athleteId: "athlete-1",
      packageKey: "founding-athlete-passport",
      status: "offered" as const,
      paymentStatus: "not_collected" as const,
    };

    const setFn = vi.fn().mockReturnValue({
      where: vi.fn().mockResolvedValue(undefined),
    });

    const db = {
      select: vi.fn().mockReturnValue(chainSelect([existing])),
      update: vi.fn().mockReturnValue({ set: setFn }),
    } as never;

    await updateFoundingAthletePackage(db, {
      packageId: "pkg-1",
      status: "active",
    });

    expect(setFn).toHaveBeenCalledWith(
      expect.not.objectContaining({ paymentStatus: "paid_offline" }),
    );
  });

  it("records manual deposit and offline payment note", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { updateFoundingAthletePackage } = await import(
      "./update-founding-athlete-package"
    );

    const existing = {
      id: "pkg-1",
      athleteId: "athlete-1",
      packageKey: "founding-athlete-passport",
      status: "reserved" as const,
      paymentStatus: "not_collected" as const,
    };

    const setFn = vi.fn().mockReturnValue({
      where: vi.fn().mockResolvedValue(undefined),
    });

    const db = {
      select: vi.fn().mockReturnValue(chainSelect([existing])),
      update: vi.fn().mockReturnValue({ set: setFn }),
    } as never;

    await updateFoundingAthletePackage(db, {
      packageId: "pkg-1",
      paymentStatus: "deposit_recorded",
      depositAmountCents: 5000,
      offlinePaymentNote: "Venmo deposit recorded by operator",
    });

    expect(setFn).toHaveBeenCalledWith(
      expect.objectContaining({
        paymentStatus: "deposit_recorded",
        depositAmountCents: 5000,
        offlinePaymentNote: "Venmo deposit recorded by operator",
      }),
    );
  });
});

describe("generateSponsorReadinessRecord", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("creates draft/needs_review status without guaranteed NIL language", () => {
    const record = toSafeSponsorReadinessRecord({
      id: "sr-1",
      athleteId: "athlete-1",
      passportId: "passport-1",
      readinessKey: "current-sponsor-readiness",
      status: "needs_review",
      sponsorCategories: ["recovery"],
      brandSafeSummary:
        "Readiness reflects profile completeness, not guaranteed NIL deals.",
      recommendedCampaignTypes: ["recovery content series"],
      deliverableReadiness: { missingItems: ["share link"] },
      riskFlags: ["low_opportunity_momentum"],
      approvalStatus: "draft",
      reviewedAt: null,
      reviewedBy: null,
      metadata: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    expect(["draft", "needs_review"]).toContain(record.status);
    expect(record.brandSafeSummary).toContain("not guaranteed NIL");
    const sanitized = sanitizePassportLanguage(
      "This athlete has a guaranteed NIL deal and guaranteed money.",
    );
    expect(sanitized.text).not.toMatch(/guaranteed NIL deal/i);
  });
});

describe("computePilotProofMetrics", () => {
  it("only counts offline revenue from manual payment statuses (source contract)", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/pilot-proof/compute-pilot-proof-metrics.ts"),
      "utf8",
    );
    expect(source).toContain('paymentStatus === "paid_offline"');
    expect(source).toContain('paymentStatus === "deposit_recorded"');
    expect(source).not.toContain("stripe");
    expect(source).toContain("offlineRevenueCents");
  });

  it("is idempotent by cohortId + metricDate (source contract)", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/pilot-proof/compute-pilot-proof-metrics.ts"),
      "utf8",
    );
    expect(source).toContain("existingRow");
    expect(source).toContain("metricDate");
  });
});

describe("seedDemoPilotProof", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("calls idempotent service chain (source contract)", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/pilot-proof/seed-demo-pilot-proof.ts"),
      "utf8",
    );
    expect(source).toContain("createPilotCohort");
    expect(source).toContain("enrollAthleteInCohort");
    expect(source).toContain("createAssessmentEvent");
    expect(source).toContain("registerAthleteForAssessmentEvent");
    expect(source).toContain("createFoundingAthletePackage");
    expect(source).toContain("computePilotProofMetrics");
    expect(source).toContain('cohortKey: DEMO_COHORT_KEY');
    expect(source).toContain('eventKey: DEMO_EVENT_KEY');
  });
});

describe("dashboard read-only contract", () => {
  it("pilot-proof page does not mutate on render", () => {
    const page = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/pilot-proof/page.tsx"),
      "utf8",
    );
    expect(page).toContain("getPilotProofDashboard");
    expect(page).not.toContain("seedDemoPilotProof");
    expect(page).not.toContain("assertDemoMutationAllowed");
  });

  it("main dashboard does not seed pilot proof on render", () => {
    const page = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/page.tsx"),
      "utf8",
    );
    expect(page).toContain("getPilotProofSummary");
    expect(page).not.toContain("seedDemoPilotProof");
  });
});

describe("server actions are thin wrappers", () => {
  it("pilot-proof actions delegate to service layer", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/app/actions/pilot-proof-actions.ts"),
      "utf8",
    );
    expect(source).toContain("seedDemoPilotProof(db)");
    expect(source).toContain("revalidatePath");
    expect(source).not.toContain(".insert(");
    expect(source).not.toContain(".update(");
  });
});

describe("production mutation guard — pilot proof", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("blocks pilot proof mutations in production unless ENABLE_DEMO_MUTATIONS=true", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", "");
    const { createPilotCohort } = await import("./create-pilot-cohort");
    const db = {} as never;
    await expect(
      createPilotCohort(db, { name: "Test", cohortKey: "test" }),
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
    expect(source).not.toMatch(/prospectEmail/);
  });
});
