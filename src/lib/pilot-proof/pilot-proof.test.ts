import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sanitizePassportLanguage } from "@/lib/passport/sanitize-passport-language";
import {
  buildRegistrationKey,
  hasStableProspectRegistrationInput,
  InsufficientProspectInfoError,
  toSafeEventRegistration,
} from "./register-athlete-for-assessment-event";
import { toSafeSponsorReadinessRecord } from "./generate-sponsor-readiness-record";

const migration0008Path = path.join(
  process.cwd(),
  "src/db/migrations/0008_sprint6_pilot_proof.sql",
);
const migration0009Path = path.join(
  process.cwd(),
  "src/db/migrations/0009_sprint6_1_registration_key.sql",
);

describe("0008_sprint6_pilot_proof migration", () => {
  it("creates pilot proof tables with non-partial unique indexes", () => {
    const sql = readFileSync(migration0008Path, "utf8");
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

describe("0009_sprint6_1_registration_key migration", () => {
  it("adds registration_key column, NOT NULL, and non-partial unique index", () => {
    const sql = readFileSync(migration0009Path, "utf8");
    expect(sql).toContain("registration_key");
    expect(sql).toContain("SET NOT NULL");
    expect(sql).toContain(
      'CREATE UNIQUE INDEX IF NOT EXISTS "assessment_event_registrations_event_registration_key_unique"',
    );
    expect(sql).toContain('"event_id", "registration_key"');
    expect(sql).not.toMatch(
      /CREATE UNIQUE INDEX[^;]*registration_key[^;]*WHERE/i,
    );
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

function mockDbForRegistrationUpdate(
  existing: Record<string, unknown>,
  options?: { insert?: ReturnType<typeof vi.fn> },
) {
  const update = vi.fn().mockReturnValue({
    set: vi.fn().mockReturnValue({
      where: vi.fn().mockResolvedValue(undefined),
    }),
  });

  return {
    select: vi
      .fn()
      .mockReturnValueOnce(chainSelect([existing]))
      .mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([existing]),
        }),
      }),
    update,
    insert: options?.insert ?? vi.fn(),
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
  afterEach(() => vi.unstubAllEnvs());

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

  it("is idempotent for athlete registrations by eventId + registrationKey", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { registerAthleteForAssessmentEvent } = await import(
      "./register-athlete-for-assessment-event"
    );

    const existing = {
      id: "reg-1",
      eventId: "event-1",
      athleteId: "athlete-1",
      registrationKey: "athlete:athlete-1",
      status: "registered" as const,
      source: "web",
      prospectName: null,
      prospectEmail: null,
      prospectPhone: null,
      parentName: null,
      parentEmail: null,
      sport: null,
      graduationYear: null,
      notes: null,
      metadata: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const insert = vi.fn();
    const db = mockDbForRegistrationUpdate(existing, { insert });

    const result = await registerAthleteForAssessmentEvent(db as never, {
      eventId: "event-1",
      athleteId: "athlete-1",
      status: "attended",
    });

    expect(result.created).toBe(false);
    expect(result.updated).toBe(true);
    expect(result.registrationId).toBe("reg-1");
    expect(db.insert).not.toHaveBeenCalled();
    expect(buildRegistrationKey({ athleteId: "athlete-1" })).toBe(
      "athlete:athlete-1",
    );
  });

  it("is idempotent for prospect registrations with same normalized email", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { registerAthleteForAssessmentEvent } = await import(
      "./register-athlete-for-assessment-event"
    );

    const existing = {
      id: "reg-prospect-1",
      eventId: "event-1",
      athleteId: null,
      registrationKey: "email:parent@email.com",
      status: "registered" as const,
      source: "web",
      prospectName: "Prospect",
      prospectEmail: "parent@email.com",
      prospectPhone: null,
      parentName: null,
      parentEmail: null,
      sport: null,
      graduationYear: null,
      notes: null,
      metadata: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const insert = vi.fn();
    const db = mockDbForRegistrationUpdate(existing, { insert });

    const result = await registerAthleteForAssessmentEvent(db as never, {
      eventId: "event-1",
      prospectInfo: { prospectEmail: " Parent@Email.com " },
    });

    expect(result.created).toBe(false);
    expect(result.updated).toBe(true);
    expect(db.insert).not.toHaveBeenCalled();
  });

  it("normalizes email for registrationKey", () => {
    const keyA = buildRegistrationKey({
      prospectInfo: { prospectEmail: " Parent@Email.com " },
    });
    const keyB = buildRegistrationKey({
      prospectInfo: { prospectEmail: "parent@email.com" },
    });
    expect(keyA).toBe("email:parent@email.com");
    expect(keyB).toBe("email:parent@email.com");
    expect(keyA).toBe(keyB);
  });

  it("is idempotent for prospect registrations with same normalized phone", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { registerAthleteForAssessmentEvent } = await import(
      "./register-athlete-for-assessment-event"
    );

    const existing = {
      id: "reg-phone-1",
      eventId: "event-1",
      athleteId: null,
      registrationKey: "phone:5551234567",
      status: "registered" as const,
      source: null,
      prospectName: null,
      prospectEmail: null,
      prospectPhone: "5551234567",
      parentName: null,
      parentEmail: null,
      sport: null,
      graduationYear: null,
      notes: null,
      metadata: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const insert = vi.fn();
    const db = mockDbForRegistrationUpdate(existing, { insert });

    const result = await registerAthleteForAssessmentEvent(db as never, {
      eventId: "event-1",
      prospectInfo: { prospectPhone: "(555) 123-4567" },
    });

    expect(result.created).toBe(false);
    expect(result.updated).toBe(true);
    expect(db.insert).not.toHaveBeenCalled();
  });

  it("normalizes phone for registrationKey", () => {
    const keyA = buildRegistrationKey({
      prospectInfo: { prospectPhone: "(555) 123-4567" },
    });
    const keyB = buildRegistrationKey({
      prospectInfo: { prospectPhone: "5551234567" },
    });
    expect(keyA).toBe("phone:5551234567");
    expect(keyB).toBe("phone:5551234567");
    expect(keyA).toBe(keyB);
  });

  it("is idempotent for prospect registrations with same name + sport + graduationYear", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { registerAthleteForAssessmentEvent } = await import(
      "./register-athlete-for-assessment-event"
    );

    const existing = {
      id: "reg-name-1",
      eventId: "event-1",
      athleteId: null,
      registrationKey: "prospect:jane doe:football:2027",
      status: "registered" as const,
      source: null,
      prospectName: "Jane Doe",
      prospectEmail: null,
      prospectPhone: null,
      parentName: null,
      parentEmail: null,
      sport: "Football",
      graduationYear: "2027",
      notes: null,
      metadata: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const insert = vi.fn();
    const db = mockDbForRegistrationUpdate(existing, { insert });

    const result = await registerAthleteForAssessmentEvent(db as never, {
      eventId: "event-1",
      prospectInfo: {
        prospectName: "  Jane   Doe ",
        sport: " Football ",
        graduationYear: "2027",
      },
    });

    expect(result.created).toBe(false);
    expect(result.updated).toBe(true);
    expect(db.insert).not.toHaveBeenCalled();
  });

  it("rejects blank prospect registration", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { registerAthleteForAssessmentEvent } = await import(
      "./register-athlete-for-assessment-event"
    );

    await expect(
      registerAthleteForAssessmentEvent({} as never, {
        eventId: "event-1",
        prospectInfo: {},
      }),
    ).rejects.toThrow(InsufficientProspectInfoError);

    expect(hasStableProspectRegistrationInput({})).toBe(false);
    expect(
      hasStableProspectRegistrationInput({
        prospectInfo: { prospectName: "Only Name" },
      }),
    ).toBe(false);
  });

  it("does not expose prospect contact info in safe payload", () => {
    const safe = toSafeEventRegistration({
      id: "reg-1",
      eventId: "event-1",
      athleteId: null,
      registrationKey: "email:secret@example.com",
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
    expect(safe).not.toHaveProperty("registrationKey");
  });

  it("does not inflate event registration counts on repeated prospect registration", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { registerAthleteForAssessmentEvent } = await import(
      "./register-athlete-for-assessment-event"
    );

    const existing = {
      id: "reg-count-1",
      eventId: "event-1",
      athleteId: null,
      registrationKey: "email:dup@example.com",
      status: "registered" as const,
      source: null,
      prospectName: null,
      prospectEmail: "dup@example.com",
      prospectPhone: null,
      parentName: null,
      parentEmail: null,
      sport: null,
      graduationYear: null,
      notes: null,
      metadata: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const eventUpdate = vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    });

    const db = {
      select: vi
        .fn()
        .mockReturnValueOnce(chainSelect([existing]))
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([existing]),
          }),
        })
        .mockReturnValue({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([]),
          }),
        }),
      update: eventUpdate,
      insert: vi.fn(),
    };

    await registerAthleteForAssessmentEvent(db as never, {
      eventId: "event-1",
      prospectInfo: { prospectEmail: "dup@example.com" },
    });

    const setCall = eventUpdate.mock.results[0]?.value.set;
    expect(setCall).toHaveBeenCalledWith(
      expect.objectContaining({ registeredAthleteCount: 1 }),
    );
  });

  it("computePilotProofMetrics counts registrations without duplicate inflation (source contract)", () => {
    const registerSource = readFileSync(
      path.join(
        process.cwd(),
        "src/lib/pilot-proof/register-athlete-for-assessment-event.ts",
      ),
      "utf8",
    );
    const metricsSource = readFileSync(
      path.join(process.cwd(), "src/lib/pilot-proof/compute-pilot-proof-metrics.ts"),
      "utf8",
    );
    expect(registerSource).toContain("registrationKey");
    expect(registerSource).toContain("eq(assessmentEventRegistrations.registrationKey");
    expect(metricsSource).toContain("assessmentEventRegistrations");
    expect(metricsSource).toContain("registeredAthletesCount");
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
    expect(page).not.toContain("getPilotProofSummary");
    expect(page).not.toContain("seedDemoPilotProof");
  });
});

describe("server actions are thin wrappers", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("pilot-proof actions delegate to service layer", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/app/actions/pilot-proof-actions.ts"),
      "utf8",
    );
    expect(source).toContain("seedDemoPilotProof(db)");
    expect(source).toContain("revalidatePath");
    expect(source).toContain("hasStableProspectRegistrationInput");
    expect(source).not.toContain(".insert(");
    expect(source).not.toContain(".update(");
  });

  // Server-action dynamic import regularly approaches/exceeds 5s under suite load.
  it(
    "rejects blank prospect registration in action",
    async () => {
      vi.stubEnv("NODE_ENV", "development");
      const { registerAthleteForAssessmentEventAction } = await import(
        "@/app/actions/pilot-proof-actions"
      );

      const result = await registerAthleteForAssessmentEventAction({
        eventId: "event-1",
        prospectInfo: {},
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toContain("email, phone, or name");
      }
    },
    15_000,
  );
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
