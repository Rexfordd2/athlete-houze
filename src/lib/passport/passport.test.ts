import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { computePassportReadiness } from "./compute-passport-readiness";
import {
  sanitizePassportLanguage,
  sanitizePassportFields,
} from "./sanitize-passport-language";
import type { PassportContext } from "./types";

const migrationPath = path.join(
  process.cwd(),
  "src/db/migrations/0007_sprint5_athlete_passport.sql",
);

describe("0007_sprint5_athlete_passport migration", () => {
  it("creates passport tables with correct uniqueness", () => {
    const sql = readFileSync(migrationPath, "utf8");
    expect(sql).toContain("athlete_passports");
    expect(sql).toContain("passport_proof_cards");
    expect(sql).toContain("passport_share_links");
    expect(sql).toContain("athlete_assessment_reports");
    expect(sql).toContain(
      'CREATE UNIQUE INDEX "athlete_passports_athlete_id_unique"',
    );
    expect(sql).toContain(
      'CREATE UNIQUE INDEX "passport_proof_cards_athlete_proof_key_unique"',
    );
    expect(sql).toContain(
      'CREATE UNIQUE INDEX "passport_share_links_share_token_unique"',
    );
    expect(sql).not.toMatch(/ON CONFLICT/i);
  });
});

describe("passport schema exports", () => {
  it("exports passport tables from schema index", async () => {
    const schema = await import("@/db/schema");
    expect(schema.athletePassports).toBeDefined();
    expect(schema.passportProofCards).toBeDefined();
    expect(schema.passportShareLinks).toBeDefined();
    expect(schema.athleteAssessmentReports).toBeDefined();
  });
});

describe("sanitizePassportLanguage", () => {
  it("flags and replaces unsafe guarantee language", () => {
    const result = sanitizePassportLanguage(
      "This athlete has a guaranteed scholarship and guaranteed NIL deal.",
    );
    expect(result.hadUnsafeLanguage).toBe(true);
    expect(result.text).not.toMatch(/guaranteed scholarship/i);
    expect(result.text).not.toMatch(/guaranteed NIL deal/i);
  });

  it("sanitizes passport field objects", () => {
    const { fields, hadUnsafeLanguage } = sanitizePassportFields({
      bio: "NCAA approved compliance guaranteed",
      strengths: ["guaranteed followers growth"],
    });
    expect(hadUnsafeLanguage).toBe(true);
    expect(fields.bio).not.toMatch(/NCAA approved/i);
    expect((fields.strengths as string[])[0]).not.toMatch(/guaranteed followers/i);
  });
});

function mockPassportContext(
  overrides: Partial<PassportContext> = {},
): PassportContext {
  return {
    athlete: {
      id: "athlete-1",
      displayName: "Demo Athlete",
      userId: "user-1",
      teamId: null,
      positionId: null,
      gradYear: 2027,
      createdAt: new Date(),
      updatedAt: new Date(),
      classification: "adult",
      primarySport: "football",
      positionCode: null,
      homeState: null,
    },
    currentSchoolName: null,
    athleteGraph: {
      athleteId: "athlete-1",
      displayName: "Demo Athlete",
      gradYear: 2027,
      archetype: "Slot WR",
      brandLane: "Underdog",
      strengths: ["Route running"],
      weaknesses: ["Separation"],
      goals: ["D1 offer"],
      targetSchoolNames: ["Oregon"],
      topRecruitingTarget: null,
      sponsorFitCategories: ["recovery"],
      topOpportunityUnlock: null,
      profile: {
        archetype: "Slot WR",
        brandLane: "Underdog",
        strengths: ["Route running"],
        weaknesses: ["Separation"],
        goals: ["D1 offer"],
      },
      performance: { assessments: [], trainingSessions: [], recoveryLogs: [], gamespeedScores: [], movementMetrics: [] },
      content: { assets: [], posts: [] },
      recruiting: { targets: [] },
      brandOpportunity: { opportunityScores: [], alumniCredits: [], deliverables: [], campaigns: [], alumniFunds: [] },
      reports: { weeklyReports: [] },
      agents: { recentRuns: [] },
    } as unknown as PassportContext["athleteGraph"],
    latestGraphSnapshot: null,
    momentumScores: {
      performance: { score: 70, status: "building", explanation: "ok", topSignals: [], nextBestAction: "train" },
      content: { score: 50, status: "weak", explanation: "ok", topSignals: [], nextBestAction: "capture" },
      audience: { score: 40, status: "weak", explanation: "ok", topSignals: [], nextBestAction: "post" },
      recruiting: { score: 30, status: "weak", explanation: "ok", topSignals: [], nextBestAction: "outreach" },
      opportunity: { score: 20, status: "weak", explanation: "ok", topSignals: [], nextBestAction: "unlock" },
    },
    scoreDeltas: { performance: 5, content: 0, audience: 0, recruiting: 0, opportunity: 0 },
    currentActions: [],
    completedActions: [],
    recentWeeklyReview: null,
    recentOrchestrationRun: null,
    proofCards: [],
    alumniImpactStatus: {
      status: "locked",
      unlockCondition: "Complete posts",
      currentCredits: 0,
      contentAssetCount: 0,
      approvedPostCount: 0,
      unlockKey: "alumni-growth-credit-v1",
    },
    reviewQueue: [],
    contentAssets: [],
    trainingRecords: [],
    performanceAssessments: [],
    recruitingTargets: [],
    sponsorReadiness: [],
    missingDataFlags: ["no_recruiting_targets", "no_recent_content_asset"],
    ...overrides,
  };
}

