import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildOrchestrationContext } from "./build-orchestration-context";
import { selectSpecialistAgents } from "./select-specialist-agents";
import type { OrchestrationContext } from "./types";

const migrationPath = path.join(
  process.cwd(),
  "src/db/migrations/0004_fix_action_conflict_index.sql",
);

describe("0004_fix_action_conflict_index migration", () => {
  it("drops and recreates non-partial unique index on plan_id, action_key", () => {
    const sql = readFileSync(migrationPath, "utf8");

    expect(sql).toContain('DROP INDEX IF EXISTS "autopilot_actions_plan_action_key_unique"');
    expect(sql).toContain(
      'CREATE UNIQUE INDEX "autopilot_actions_plan_action_key_unique"',
    );
    expect(sql).toContain('ON "autopilot_actions" ("plan_id", "action_key")');
    expect(sql).not.toMatch(/WHERE\s/i);
  });
});

describe("updateAutopilotActionStatus completion guard", () => {
  it("rejects completed status — must use completeAutopilotAction", async () => {
    const { updateAutopilotActionStatus } = await import(
      "@/lib/autopilot/update-action-status"
    );
    const db = {
      update: vi.fn(),
    };

    await expect(
      updateAutopilotActionStatus(
        db as never,
        {
          userId: "00000000-0000-4000-8000-000000000001",
          athleteId: "00000000-0000-4000-8000-000000000003",
          relationshipId: "00000000-0000-4000-8000-000000000002",
        },
        "action-1",
        "completed",
      ),
    ).rejects.toThrow("completeAutopilotAction");
    expect(db.update).not.toHaveBeenCalled();
  });
});

describe("awardAlumniImpactCredit concurrent duplicate handling", () => {
  it("uses onConflictDoNothing and returns existing credit on race", async () => {
    const { awardAlumniImpactCredit } = await import(
      "@/lib/alumni/award-alumni-impact-credit"
    );

    const select = vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([{ id: "credit-race" }]),
        }),
      }),
    });

    const insert = vi.fn().mockReturnValue({
      values: vi.fn().mockReturnValue({
        onConflictDoNothing: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([]),
        }),
      }),
    });

    const db = { select, insert } as never;

    const result = await awardAlumniImpactCredit(db, {
      athleteId: "athlete-1",
      alumniFundId: "fund-1",
      sourceActionId: "action-1",
      unlockKey: "alumni-growth-credit-v1",
      reason: "Eligible unlock",
    });

    expect(result.existing).toBe(true);
    expect(result.creditId).toBe("credit-race");
    expect(result.unlockKey).toBe("alumni-growth-credit-v1");
    expect(insert).toHaveBeenCalled();
  });
});

function mockOrchestrationContext(
  overrides: Partial<OrchestrationContext> = {},
): OrchestrationContext {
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
    athleteGraph: {
      athleteId: "athlete-1",
      displayName: "Demo Athlete",
      gradYear: 2027,
      archetype: "Slot WR",
      brandLane: "Underdog",
      goals: [],
      strengths: ["speed"],
      weaknesses: ["release"],
      targetOffenseStyles: ["spread"],
      sponsorFitCategories: ["recovery"],
      targetSchoolNames: [],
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
      profile: null,
      brand: null,
      performance: {
        assessments: [],
        movementMetrics: [],
        gamespeedScores: [],
        trainingSessions: [],
        recoveryLogs: [],
      },
      content: { assets: [], posts: [], metrics: [] },
      recruiting: { targets: [], outreach: [] },
      brandOpportunity: {
        sponsorCategories: [],
        opportunityScores: [],
        campaigns: [],
        deliverables: [],
        approvals: [],
        payments: [],
        alumniFunds: [],
        alumniCredits: [],
      },
      reports: { weeklyReports: [] },
      agents: { recentRuns: [] },
      plans: { recentPlans: [] },
      builtAt: new Date().toISOString(),
    },
    latestGraphSnapshot: null,
    momentumScores: {
      performance: {
        score: 35,
        status: "weak",
        explanation: "Low",
        topSignals: [],
        nextBestAction: "Train",
      },
      content: {
        score: 35,
        status: "weak",
        explanation: "Low",
        topSignals: [],
        nextBestAction: "Capture",
      },
      audience: {
        score: 50,
        status: "building",
        explanation: "Mid",
        topSignals: [],
        nextBestAction: "Post",
      },
      recruiting: {
        score: 30,
        status: "weak",
        explanation: "Low",
        topSignals: [],
        nextBestAction: "Outreach",
      },
      opportunity: {
        score: 40,
        status: "building",
        explanation: "Mid",
        topSignals: [],
        nextBestAction: "Unlock",
      },
    },
    scoreDeltas: {},
    todayPlan: null,
    currentActions: [],
    completedActions: [],
    reviewQueue: [],
    recentAgentRuns: [],
    recentOrchestrationRuns: [],
    recentWeeklyReview: null,
    alumniImpactStatus: {
      status: "in_progress",
      unlockCondition: "4 posts",
      currentCredits: 1,
      contentAssetCount: 1,
      approvedPostCount: 0,
      unlockKey: "alumni-growth-credit-v1",
    },
    riskFlags: [],
    missingDataFlags: [
      "no_recent_performance_assessment",
      "no_recent_content_asset",
      "no_recruiting_targets",
      "no_completed_actions_this_week",
    ],
    ...overrides,
  };
}

