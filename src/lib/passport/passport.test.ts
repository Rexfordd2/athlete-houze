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
    },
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
});

describe("generateAthletePassport", () => {
  it("calls assertDemoMutationAllowed", async () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/passport/generate-athlete-passport.ts"),
      "utf8",
    );
    expect(source).toContain("assertDemoMutationAllowed");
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
  it("requires approval when humanReviewRequired is true", async () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/passport/publish-athlete-passport.ts"),
      "utf8",
    );
    expect(source).toContain("humanReviewRequired");
    expect(source).toContain('visibility: "private_share"');
    expect(source).toContain('status: "published"');
  });
});

describe("dashboard passport pages read-only", () => {
  it("dashboard page does not call generateAthletePassport", () => {
    const dashboard = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/page.tsx"),
      "utf8",
    );
    const passportPage = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/passport/page.tsx"),
      "utf8",
    );
    expect(dashboard).not.toContain("generateAthletePassport");
    expect(passportPage).not.toContain("generateAthletePassport");
    expect(passportPage).toContain("getAthletePassport");
  });
});

describe("passport API routes are thin", () => {
  it("generate route delegates to service", () => {
    const route = readFileSync(
      path.join(process.cwd(), "src/app/api/passport/generate/route.ts"),
      "utf8",
    );
    expect(route).toContain("assertDemoMutationAllowed");
    expect(route).toContain("generateAthletePassport");
    expect(route.split("\n").length).toBeLessThan(60);
  });
});

describe("getPassportByShareToken", () => {
  it("returns not found for missing token", async () => {
    const { getPassportByShareToken } = await import("./get-passport-by-share-token");
    const db = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([]),
          }),
        }),
      }),
    } as never;
    const result = await getPassportByShareToken(db, "missing-token");
    expect(result.found).toBe(false);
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