describe("computePassportReadiness", () => {
  it("returns scores 0-100 with missing items", () => {
    const readiness = computePassportReadiness(mockPassportContext());
    expect(readiness.overallScore).toBeGreaterThanOrEqual(0);
    expect(readiness.overallScore).toBeLessThanOrEqual(100);
    expect(readiness.missingItems.length).toBeGreaterThan(0);
    expect(readiness.nextBestActions.length).toBeGreaterThan(0);
  });

  it("reaches the publication threshold from supported inputs without sponsor data", () => {
    const readiness = computePassportReadiness(
      mockPassportContext({
        missingDataFlags: [
          "no_sponsor_readiness_data",
          "no_recent_recovery_log",
        ],
        performanceAssessments: [{ id: "assess-1" }] as never,
        contentAssets: [{ id: "asset-1" }] as never,
        recruitingTargets: Array.from({ length: 8 }, (_, index) => ({
          id: `target-${index}`,
        })) as never,
        proofCards: [
          { proofType: "performance" },
          { proofType: "content" },
        ] as never,
        reviewQueue: [],
        momentumScores: {
          performance: {
            score: 56,
            status: "building",
            explanation: "ok",
            topSignals: [],
            nextBestAction: "train",
          },
          content: {
            score: 6,
            status: "weak",
            explanation: "ok",
            topSignals: [],
            nextBestAction: "capture",
          },
          audience: {
            score: 0,
            status: "weak",
            explanation: "ok",
            topSignals: [],
            nextBestAction: "post",
          },
          recruiting: {
            score: 72,
            status: "strong",
            explanation: "ok",
            topSignals: [],
            nextBestAction: "outreach",
          },
          opportunity: {
            score: 0,
            status: "weak",
            explanation: "ok",
            topSignals: [],
            nextBestAction: "unlock",
          },
        },
      }),
    );
    expect(readiness.sponsorReadiness).toBe(0);
    expect(readiness.overallScore).toBeGreaterThanOrEqual(60);
  });

  it("does not let internal agent-run logs zero the review dimension", () => {
    const agentRuns = Array.from({ length: 10 }, (_, index) => ({
      id: `run-${index}`,
      type: "agent_run" as const,
      title: "Internal agent output",
      summary: "Plan generation artifact",
      approvalStatus: "needs_review",
      humanReviewRequired: true,
      createdAt: new Date(),
    }));
    const readiness = computePassportReadiness(
      mockPassportContext({
        missingDataFlags: [
          "no_sponsor_readiness_data",
          "no_recent_recovery_log",
        ],
        performanceAssessments: [{ id: "assess-1" }] as never,
        contentAssets: [{ id: "asset-1" }] as never,
        recruitingTargets: Array.from({ length: 8 }, (_, index) => ({
          id: `target-${index}`,
        })) as never,
        proofCards: [
          { proofType: "performance" },
          { proofType: "content" },
        ] as never,
        reviewQueue: agentRuns as never,
        momentumScores: {
          performance: {
            score: 56,
            status: "building",
            explanation: "ok",
            topSignals: [],
            nextBestAction: "train",
          },
          content: {
            score: 6,
            status: "weak",
            explanation: "ok",
            topSignals: [],
            nextBestAction: "capture",
          },
          audience: {
            score: 0,
            status: "weak",
            explanation: "ok",
            topSignals: [],
            nextBestAction: "post",
          },
          recruiting: {
            score: 72,
            status: "strong",
            explanation: "ok",
            topSignals: [],
            nextBestAction: "outreach",
          },
          opportunity: {
            score: 0,
            status: "weak",
            explanation: "ok",
            topSignals: [],
            nextBestAction: "unlock",
          },
        },
      }),
    );
    expect(readiness.reviewReadiness).toBe(100);
    expect(readiness.overallScore).toBeGreaterThanOrEqual(60);
  });
});

describe("review queue counts only pending items", () => {
  it("counts submitted or needs-review items, not unsubmitted todos", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/reviews/get-review-queue.ts"),
      "utf8",
    );
    expect(source).toContain('eq(autopilotActions.status, "needs_review")');
    expect(source).toContain('eq(autopilotActions.status, "submitted")');
    expect(source).toContain(
      'eq(autopilotActions.approvalStatus, "needs_review")',
    );
    expect(source).not.toContain(
      "eq(autopilotActions.humanReviewRequired, true)",
    );
  });
});