describe("buildOrchestrationContext", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("is read-only — no insert/update/delete calls", async () => {
    const insert = vi.fn();
    const update = vi.fn();
    const deleteFn = vi.fn();

    const selectChain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([]),
      innerJoin: vi.fn().mockReturnThis(),
    };
    selectChain.from.mockReturnValue(selectChain);
    selectChain.where.mockReturnValue(selectChain);
    selectChain.orderBy.mockReturnValue(selectChain);
    selectChain.innerJoin.mockReturnValue(selectChain);

    const db = {
      select: vi.fn().mockReturnValue(selectChain),
      insert,
      update,
      delete: deleteFn,
    } as never;

    vi.spyOn(
      await import("@/lib/athlete-graph/get-athlete-graph"),
      "getAthleteGraph",
    ).mockResolvedValue({
      context: mockOrchestrationContext().athleteGraph,
      momentum: mockOrchestrationContext().momentumScores,
      latestSnapshotAt: null,
      todayPlan: null,
      planHistory: [],
    });

    vi.spyOn(
      await import("@/lib/reviews/get-review-queue"),
      "getReviewQueue",
    ).mockResolvedValue([]);

    await expect(buildOrchestrationContext(db, "athlete-1")).rejects.toThrow(
      "Athlete not found",
    );

    expect(insert).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(deleteFn).not.toHaveBeenCalled();
  });
});

describe("selectSpecialistAgents", () => {
  it("chooses performance and content agents from low momentum and missing flags", () => {
    const ctx = mockOrchestrationContext();
    const selections = selectSpecialistAgents(ctx);
    const agentIds = selections.map((s) => s.agentId);

    expect(agentIds).toContain("houze-gm");
    expect(agentIds).toContain("performance-diagnosis");
    expect(agentIds).toContain("training-prescription");
    expect(agentIds).toContain("content-director");
    expect(agentIds).toContain("growth-agent");
    expect(agentIds.some((id) =>
      ["school-fit-scout", "recruiting-outreach"].includes(id),
    )).toBe(true);
  });

  it("limits specialists to 6 unless forceFullRun", () => {
    const ctx = mockOrchestrationContext({
      reviewQueue: [
        {
          id: "1",
          type: "autopilot_action",
          title: "Review",
          summary: "Needs review",
          approvalStatus: "needs_review",
          humanReviewRequired: true,
          createdAt: new Date(),
        },
      ],
      riskFlags: ["Pending review"],
    });

    const selections = selectSpecialistAgents(ctx);
    const nonGm = selections.filter((s) => s.agentId !== "houze-gm");
    expect(nonGm.length).toBeLessThanOrEqual(6);
  });
});