describe("buildPassportContext read-only", () => {
  it("does not call insert or update in source", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/passport/build-passport-context.ts"),
      "utf8",
    );
    expect(source).toContain("Read-only passport context builder");
    expect(source).not.toMatch(/\binsert\s*\(/);
    expect(source).not.toMatch(/\bupdate\s*\(/);
  });

  it("counts a current-week autopilot plan as weekly review evidence", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/passport/build-passport-context.ts"),
      "utf8",
    );
    expect(source).toContain("athleteGraph.plans.recentPlans.some");
    expect(source).toContain("planDate >= weekStart");
  });
});

describe("generateAthletePassport", () => {
  it("guards the mutation on a resolved actor, falling back to the demo gate", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/passport/generate-athlete-passport.ts"),
      "utf8",
    );
    expect(source).toContain("assertPassportMutationAllowed(input.actor)");

    // Callers with no server-resolved actor stay behind the demo gate, so the
    // customer path gains real authorization without opening a demo path.
    const guard = readFileSync(
      path.join(process.cwd(), "src/lib/passport/passport-mutation-guard.ts"),
      "utf8",
    );
    expect(guard).toContain("assertDemoMutationAllowed");
    expect(guard).toMatch(/if \(actor\) return;/);
  });

  it("does not overwrite published passport without forceRegenerate", async () => {
    const { generateAthletePassport } = await import("./generate-athlete-passport");
    const existing = {
      id: "passport-1",
      status: "published",
      approvalStatus: "approved",
      readinessScore: 80,
      humanReviewRequired: false,
    };

    const select = vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([existing]),
        }),
      }),
    });
    const update = vi.fn();
    const insert = vi.fn();
    const db = { select, update, insert } as never;

    vi.spyOn(await import("./build-passport-context"), "buildPassportContext")
      .mockResolvedValue(mockPassportContext());

    const result = await generateAthletePassport(db, { athleteId: "athlete-1" });
    expect(result.updated).toBe(false);
    expect(result.created).toBe(false);
    expect(update).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it("does not overwrite approved passport without forceRegenerate", async () => {
    const { generateAthletePassport } = await import("./generate-athlete-passport");
    const existing = {
      id: "passport-1",
      status: "pending_review",
      approvalStatus: "approved",
      readinessScore: 75,
      humanReviewRequired: true,
    };

    const select = vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([existing]),
        }),
      }),
    });
    const update = vi.fn();
    const insert = vi.fn();
    const db = { select, update, insert } as never;

    vi.spyOn(await import("./build-passport-context"), "buildPassportContext")
      .mockResolvedValue(mockPassportContext());

    const result = await generateAthletePassport(db, { athleteId: "athlete-1" });
    expect(result.updated).toBe(false);
    expect(result.created).toBe(false);
    expect(update).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it("allows intentional overwrite when forceRegenerate is true", async () => {
    const { generateAthletePassport } = await import("./generate-athlete-passport");
    const existing = {
      id: "passport-1",
      slug: "demo-athlete",
      status: "published",
      approvalStatus: "approved",
      readinessScore: 80,
      humanReviewRequired: false,
    };

    const select = vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([existing]),
        }),
      }),
    });
    const update = vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    });
    const insert = vi.fn();
    const db = { select, update, insert } as never;

    vi.spyOn(await import("./build-passport-context"), "buildPassportContext")
      .mockResolvedValue(mockPassportContext({ missingDataFlags: [] }));
    vi.spyOn(await import("@/lib/agents/run-typed-agent"), "runTypedAgent")
      .mockImplementation(async ({ fallback }) => ({
        output: fallback({}),
        confidenceScore: 80,
        humanReviewRequired: false,
        parseFailed: false,
      }));
    vi.spyOn(await import("./publish-athlete-passport"), "submitPassportForReview")
      .mockResolvedValue({ passportId: "passport-1", status: "pending_review" });

    const result = await generateAthletePassport(db, {
      athleteId: "athlete-1",
      forceRegenerate: true,
    });
    expect(result.updated).toBe(true);
    expect(update).toHaveBeenCalled();
  });

  it("writes the saved sport and leaves a missing sport blank", async () => {
    const { generateAthletePassport } = await import("./generate-athlete-passport");
    const existing = {
      id: "passport-1",
      slug: "demo-athlete",
      status: "draft",
      approvalStatus: "draft",
      readinessScore: 40,
      humanReviewRequired: false,
    };
    const set = vi.fn().mockReturnValue({
      where: vi.fn().mockResolvedValue(undefined),
    });
    const db = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([existing]),
          }),
        }),
      }),
      update: vi.fn().mockReturnValue({ set }),
      insert: vi.fn(),
    } as never;
    const base = mockPassportContext({ missingDataFlags: [] });
    const context = vi.spyOn(await import("./build-passport-context"), "buildPassportContext");
    vi.spyOn(await import("@/lib/agents/run-typed-agent"), "runTypedAgent").mockImplementation(
      async ({ fallback }) => ({
        output: fallback({}),
        confidenceScore: 80,
        humanReviewRequired: false,
        parseFailed: false,
      }),
    );

    context.mockResolvedValueOnce({
      ...base,
      athlete: { ...base.athlete, primarySport: null },
    });
    await generateAthletePassport(db, { athleteId: "athlete-1", forceRegenerate: true });
    expect(set.mock.calls[0]?.[0]?.sport).toBeNull();

    context.mockResolvedValueOnce({
      ...base,
      athlete: { ...base.athlete, primarySport: "basketball" },
    });
    await generateAthletePassport(db, { athleteId: "athlete-1", forceRegenerate: true });
    expect(set.mock.calls[1]?.[0]?.sport).toBe("Basketball");
  });
});

describe("createPassportProofCards", () => {
  it("uses onConflictDoNothing on athlete_id + proof_key", async () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/passport/create-passport-proof-cards.ts"),
      "utf8",
    );
    expect(source).toContain("onConflictDoNothing");
    expect(source).toContain("passportProofCards.athleteId, passportProofCards.proofKey");
  });
});

describe("publishAthletePassport", () => {
  const updatedAt = new Date("2026-01-01T00:00:00.000Z");
  const basePassport = {
    id: "passport-1",
    athleteId: "athlete-1",
    readinessScore: 80,
    humanReviewRequired: true,
    approvalStatus: "needs_review" as string,
    status: "pending_review" as string,
    visibility: "internal",
    publishedAt: null,
    readinessBreakdown: {},
    metadata: {},
    updatedAt,
  };

  function mockPublishDb(passport: typeof basePassport) {
    const select = vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockImplementation(() => {
          const rows: unknown[] = [];
          return {
            limit: vi.fn().mockResolvedValue([passport]),
            then: (
              resolve: (value: unknown) => unknown,
              reject?: (reason: unknown) => unknown,
            ) => Promise.resolve(rows).then(resolve, reject),
          };
        }),
      }),
    });
    const update = vi.fn().mockImplementation(() => ({
      set: vi.fn().mockImplementation(() => ({
        where: vi.fn().mockImplementation(() => {
          return {
            returning: vi.fn().mockResolvedValue([{ id: passport.id }]),
          };
        }),
      })),
    }));
    const insert = vi.fn().mockReturnValue({
      values: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([{ id: "event-1" }]),
      }),
    });
    return { select, update, insert } as never;
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function stubContext(
    proofCards: Array<{ id: string; athleteId: string }> = [
      { id: "card-1", athleteId: "athlete-1" },
    ],
    overallScore = 80,
  ) {
    vi.spyOn(await import("./build-passport-context"), "buildPassportContext")
      .mockResolvedValue(
        mockPassportContext({
          proofCards: proofCards as never,
        }),
      );
    vi.spyOn(
      await import("./compute-passport-readiness"),
      "computePassportReadiness",
    ).mockReturnValue({
      overallScore,
      profileCompleteness: overallScore,
      performanceProof: overallScore,
      contentProof: overallScore,
      recruitingReadiness: overallScore,
      sponsorReadiness: 0,
      reviewReadiness: overallScore,
      missingItems:
        overallScore < 60 ? ["Recruiting targets not set"] : [],
      nextBestActions: [],
    });
  }

  it("requires approval when humanReviewRequired is true", async () => {
    await stubContext();
    const { publishAthletePassport } = await import("./publish-athlete-passport");
    const { PassportPublicationEligibilityError } = await import(
      "./publication-eligibility"
    );
    const db = mockPublishDb(basePassport);
    await expect(
      publishAthletePassport(db, {
        athleteId: "athlete-1",
        passportId: "passport-1",
      }),
    ).rejects.toBeInstanceOf(PassportPublicationEligibilityError);
    await expect(
      publishAthletePassport(db, {
        athleteId: "athlete-1",
        passportId: "passport-1",
      }),
    ).rejects.toMatchObject({ code: "approval_required", httpStatus: 422 });
  });

  it("does not expose allowWithoutReview bypass", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/passport/publish-athlete-passport.ts"),
      "utf8",
    );
    expect(source).not.toContain("allowWithoutReview");
    expect(source).toContain("Ignored");
    expect(source).toContain("evaluatePublicationEligibility");
  });

  it("allows publishing when approved and currently eligible", async () => {
    await stubContext();
    const { publishAthletePassport } = await import("./publish-athlete-passport");
    const db = mockPublishDb({
      ...basePassport,
      approvalStatus: "approved",
    });
    const result = await publishAthletePassport(db, {
      athleteId: "athlete-1",
      passportId: "passport-1",
      readinessThreshold: 10,
    });
    expect(result.status).toBe("published");
    expect(result.visibility).toBe("private_share");
    expect(result.publishedAt).toBeInstanceOf(Date);
  });

  it("rejects a below-threshold passport with a 422 eligibility error", async () => {
    await stubContext([{ id: "card-1", athleteId: "athlete-1" }], 18);
    const { publishAthletePassport } = await import("./publish-athlete-passport");
    const db = mockPublishDb({
      ...basePassport,
      approvalStatus: "approved",
      readinessScore: 18,
    });
    await expect(
      publishAthletePassport(db, {
        athleteId: "athlete-1",
        passportId: "passport-1",
        readinessThreshold: 10,
      }),
    ).rejects.toMatchObject({
      code: "below_threshold",
      httpStatus: 422,
    });
  });

  it("does not count another athlete's proof cards", async () => {
    await stubContext([{ id: "card-other", athleteId: "athlete-other" }], 80);
    const { publishAthletePassport } = await import("./publish-athlete-passport");
    const db = mockPublishDb({
      ...basePassport,
      approvalStatus: "approved",
    });
    await expect(
      publishAthletePassport(db, {
        athleteId: "athlete-1",
        passportId: "passport-1",
      }),
    ).rejects.toMatchObject({ code: "no_owned_proof_cards", httpStatus: 422 });
  });

  it("blocks rejected passport from publishing", async () => {
    await stubContext();
    const { publishAthletePassport } = await import("./publish-athlete-passport");
    const db = mockPublishDb({
      ...basePassport,
      approvalStatus: "rejected",
    });
    await expect(
      publishAthletePassport(db, {
        athleteId: "athlete-1",
        passportId: "passport-1",
      }),
    ).rejects.toMatchObject({ code: "rejected", httpStatus: 422 });
  });

  it("sets visibility to private_share on publish", async () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/passport/publish-athlete-passport.ts"),
      "utf8",
    );
    expect(source).toContain('visibility: "private_share"');
    expect(source).toContain('status: "published"');
    expect(source).toContain("promoteApprovedProofCardsForShare");
    expect(source).not.toContain("promoteOwnedProofCardsForShare");
    expect(source).not.toContain("isNull(passportProofCards.passportId)");
    expect(source).toContain("inArray(passportProofCards.id");
    expect(source).toContain('ne(passportProofCards.approvalStatus, "rejected")');
  });
});