describe("runHouzeGmOrchestration", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("creates orchestration_run and stores failed status with redacted error", async () => {
    const insertValues = vi.fn().mockReturnValue({
      returning: vi.fn().mockResolvedValue([{ id: "run-1" }]),
    });
    const updateSet = vi.fn().mockReturnValue({
      where: vi.fn().mockResolvedValue(undefined),
    });

    const db = {
      insert: vi.fn().mockReturnValue({ values: insertValues }),
      update: vi.fn().mockReturnValue({ set: updateSet }),
    } as never;

    vi.doMock("@/lib/dev/mvp-guards", async (importOriginal) => {
      const actual = await importOriginal<typeof import("@/lib/dev/mvp-guards")>();
      return {
        ...actual,
        assertDemoMutationAllowed: vi.fn(),
        redactProductionError: vi.fn(() => "Orchestration failed"),
      };
    });

    vi.doMock("./build-orchestration-context", () => ({
      buildOrchestrationContext: vi
        .fn()
        .mockRejectedValue(new Error("DATABASE_URL secret leak")),
    }));

    const { runHouzeGmOrchestration } = await import("./run-houze-gm-orchestration");

    await expect(
      runHouzeGmOrchestration(db, {
        athleteId: "athlete-1",
        runType: "manual",
      }),
    ).rejects.toThrow();

    expect(insertValues).toHaveBeenCalled();
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "failed",
        errorMessage: "Orchestration failed",
      }),
    );
  });
});

describe("createOrchestratedActions idempotency", () => {
  it("uses deterministic action keys and onConflictDoNothing", async () => {
    const onConflictDoNothing = vi.fn().mockResolvedValue(undefined);
    const insertValues = vi.fn().mockReturnValue({ onConflictDoNothing });
    const select = vi
      .fn()
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([{ id: "plan-1" }]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([]),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([
            { id: "action-new", actionKey: "gm-training-focus" },
          ]),
        }),
      });

    vi.spyOn(
      await import("@/lib/autopilot/generate-plan"),
      "generateAutopilotPlan",
    ).mockResolvedValue({} as never);

    const db = {
      select,
      insert: vi.fn().mockReturnValue({ values: insertValues }),
    } as never;

    const { createOrchestratedActions } = await import("./create-orchestrated-actions");

    const result = await createOrchestratedActions(db, "athlete-1", "run-1", [
      {
        actionKey: "gm-training-focus",
        category: "training",
        priority: "high",
        title: "Train",
        description: "Focus",
        sourceAgentId: "training-prescription",
        reason: "Weak performance",
        humanReviewRequired: false,
        approvalStatus: "draft",
      },
    ]);

    expect(onConflictDoNothing).toHaveBeenCalled();
    expect(result.createdActionIds).toContain("action-new");
  });
});

describe("generateWeeklyAutopilotReview", () => {
  it("skips overwrite when review is approved", async () => {
    const update = vi.fn();
    const db = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([
              { id: "review-1", approvalStatus: "approved" },
            ]),
          }),
        }),
      }),
      update,
      insert: vi.fn(),
    } as never;

    const { generateWeeklyAutopilotReview } = await import(
      "./generate-weekly-autopilot-review"
    );

    const ctx = mockOrchestrationContext();
    const result = await generateWeeklyAutopilotReview(db, "athlete-1", null, ctx, {
      headline: "Week",
      executiveSummary: "Summary",
      wins: [],
      risks: [],
      parentSummary: "Parent",
      operatorNotes: "Notes",
      topPriorities: ["a", "b", "c"],
      recommendedActions: [],
      opportunityUnlocks: [],
    });

    expect(result.skipped).toBe(true);
    expect(update).not.toHaveBeenCalled();
  });
});

describe("createNotificationDrafts", () => {
  it("creates draft messages without external side effects", async () => {
    const returning = vi.fn().mockResolvedValue([
      { id: "draft-1" },
      { id: "draft-2" },
      { id: "draft-3" },
    ]);
    const values = vi.fn().mockReturnValue({ returning });
    const insert = vi.fn().mockReturnValue({ values });

    const db = { insert } as never;

    const { createNotificationDrafts } = await import("./create-notification-drafts");

    const result = await createNotificationDrafts(db, "athlete-1", "run-1", {
      headline: "Demo — Athlete",
      executiveSummary: "Summary",
      topPriorities: ["Train", "Capture"],
      selectedSpecialists: [],
      recommendedActions: [],
      risks: ["Risk 1"],
      wins: ["Win 1"],
      parentSummary: "Parent safe summary",
      operatorNotes: "Review queue clear",
      opportunityUnlocks: [],
      humanReviewRequired: true,
    });

    expect(result.draftIds).toHaveLength(3);
    expect(values).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ audience: "parent", status: "draft" }),
        expect.objectContaining({ audience: "athlete", status: "draft" }),
        expect.objectContaining({ audience: "operator", status: "draft" }),
      ]),
    );
  });
});