describe("dashboard passport pages read-only", () => {
  it("passport page renders the owner-authorized workspace and mutates nothing", () => {
    const dashboard = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/page.tsx"),
      "utf8",
    );
    const passportPage = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/passport/page.tsx"),
      "utf8",
    );
    // Rendering never generates, publishes, or shares.
    expect(dashboard).not.toContain("generateAthletePassport");
    expect(passportPage).not.toContain("generateAthletePassport");
    expect(passportPage).not.toContain("createPassportShareLink");
    expect(passportPage).not.toMatch(/\bdb\.(insert|update|delete)\b/);

    // The demo input experience no longer stands in for the real passport.
    expect(passportPage).not.toContain("PassportValueExperience");
    expect(passportPage).toContain("PassportWorkspace");
    expect(passportPage).toContain('dynamic = "force-dynamic"');
    expect(passportPage).toContain("requirePageAthleteAccess");
    expect(passportPage).toContain("DEMO_ATHLETE_ID");
  });
});

describe("passport API routes are thin", () => {
  it("generate route delegates to service and enforces ownership", () => {
    const route = readFileSync(
      path.join(process.cwd(), "src/app/api/passport/generate/route.ts"),
      "utf8",
    );
    // Auth + ownership guards required on the private generate surface.
    expect(route).toContain("requireApiAthleteWrite");
    expect(route).toContain("resolvePrimaryOwnedAthleteId");
    expect(route).toContain("ownershipErrorResponse");
    expect(route).toContain('requireApiAthleteWrite(athleteId, "passport_config")');
    // The write is authorized by the resolved relationship, not the demo flag.
    expect(route).toContain("passportActorFromAccess(access, athleteId)");
    // Business logic stays in the passport service — route only orchestrates.
    expect(route).toContain("generateAthletePassport");
    expect(route).not.toContain("DEMO_ATHLETE_ID");
    expect(route).not.toMatch(/\bdb\.(select|insert|update|delete)\b/);
    expect(route).not.toContain("createPassportProofCards");
    expect(route).not.toContain("readinessScore");
    expect(route).not.toContain("athletePassports");
    // Bound growth to auth orchestration only (not arbitrary domain logic).
    expect(route.split("\n").length).toBeLessThan(75);
  });

  it("maps expected publication ineligibility to 4xx with a stable code", () => {
    const route = readFileSync(
      path.join(process.cwd(), "src/app/api/passport/publish/route.ts"),
      "utf8",
    );
    expect(route).toContain("isPassportPublicationEligibilityError");
    expect(route).toContain("error.httpStatus");
    expect(route).toContain("error.code");
    expect(route).not.toContain("readinessThreshold");
    expect(route).toContain("ownershipErrorResponse");
  });
});