describe("orchestration API route", () => {
  it("is thin and delegates to runHouzeGmOrchestration", async () => {
    const routeSource = readFileSync(
      path.join(process.cwd(), "src/app/api/orchestration/run/route.ts"),
      "utf8",
    );

    expect(routeSource).toContain("runHouzeGmOrchestration");
    expect(routeSource).toContain("assertDemoMutationAllowed");
    expect(routeSource).not.toMatch(/buildOrchestrationContext/);
  });
});

describe("production mutation guard blocks orchestration", () => {
  it("runHouzeGmOrchestration calls assertDemoMutationAllowed", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/orchestration/run-houze-gm-orchestration.ts"),
      "utf8",
    );
    expect(source).toContain("assertDemoMutationAllowed");
  });

  it("orchestration actions call assertDemoMutationAllowed", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/app/actions/orchestration-actions.ts"),
      "utf8",
    );
    expect(source).toContain("assertDemoMutationAllowed");
  });
});

describe("updateActionStatus server action completion guard", () => {
  // Next.js server-action dynamic import is paid on first load. Measured
  // ~15s under a full Windows vitest run; 15s left no remaining budget.
  it(
    "rejects completed status — must use completeAction",
    async () => {
      const { updateActionStatus } = await import("@/app/actions/autopilot-actions");

      const result = await updateActionStatus("action-1", "completed");

      expect(result.success).toBe(false);
      expect(result.error).toContain("completeAutopilotAction");
    },
    30_000,
  );
});

describe("generateWeeklyReviewAction service boundary", () => {
  it("delegates to runHouzeGmOrchestration without direct orchestration business logic", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/app/actions/orchestration-actions.ts"),
      "utf8",
    );

    const fnBody = source.slice(
      source.indexOf("export async function generateWeeklyReviewAction"),
      source.indexOf("export async function generateWeeklyReviewAction") + 1200,
    );

    expect(fnBody).toContain("runHouzeGmOrchestration");
    expect(fnBody).toContain('triggerSource: "dashboard_weekly_review_action"');
    expect(fnBody).toContain("createWeeklyReview: true");
    expect(fnBody).toContain("createActions: false");
    expect(fnBody).not.toContain("buildOrchestrationContext");
    expect(fnBody).not.toContain("selectSpecialistAgents");
    expect(fnBody).not.toContain("runSpecialistAgents");
    expect(fnBody).not.toContain("generateWeeklyAutopilotReview");
  });
});

describe("production mutation guard blocks orchestration behavior", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("rejects orchestration when ENABLE_DEMO_MUTATIONS is not true in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", undefined);
    vi.resetModules();

    const { assertDemoMutationsAllowed, DemoMutationBlockedError } = await import(
      "@/lib/dev/mvp-guards"
    );

    expect(() => assertDemoMutationsAllowed()).toThrow(DemoMutationBlockedError);
  });
});