describe("getPassportByShareToken", () => {
  const publishedPassport = {
    id: "passport-1",
    athleteId: "athlete-1",
    status: "published",
    displayName: "Demo Athlete",
    headline: "Headline",
    sport: "Football",
    primaryPosition: "WR",
    graduationYear: "2027",
    schoolName: "Demo High",
    bio: "Bio",
    athleteStory: "Story",
    strengths: ["Speed"],
    developmentFocus: ["Routes"],
    brandLane: "Underdog",
    recruitingFitSummary: "Fit",
    sponsorFitSummary: "Sponsor",
    readinessScore: 75,
  };

  function mockShareTokenDb(options: {
    link?: Record<string, unknown> | null;
    passport?: Record<string, unknown> | null;
    proofCards?: Record<string, unknown>[];
    publicEvidence?: Record<string, unknown>[];
  }) {
    let selectCall = 0;
    const update = vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    });
    const evidenceChain = {
      innerJoin: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          orderBy: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue(options.publicEvidence ?? []),
          }),
        }),
      }),
      where: vi.fn().mockResolvedValue(options.proofCards ?? []),
    };
    const select = vi.fn().mockImplementation(() => {
      selectCall++;
      if (selectCall === 1) {
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue(options.link ? [options.link] : []),
            }),
          }),
        };
      }
      if (selectCall === 2) {
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue(
                options.passport ? [options.passport] : [],
              ),
            }),
          }),
        };
      }
      return {
        from: vi.fn().mockReturnValue(evidenceChain),
      };
    });
    return { select, update } as never;
  }

  const activeLink = {
    id: "link-1",
    passportId: "passport-1",
    status: "active",
    audience: "demo",
    accessCount: 0,
    expiresAt: null,
  };

  it("returns not found for missing token", async () => {
    const { getPassportByShareToken } = await import("./get-passport-by-share-token");
    const db = mockShareTokenDb({ link: null });
    const result = await getPassportByShareToken(db, "missing-token");
    expect(result.found).toBe(false);
  });

  it("returns not found for expired status even with future expiresAt", async () => {
    const { getPassportByShareToken } = await import("./get-passport-by-share-token");
    const db = mockShareTokenDb({
      link: {
        ...activeLink,
        status: "expired",
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    const result = await getPassportByShareToken(db, "expired-token");
    expect(result.found).toBe(false);
  });

  it("returns not found for revoked token", async () => {
    const { getPassportByShareToken } = await import("./get-passport-by-share-token");
    const db = mockShareTokenDb({
      link: { ...activeLink, status: "revoked" },
    });
    const result = await getPassportByShareToken(db, "revoked-token");
    expect(result.found).toBe(false);
  });

  it("returns not found when expiresAt is in the past", async () => {
    const { getPassportByShareToken } = await import("./get-passport-by-share-token");
    const db = mockShareTokenDb({
      link: {
        ...activeLink,
        expiresAt: new Date(Date.now() - 1000),
      },
    });
    const result = await getPassportByShareToken(db, "past-expiry-token");
    expect(result.found).toBe(false);
  });

  it("resolves active non-expired token when passport is published", async () => {
    const { getPassportByShareToken } = await import("./get-passport-by-share-token");
    const db = mockShareTokenDb({
      link: activeLink,
      passport: publishedPassport,
      proofCards: [
        {
          id: "card-1",
          proofType: "performance",
          title: "Speed",
          summary: "40 time",
          metricLabel: "40yd",
          metricValue: "4.5",
          evidenceUrl: "https://example.com",
          confidenceScore: 90,
          createdAt: new Date(),
          visibility: "private_share",
          approvalStatus: "approved",
          proofKey: "speed",
          athleteId: "athlete-1",
          passportId: "passport-1",
          metadata: {},
          updatedAt: new Date(),
        },
      ],
    });
    const result = await getPassportByShareToken(db, "valid-token");
    expect(result.found).toBe(true);
    expect(result.passport?.displayName).toBe("Demo Athlete");
    expect(result.passport?.proofCards).toEqual([]);
    expect(result.passport?.publicEvidence).toEqual([]);
  });

  it("serves only the reviewed snapshot when a valid scope exists", async () => {
    const { getPassportByShareToken } = await import("./get-passport-by-share-token");
    const { buildApprovedShareScope } = await import("./approved-share-scope");
    const createdAt = new Date("2026-09-10T12:00:00.000Z");
    const included = {
      id: "card-1",
      athleteId: "athlete-1",
      passportId: "passport-1",
      proofKey: "speed",
      proofType: "performance" as const,
      title: "Speed",
      summary: "40 time",
      metricLabel: "40yd",
      metricValue: "4.5",
      evidenceUrl: "https://example.com",
      confidenceScore: 90,
      visibility: "private_share" as const,
      approvalStatus: "approved" as const,
      metadata: {},
      createdAt,
      updatedAt: createdAt,
    };
    const rejected = {
      ...included,
      id: "card-rejected",
      proofKey: "rejected",
      title: "MARKER_REJECTED_bravo",
      approvalStatus: "rejected" as const,
    };
    const scope = buildApprovedShareScope([included, rejected], {
      athleteId: "athlete-1",
      passportId: "passport-1",
      reviewedBy: "Preview Parent Cole",
      reviewedAt: createdAt,
    });
    const db = mockShareTokenDb({
      link: activeLink,
      passport: {
        ...publishedPassport,
        metadata: { approvedShareScope: scope },
      },
      proofCards: [
        { ...included, summary: "edited live", confidenceScore: 1 },
        rejected,
      ],
    });
    const result = await getPassportByShareToken(db, "valid-token");
    expect(result.found).toBe(true);
    expect(result.passport?.proofCards).toHaveLength(1);
    expect(result.passport?.proofCards[0]?.id).toBe("card-1");
    expect(result.passport?.proofCards[0]?.summary).toBe("40 time");
    expect(result.passport?.proofCards[0]?.confidenceScore).toBe(90);
  });

  it("includes share-safe evidence on a coach audience share", async () => {
    const { getPassportByShareToken } = await import("./get-passport-by-share-token");
    const db = mockShareTokenDb({
      link: { ...activeLink, audience: "coach" },
      passport: publishedPassport,
      proofCards: [],
      publicEvidence: [
        {
          id: "obs-1",
          label: "GPA value",
          valueNumber: 3.4,
          valueText: null,
          unit: "gpa",
          observedAt: new Date("2026-06-01T00:00:00.000Z"),
          source: "self_report",
        },
      ],
    });
    const result = await getPassportByShareToken(db, "coach-token");
    expect(result.found).toBe(true);
    expect(result.passport?.publicEvidence).toEqual([
      {
        id: "obs-1",
        label: "GPA value",
        value: "3.4",
        unit: "gpa",
        observedOn: "2026-06-01",
        verificationLabel: "Self-reported",
      },
    ]);
  });

  it("returns not found when passport is not published", async () => {
    const { getPassportByShareToken } = await import("./get-passport-by-share-token");
    const db = mockShareTokenDb({
      link: activeLink,
      passport: { ...publishedPassport, status: "draft" },
    });
    const result = await getPassportByShareToken(db, "draft-passport-token");
    expect(result.found).toBe(false);
  });

  it("returns empty proofCards when no share-safe cards exist", async () => {
    const { getPassportByShareToken } = await import("./get-passport-by-share-token");
    const db = mockShareTokenDb({
      link: activeLink,
      passport: publishedPassport,
      proofCards: [],
    });
    const result = await getPassportByShareToken(db, "no-cards-token");
    expect(result.found).toBe(true);
    expect(result.passport?.proofCards).toEqual([]);
  });

  it("does not fallback to arbitrary athlete proof cards", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/passport/get-passport-by-share-token.ts"),
      "utf8",
    );
    expect(source).not.toContain("passportProofCards.athleteId");
    expect(source).toContain("proofCardsForPublicShare");
    expect(source).toContain('link.status !== "active"');
  });

  it("exposes only public-safe proof card fields", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/passport/get-passport-by-share-token.ts"),
      "utf8",
    );
    expect(source).toContain("id: card.id");
    expect(source).toContain("proofType: card.proofType");
    expect(source).toContain("evidenceUrl: card.evidenceUrl");
    expect(source).toContain("confidenceScore: card.confidenceScore");
    expect(source).not.toMatch(/metadata:\s*card\.metadata/);
    expect(source).not.toMatch(/sourceId:\s*card\.sourceId/);
    expect(source).not.toMatch(/approvalStatus:\s*card\.approvalStatus/);
  });
});

describe("createPassportShareLink", () => {
  function mockShareLinkDb(passport: Record<string, unknown>) {
    const select = vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([passport]),
        }),
      }),
    });
    const insert = vi.fn().mockReturnValue({
      values: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([{ id: "link-1" }]),
      }),
    });
    return { select, insert } as never;
  }

  const publishedPassport = {
    id: "passport-1",
    athleteId: "athlete-1",
    status: "published",
    visibility: "private_share",
    approvalStatus: "approved",
    humanReviewRequired: true,
    displayName: "Demo Athlete",
    metadata: {
      approvedShareScope: {
        version: 1,
        reviewedAt: "2026-09-10T12:00:00.000Z",
        reviewedBy: "Preview Parent Cole",
        cards: [],
      },
    },
  };

  it("blocks approved-but-unpublished passport", async () => {
    const { createPassportShareLink } = await import("./create-passport-share-link");
    const db = mockShareLinkDb({
      ...publishedPassport,
      status: "pending_review",
      approvalStatus: "approved",
    });
    await expect(
      createPassportShareLink(db, {
        athleteId: "athlete-1",
        passportId: "passport-1",
        audience: "coach",
      }),
    ).rejects.toThrow("Passport must be published before creating share links");
  });

  it("requires an explicit share audience", async () => {
    const { createPassportShareLink } = await import("./create-passport-share-link");
    const db = mockShareLinkDb(publishedPassport);
    await expect(
      createPassportShareLink(db, {
        athleteId: "athlete-1",
        passportId: "passport-1",
      } as never),
    ).rejects.toThrow("Share audience must be selected explicitly");
  });

  it("blocks published passports that have no reviewed proof-card scope", async () => {
    const { createPassportShareLink } = await import("./create-passport-share-link");
    const db = mockShareLinkDb({
      ...publishedPassport,
      metadata: {},
    });
    await expect(
      createPassportShareLink(db, {
        athleteId: "athlete-1",
        passportId: "passport-1",
        audience: "coach",
      }),
    ).rejects.toThrow("Review required before sharing");
  });

  it("allows published passport to create share link", async () => {
    const { createPassportShareLink } = await import("./create-passport-share-link");
    const db = mockShareLinkDb(publishedPassport);
    const result = await createPassportShareLink(db, {
      athleteId: "athlete-1",
      passportId: "passport-1",
      audience: "coach",
    });
    expect(result.shareToken).toBeTruthy();
    expect(result.sharePath).toMatch(/^\/passport\/share\//);
  });

  it("resolves 7-day share expiry and rejects past dates", async () => {
    const { resolveShareExpiresAt } = await import("./create-passport-share-link");
    const inSevenDays = resolveShareExpiresAt({ expiresInDays: 7 });
    expect(inSevenDays).toBeInstanceOf(Date);
    expect(inSevenDays!.getTime()).toBeGreaterThan(Date.now());
    expect(() =>
      resolveShareExpiresAt({ expiresAt: new Date(Date.now() - 1000) }),
    ).toThrow(/future/i);
  });

  it("blocks archived passport", async () => {
    const { createPassportShareLink } = await import("./create-passport-share-link");
    const db = mockShareLinkDb({
      ...publishedPassport,
      status: "archived",
    });
    await expect(
      createPassportShareLink(db, {
        athleteId: "athlete-1",
        passportId: "passport-1",
        audience: "coach",
      }),
    ).rejects.toThrow("Archived passport cannot create share links");
  });

  it("blocks rejected passport", async () => {
    const { createPassportShareLink } = await import("./create-passport-share-link");
    const db = mockShareLinkDb({
      ...publishedPassport,
      approvalStatus: "rejected",
    });
    await expect(
      createPassportShareLink(db, {
        athleteId: "athlete-1",
        passportId: "passport-1",
        audience: "coach",
      }),
    ).rejects.toThrow("Rejected passport cannot create share links");
  });
});