describe("orchestration write phase transaction", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("rolls back write phase on failure and marks run failed outside transaction", async () => {
    const insertValues = vi.fn().mockReturnValue({
      returning: vi.fn().mockResolvedValue([{ id: "run-1" }]),
    });
    const updateSet = vi.fn().mockReturnValue({
      where: vi.fn().mockResolvedValue(undefined),
    });

    const transaction = vi.fn().mockRejectedValue(new Error("write phase failed"));

    const db = {
      insert: vi.fn().mockReturnValue({ values: insertValues }),
      update: vi.fn().mockReturnValue({ set: updateSet }),
      transaction,
    } as never;

    vi.doMock("@/lib/dev/mvp-guards", async (importOriginal) => {
      const actual = await importOriginal<typeof import("@/lib/dev/mvp-guards")>();
      return {
        ...actual,
        assertDemoMutationAllowed: vi.fn(),
        redactProductionError: vi.fn(() => "Orchestration failed"),
      };
    });

    vi.doMock("./create-orchestrated-actions", async (importOriginal) => {
      const actual =
        await importOriginal<typeof import("./create-orchestrated-actions")>();
      return {
        ...actual,
        ensureOrchestrationPlan: vi.fn().mockResolvedValue(undefined),
      };
    });

    vi.doMock("./build-orchestration-context", () => ({
      buildOrchestrationContext: vi.fn().mockResolvedValue(mockOrchestrationContext()),
    }));

    vi.doMock("./select-specialist-agents", () => ({
      selectSpecialistAgents: vi.fn().mockReturnValue([]),
    }));

    vi.doMock("./synthesize-houze-gm-output", () => ({
      runSpecialistAgents: vi.fn().mockResolvedValue({}),
      synthesizeHouzeGmOutput: vi.fn().mockResolvedValue({
        headline: "Test",
        executiveSummary: "Summary",
        topPriorities: ["Train"],
        selectedSpecialists: [],
        recommendedActions: [
          {
            actionKey: "gm-training-focus",
            category: "training",
            priority: "high",
            title: "Train",
            description: "Focus",
            sourceAgentId: "training-prescription",
            reason: "Weak",
            humanReviewRequired: false,
            approvalStatus: "draft",
          },
        ],
        risks: [],
        wins: [],
        parentSummary: "Parent",
        operatorNotes: "Notes",
        opportunityUnlocks: [],
        humanReviewRequired: true,
      }),
    }));

    const { runHouzeGmOrchestration } = await import("./run-houze-gm-orchestration");

    await expect(
      runHouzeGmOrchestration(db, {
        athleteId: "athlete-1",
        runType: "manual",
      }),
    ).rejects.toThrow("write phase failed");

    expect(transaction).toHaveBeenCalled();
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "failed",
        errorMessage: "Orchestration failed",
      }),
    );
  });
});

describe("generateWeeklyAutopilotReview get-or-create conflict", () => {
  it("returns existing review id on insert conflict without overwriting approved", async () => {
    const update = vi.fn();
    const db = {
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([
                { id: "review-conflict", approvalStatus: "needs_review" },
              ]),
            }),
          }),
        }),
      update,
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          onConflictDoNothing: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([]),
          }),
        }),
      }),
    } as never;

    const { generateWeeklyAutopilotReview } = await import(
      "./generate-weekly-autopilot-review"
    );

    const ctx = mockOrchestrationContext();
    const result = await generateWeeklyAutopilotReview(db, "athlete-1", "run-1", ctx, {
      headline: "Week",
      executiveSummary: "Summary",
      wins: [],
      risks: [],
      parentSummary: "Parent",
      operatorNotes: "Notes",
      topPriorities: ["a", "b", "c"],
      recommendedActions: [],
      opportunityUnlocks: [],
    });

    expect(result.reviewId).toBe("review-conflict");
    expect(result.created).toBe(false);
    expect(update).not.toHaveBeenCalled();
  });
});

describe("createNotificationDrafts invariants", () => {
  it("does not call external fetch/send/email/SMS functions", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/orchestration/create-notification-drafts.ts"),
      "utf8",
    );

    expect(source).not.toMatch(/\bfetch\s*\(/);
    expect(source).not.toMatch(/\bsend\s*\(/);
    expect(source).not.toMatch(/\bemail\s*\(/);
    expect(source).not.toMatch(/\bSMS\b/);
    expect(source).not.toMatch(/\bsms\s*\(/i);
  });
});

describe("dashboard render does not run orchestration automatically", () => {
  it("page.tsx does not run or load orchestration on Home", () => {
    const pageSource = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/page.tsx"),
      "utf8",
    );

    expect(pageSource).not.toContain("getLatestOrchestration");
    expect(pageSource).not.toContain("runHouzeGmOrchestration");
    expect(pageSource).not.toContain("runManualOrchestrationAction");
  });
});