describe("share proof card privacy (source contract)", () => {
  it("filters share proof through the reviewed scope, not live approvalStatus alone", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/passport/get-passport-by-share-token.ts"),
      "utf8",
    );
    expect(source).toContain("eq(passportProofCards.passportId, passport.id)");
    expect(source).toContain("proofCardsForPublicShare");
    expect(source).toContain("parseApprovedShareScope");
    expect(source).toContain("publicEvidence");
    expect(source).toContain('link.status !== "active"');
    expect(source).not.toContain("passportProofCards.athleteId");
  });
});

describe("production mutation guard", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("blocks passport mutations in production without flag", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", "");
    const { assertDemoMutationAllowed } = await import("@/lib/dev/mvp-guards");
    expect(() => assertDemoMutationAllowed()).toThrow("Demo mutations are disabled");
  });
});

describe("revokePassportShareLink", () => {
  it("marks active links revoked", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", "true");
    const update = vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    });
    const select = vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([
            {
              id: "link-1",
              athleteId: "athlete-1",
              status: "active",
              metadata: {},
            },
          ]),
        }),
      }),
    });
    const { revokePassportShareLink } = await import("./revoke-passport-share-link");
    const result = await revokePassportShareLink(
      { select, update } as never,
      { athleteId: "athlete-1", shareLinkId: "link-1" },
    );
    expect(result.status).toBe("revoked");
    expect(update).toHaveBeenCalled();
  });
});

describe("Sprint 4 compatibility", () => {
  it("orchestration still uses assertDemoMutationAllowed", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/orchestration/run-houze-gm-orchestration.ts"),
      "utf8",
    );
    expect(source).toContain("assertDemoMutationAllowed");
  });

  it("complete-action module unchanged in guard pattern", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/autopilot/complete-action.ts"),
      "utf8",
    );
    expect(source).toContain("completeAutopilotAction");
  });
});
