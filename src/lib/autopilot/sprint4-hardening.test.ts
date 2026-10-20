import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ACTION_KEYS, buildActionDrafts } from "@/lib/autopilot/create-actions-from-plan";
import { autopilotPlanOutputSchema } from "@/lib/autopilot/schemas";

const fixturePlan = autopilotPlanOutputSchema.parse({
  focus: "Performance separation",
  trainingMission: {
    whatToTrain: "Complete first-step angle release progression",
    whyItMatters: "Improves separation",
    howToTrainIt: "Release reps → angle cones (45 min)",
    playStyleConnection: "Spread slot",
    expectedOutcome: "Performance +2",
  },
  contentMission: {
    whatToCapture: "Film bad rep → correction → improved rep from side angle",
    cameraAngle: "Side angle",
    hook: "Watch the fix",
    caption: "Rep to rep",
    repurposeUses: ["IG Reel"],
  },
  recruitingMission: {
    schoolFitReason: "Oregon spread fit",
    messageDraft: "Coach — film attached",
    followUpDate: "2026-07-06",
  },
  opportunityMission: {
    currentUnlockCondition: "Mock recovery sponsor post",
    sponsorOrAlumniFit: "Recovery · Alumni",
    nextStep: "Complete mock recovery sponsor post",
    alumniImpactUnlock: {
      currentCredits: 2,
      unlockCondition: "4 brand-safe posts + 1 parent-approved clip",
      status: "in_progress",
      potentialUses: ["Training credit"],
    },
  },
  parentSummary: "Review weekly summary",
  generatedAt: new Date().toISOString(),
  confidenceScore: 0.85,
  humanReviewRequired: true,
  approvalStatus: "needs_review",
});

const TEST_ACTOR = {
  userId: "00000000-0000-4000-8000-000000000001",
  athleteId: "athlete-1",
  relationshipId: "00000000-0000-4000-8000-000000000002",
};

/** The actor's relationship row is still active and share-locked. */
function lockedRelationship() {
  return vi.fn().mockResolvedValue([{ id: TEST_ACTOR.relationshipId }]);
}

describe("createActionsFromPlan", () => {
  it("builds deterministic spec action keys for each mission category", () => {
    const drafts = buildActionDrafts(fixturePlan, { includeRecovery: true });
    const keys = drafts.map((draft) => draft.actionKey);

    expect(keys).toEqual([
      ACTION_KEYS.training,
      ACTION_KEYS.content,
      ACTION_KEYS.recruiting,
      ACTION_KEYS.fitmap,
      ACTION_KEYS.opportunity,
      ACTION_KEYS.recovery,
      ACTION_KEYS.parent,
    ]);
  });

  it("uses onConflictDoNothing and reports created vs existing counts", async () => {
    const insert = vi.fn().mockReturnValue({
      values: vi.fn().mockReturnValue({
        onConflictDoNothing: vi.fn().mockResolvedValue(undefined),
      }),
    });
    const select = vi
      .fn()
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([{ actionKey: ACTION_KEYS.training }]),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([
            { id: "action-1", actionKey: ACTION_KEYS.training },
            { id: "action-2", actionKey: ACTION_KEYS.content },
          ]),
        }),
      });
    const db = { insert, select } as never;

    const { createActionsFromPlan } = await import("@/lib/autopilot/create-actions-from-plan");
    const result = await createActionsFromPlan(db, "athlete-1", "plan-1", fixturePlan);

    expect(insert).toHaveBeenCalledTimes(1);
    expect(result.actions).toHaveLength(2);
    expect(result.existingCount).toBe(1);
    expect(result.createdCount).toBe(1);
  });

  it("syncs unfinished drafts without deleting completed action identities", async () => {
    const insert = vi.fn().mockReturnValue({
      values: vi.fn().mockReturnValue({
        onConflictDoNothing: vi.fn().mockResolvedValue(undefined),
      }),
    });
    const update = vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    });
    const completed = {
      id: "completed-training",
      actionKey: ACTION_KEYS.training,
      status: "completed",
      completedAt: new Date(),
      approvalStatus: "draft",
      metadata: { trainingSessionId: "session-1" },
    };
    const todo = {
      id: "todo-content",
      actionKey: ACTION_KEYS.content,
      status: "todo",
      completedAt: null,
      approvalStatus: "draft",
      metadata: {},
    };
    const select = vi
      .fn()
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([completed, todo]),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([completed, todo]),
        }),
      });
    const db = { insert, select, update, delete: vi.fn() } as never;
    const { syncActionsFromPlan } = await import("@/lib/autopilot/create-actions-from-plan");
    const result = await syncActionsFromPlan(db, "athlete-1", "plan-1", fixturePlan);

    expect((db as { delete: ReturnType<typeof vi.fn> }).delete).not.toHaveBeenCalled();
    expect(result.actions.some((row) => row.id === "completed-training")).toBe(true);
    expect(update).toHaveBeenCalled();
  });
});

describe("generateAutopilotPlan idempotency", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns existing plan for athlete/day without inserting a duplicate", async () => {
    const existingPlan = {
      id: "plan-existing",
      planJson: fixturePlan,
      approvalStatus: "needs_review",
    };

    const select = vi.fn().mockReturnValueOnce({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([existingPlan]),
        }),
      }),
    });

    const insert = vi.fn();
    const createActionsFromPlan = vi.fn().mockResolvedValue({
      actions: [
        {
          id: "action-1",
          status: "todo",
          actionKey: "training-primary",
        },
      ],
      createdCount: 0,
      existingCount: 1,
    });

    vi.doMock("@/lib/autopilot/create-actions-from-plan", () => ({
      createActionsFromPlan,
      syncActionsFromPlan: vi.fn(),
      ACTION_KEYS: {
        training: "training-primary",
        content: "content-capture",
        recruiting: "recruiting-outreach",
        fitmap: "recruiting-fitmap-review",
        opportunity: "opportunity-unlock",
        recovery: "recovery-support",
        parent: "parent-review",
      },
    }));

    const { generateAutopilotPlan } = await import("@/lib/autopilot/generate-plan");
    const plan = await generateAutopilotPlan({ select, insert } as never, "athlete-1");

    expect(plan.focus).toBe(fixturePlan.focus);
    expect(insert).not.toHaveBeenCalled();
    expect(createActionsFromPlan).toHaveBeenCalled();
  });
});

describe("completeAutopilotAction", () => {
  it("rejects review-required actions unless approved", async () => {
    const action = {
      id: "action-1",
      athleteId: "athlete-1",
      status: "todo",
      humanReviewRequired: true,
      approvalStatus: "needs_review",
      category: "recruiting",
      metadata: {},
      title: "Send message",
      description: "Draft",
    };

    const tx = {
      execute: lockedRelationship(),
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            for: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([action]),
            }),
          }),
        }),
      }),
    };

    const db = {
      transaction: vi.fn(async (callback: (innerTx: unknown) => Promise<unknown>) =>
        callback(tx),
      ),
    } as never;

    const { completeAutopilotAction } = await import("@/lib/autopilot/complete-action");
    await expect(completeAutopilotAction(db, TEST_ACTOR, "action-1")).rejects.toThrow(
      "Action requires human review approval before completion",
    );
  });

  it("allows completion after approval", async () => {
    vi.resetModules();
    vi.doMock("@/lib/athlete-graph/create-graph-snapshot", () => ({
      createGraphSnapshot: vi.fn().mockResolvedValue({
        snapshotId: "snap-1",
        momentum: {
          performance: { score: 55, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          content: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          audience: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          recruiting: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          opportunity: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
        },
        previousMomentum: {
          performance: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          content: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          audience: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          recruiting: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          opportunity: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
        },
      }),
      computeScoreDeltas: vi.fn().mockReturnValue({
        performance: 5,
        content: 0,
        audience: 0,
        recruiting: 0,
        opportunity: 0,
      }),
    }));

    const action = {
      id: "action-1",
      athleteId: "athlete-1",
      status: "in_progress",
      humanReviewRequired: true,
      approvalStatus: "approved",
      category: "training",
      metadata: {},
      title: "Train",
      description: "Drill",
      planId: null,
    };

    const update = vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([{ ...action, status: "completed" }]),
        }),
      }),
    });

    const insert = vi.fn().mockReturnValue({
      values: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([{ id: "session-1" }]),
      }),
    });

    const tx = {
      execute: lockedRelationship(),
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              for: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([action]),
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              orderBy: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([]),
              }),
            }),
          }),
        }),
      insert,
      update,
    };

    const db = {
      transaction: vi.fn(async (callback: (innerTx: unknown) => Promise<unknown>) =>
        callback(tx),
      ),
    } as never;

    const { completeAutopilotAction } = await import("@/lib/autopilot/complete-action");
    const result = await completeAutopilotAction(db, TEST_ACTOR, "action-1");

    expect(result.newSnapshotId).toBe("snap-1");
    expect(result.scoreDeltas.performance).toBe(5);
    expect(result.reviewEventsCreated.length).toBeGreaterThan(0);
  });

  it("rejects double completion", async () => {
    vi.resetModules();
    vi.doMock("@/lib/athlete-graph/create-graph-snapshot", () => ({
      createGraphSnapshot: vi.fn().mockResolvedValue({
        snapshotId: "snap-existing",
        momentum: {
          performance: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          content: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          audience: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          recruiting: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          opportunity: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
        },
        previousMomentum: {
          performance: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          content: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          audience: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          recruiting: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          opportunity: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
        },
      }),
      computeScoreDeltas: vi.fn().mockReturnValue({
        performance: 0,
        content: 0,
        audience: 0,
        recruiting: 0,
        opportunity: 0,
      }),
    }));

    const action = {
      id: "action-1",
      athleteId: "athlete-1",
      status: "completed",
      humanReviewRequired: false,
      approvalStatus: "approved",
      category: "training",
      actionKey: "training-primary",
      metadata: { trainingSessionId: "session-existing" },
      title: "Train",
      description: "Drill",
    };

    const insert = vi.fn();
    const tx = {
      execute: lockedRelationship(),
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              for: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([action]),
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              orderBy: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([]),
              }),
            }),
          }),
        }),
      insert,
    };

    const db = {
      transaction: vi.fn(async (callback: (innerTx: unknown) => Promise<unknown>) =>
        callback(tx),
      ),
    } as never;

    const { completeAutopilotAction } = await import("@/lib/autopilot/complete-action");
    const result = await completeAutopilotAction(db, TEST_ACTOR, "action-1");
    expect(result.completedAction.status).toBe("completed");
    expect(insert).not.toHaveBeenCalled();
  });

  it("rejects rejected actions", async () => {
    const action = {
      id: "action-1",
      athleteId: "athlete-1",
      status: "needs_review",
      humanReviewRequired: true,
      approvalStatus: "rejected",
      category: "content",
      metadata: {},
      title: "Capture",
      description: "Draft",
    };

    const tx = {
      execute: lockedRelationship(),
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            for: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([action]),
            }),
          }),
        }),
      }),
    };

    const db = {
      transaction: vi.fn(async (callback: (innerTx: unknown) => Promise<unknown>) =>
        callback(tx),
      ),
    } as never;

    const { completeAutopilotAction } = await import("@/lib/autopilot/complete-action");
    await expect(completeAutopilotAction(db, TEST_ACTOR, "action-1")).rejects.toThrow(
      "Action was rejected",
    );
  });

  it("rolls back when graph snapshot creation fails", async () => {
    const action = {
      id: "action-1",
      athleteId: "athlete-1",
      status: "todo",
      humanReviewRequired: false,
      approvalStatus: "draft",
      category: "training",
      metadata: {},
      title: "Train",
      description: "Drill",
      planId: null,
    };

    const update = vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([{ ...action, status: "completed" }]),
        }),
      }),
    });

    const insert = vi.fn().mockReturnValue({
      values: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([{ id: "session-1" }]),
      }),
    });

    const tx = {
      execute: lockedRelationship(),
      select: vi.fn().mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            for: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([action]),
            }),
          }),
        }),
      }),
      insert,
      update,
    };

    const transaction = vi.fn(async (callback: (innerTx: unknown) => Promise<unknown>) => {
      await expect(callback(tx)).rejects.toThrow("snapshot failed");
    });
    const db = { transaction } as never;

    vi.doMock("@/lib/athlete-graph/create-graph-snapshot", () => ({
      createGraphSnapshot: vi.fn().mockRejectedValue(new Error("snapshot failed")),
      computeScoreDeltas: vi.fn(),
    }));

    const { completeAutopilotAction } = await import("@/lib/autopilot/complete-action");
    await expect(completeAutopilotAction(db, TEST_ACTOR, "action-1")).rejects.toThrow("snapshot failed");
    expect(transaction).toHaveBeenCalled();
  });
});

describe("alumni impact credit idempotency", () => {
  it("skips creating a second alumni credit when action metadata already has one", async () => {
    vi.resetModules();

    const action = {
      id: "action-opp-1",
      athleteId: "athlete-1",
      status: "todo",
      humanReviewRequired: false,
      approvalStatus: "draft",
      category: "opportunity",
      metadata: {
        alumniImpactUnlock: { status: "eligible", unlockCondition: "4 posts" },
        alumniImpactCreditId: "credit-existing",
      },
      title: "Unlock",
      description: "Alumni",
      planId: null,
    };

    const update = vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([{ ...action, status: "completed" }]),
        }),
      }),
    });

    const tx = {
      execute: lockedRelationship(),
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              for: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([action]),
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              orderBy: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([]),
              }),
            }),
          }),
        }),
      update,
    };

    const db = {
      transaction: vi.fn(async (callback: (innerTx: unknown) => Promise<unknown>) =>
        callback(tx),
      ),
    } as never;

    vi.doMock("@/lib/athlete-graph/create-graph-snapshot", () => ({
      createGraphSnapshot: vi.fn().mockResolvedValue({
        snapshotId: "snap-1",
        momentum: {
          performance: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          content: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          audience: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          recruiting: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          opportunity: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
        },
      }),
      computeScoreDeltas: vi.fn().mockReturnValue({
        performance: 0,
        content: 0,
        audience: 0,
        recruiting: 0,
        opportunity: 0,
      }),
    }));

    const { completeAutopilotAction } = await import("@/lib/autopilot/complete-action");
    const result = await completeAutopilotAction(db, TEST_ACTOR, "action-opp-1");

    expect(result.completedAction.metadata).toMatchObject({
      alumniImpactCreditId: "credit-existing",
    });
    expect(result.alumniCreditResult?.existing).toBe(true);
  });
});

describe("FitMap completion recordkeeping", () => {
  it("does not create sent coach outreach when a FitMap review is completed", async () => {
    vi.resetModules();
    vi.doMock("@/lib/athlete-graph/create-graph-snapshot", () => ({
      createGraphSnapshot: vi.fn().mockResolvedValue({
        snapshotId: "snap-1",
        momentum: {
          performance: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          content: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          audience: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          recruiting: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          opportunity: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
        },
        previousMomentum: {
          performance: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          content: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          audience: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          recruiting: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          opportunity: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
        },
      }),
      computeScoreDeltas: vi.fn().mockReturnValue({
        performance: 0,
        content: 0,
        audience: 0,
        recruiting: 0,
        opportunity: 0,
      }),
    }));

    const action = {
      id: "action-fitmap-1",
      athleteId: "athlete-1",
      status: "todo",
      humanReviewRequired: false,
      approvalStatus: "draft",
      category: "recruiting",
      actionKey: ACTION_KEYS.fitmap,
      metadata: {},
      title: "Open Recruiting FitMap",
      description: "Review the next school-fit planning step",
      planId: null,
    };

    const insert = vi.fn();
    const update = vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([{ ...action, status: "completed" }]),
        }),
      }),
    });
    const tx = {
      execute: lockedRelationship(),
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              for: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([action]),
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              orderBy: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([]),
              }),
            }),
          }),
        }),
      insert,
      update,
    };
    const db = {
      transaction: vi.fn(async (callback: (innerTx: unknown) => Promise<unknown>) =>
        callback(tx),
      ),
    } as never;

    const { completeAutopilotAction } = await import("@/lib/autopilot/complete-action");
    await completeAutopilotAction(db, TEST_ACTOR, "action-fitmap-1");
    expect(insert).not.toHaveBeenCalled();
  });

  it("does not insert domain records when a concurrent completion already claimed the row", async () => {
    vi.resetModules();
    vi.doMock("@/lib/athlete-graph/create-graph-snapshot", () => ({
      createGraphSnapshot: vi.fn().mockResolvedValue({
        snapshotId: "snap-existing",
        momentum: {
          performance: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          content: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          audience: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          recruiting: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          opportunity: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
        },
        previousMomentum: {
          performance: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          content: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          audience: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          recruiting: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          opportunity: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
        },
      }),
      computeScoreDeltas: vi.fn().mockReturnValue({
        performance: 0,
        content: 0,
        audience: 0,
        recruiting: 0,
        opportunity: 0,
      }),
    }));

    const todo = {
      id: "action-1",
      athleteId: "athlete-1",
      status: "todo",
      humanReviewRequired: false,
      approvalStatus: "draft",
      category: "training",
      actionKey: ACTION_KEYS.training,
      metadata: {},
      title: "Train",
      description: "Drill",
    };
    const completed = {
      ...todo,
      status: "completed",
      metadata: { trainingSessionId: "session-existing" },
    };
    const insert = vi.fn();
    const update = vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([]),
        }),
      }),
    });
    const tx = {
      execute: lockedRelationship(),
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              for: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([todo]),
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([completed]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              for: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([completed]),
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              orderBy: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([]),
              }),
            }),
          }),
        }),
      insert,
      update,
    };
    const db = {
      transaction: vi.fn(async (callback: (innerTx: unknown) => Promise<unknown>) =>
        callback(tx),
      ),
    } as never;

    const { completeAutopilotAction } = await import("@/lib/autopilot/complete-action");
    const result = await completeAutopilotAction(db, TEST_ACTOR, "action-1");
    expect(result.completedAction.status).toBe("completed");
    expect(insert).not.toHaveBeenCalled();
  });

  it("does not invent a training duration when the athlete did not report one", async () => {
    vi.resetModules();
    vi.doMock("@/lib/athlete-graph/create-graph-snapshot", () => ({
      createGraphSnapshot: vi.fn().mockResolvedValue({
        snapshotId: "snap-1",
        momentum: {
          performance: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          content: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          audience: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          recruiting: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          opportunity: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
        },
        previousMomentum: {
          performance: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          content: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          audience: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          recruiting: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
          opportunity: { score: 50, status: "building", explanation: "", topSignals: [], nextBestAction: "" },
        },
      }),
      computeScoreDeltas: vi.fn().mockReturnValue({
        performance: 0,
        content: 0,
        audience: 0,
        recruiting: 0,
        opportunity: 0,
      }),
    }));

    const action = {
      id: "action-train-1",
      athleteId: "athlete-1",
      status: "todo",
      humanReviewRequired: false,
      approvalStatus: "draft",
      category: "training",
      actionKey: ACTION_KEYS.training,
      metadata: {},
      title: "Plan today's training",
      description: "Planning step",
      planId: null,
    };
    const values = vi.fn().mockReturnValue({
      returning: vi.fn().mockResolvedValue([{ id: "session-1" }]),
    });
    const insert = vi.fn().mockReturnValue({ values });
    const update = vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([{ ...action, status: "completed" }]),
        }),
      }),
    });
    const tx = {
      execute: lockedRelationship(),
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              for: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([action]),
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              orderBy: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([]),
              }),
            }),
          }),
        }),
      insert,
      update,
    };
    const db = {
      transaction: vi.fn(async (callback: (innerTx: unknown) => Promise<unknown>) =>
        callback(tx),
      ),
    } as never;

    const { completeAutopilotAction } = await import("@/lib/autopilot/complete-action");
    await completeAutopilotAction(db, TEST_ACTOR, "action-train-1");
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        durationMinutes: null,
        sessionType: "autopilot",
        completed: true,
      }),
    );
  });
});

describe("review service", () => {
  it("approveEntity creates an approved review event", async () => {
    const values = vi.fn().mockReturnValue({
      returning: vi.fn().mockResolvedValue([{ id: "event-1" }]),
    });
    const insert = vi.fn().mockReturnValue({ values });
    const update = vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([{ id: "action-1" }]),
        }),
      }),
    });
    const select = vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([{ metadata: {} }]),
        }),
      }),
    });
    const db = { insert, update, select } as never;

    const { approveEntity } = await import("@/lib/reviews/review-entity");
    const result = await approveEntity(db, "autopilot_action", "action-1", undefined, {
      athleteId: "athlete-1",
    });

    expect(result.eventId).toBeTruthy();
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: "autopilot_action",
        eventType: "approved",
        reviewerLabel: "Demo Operator",
      }),
    );
  });
});

describe("runTypedAgent", () => {
  it("propagates schema-valid training review without treating fallback as approved", async () => {
    vi.resetModules();
    vi.doMock("@/lib/agents/runner", () => ({
      runAgent: vi.fn().mockResolvedValue({
        runId: "run-reviewed",
        result: {
          output: {
            trainingMission: "Organize one saved-focus block",
            trainingWhy: "Saved notes only",
            durationMinutes: 0,
            drills: ["Write the session plan"],
          },
          confidenceScore: 0.7,
        },
        requiresHumanReview: true,
      }),
    }));

    const { runTypedAgent: runTypedAgentIsolated } = await import("@/lib/agents/run-typed-agent");
    const schema = z.object({
      trainingMission: z.string(),
      trainingWhy: z.string(),
      durationMinutes: z.number(),
      drills: z.array(z.string()),
    });
    const result = await runTypedAgentIsolated({
      db: {} as never,
      athleteId: "athlete-1",
      agentId: "training-prescription",
      schema,
      fallback: () => ({
        trainingMission: "fallback mission",
        trainingWhy: "fallback",
        durationMinutes: 0,
        drills: ["fallback"],
      }),
    });

    expect(result.parseFailed).toBe(false);
    expect(result.humanReviewRequired).toBe(true);
    expect(result.output.trainingMission).not.toBe("fallback mission");
  });
  it("marks review required when schema validation fails", async () => {
    vi.resetModules();
    vi.doMock("@/lib/agents/runner", () => ({
      runAgent: vi.fn().mockResolvedValue({
        runId: "run-1",
        result: { output: { bad: true }, confidenceScore: 0.9 },
        requiresHumanReview: false,
      }),
    }));

    const { runTypedAgent: runTypedAgentIsolated } = await import("@/lib/agents/run-typed-agent");
    const schema = z.object({ trainingMission: z.string() });
    const result = await runTypedAgentIsolated({
      db: {} as never,
      athleteId: "athlete-1",
      agentId: "training-prescription",
      schema,
      fallback: () => ({ trainingMission: "fallback mission" }),
    });

    expect(result.parseFailed).toBe(true);
    expect(result.humanReviewRequired).toBe(true);
    expect(result.output.trainingMission).toBe("fallback mission");
  });
});

describe("dashboard page render", () => {
  it("does not trigger plan or action mutations during render", () => {
    const home = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/page.tsx"),
      "utf8",
    );
    const autopilot = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/autopilot/page.tsx"),
      "utf8",
    );

    expect(home).not.toMatch(/generateAutopilotPlanAction/);
    expect(home).not.toMatch(/createActionsFromPlan/);
    expect(home).not.toMatch(/generateAutopilotPlan\(/);
    expect(autopilot).not.toMatch(/generateAutopilotPlanAction/);
    expect(autopilot).not.toMatch(/createActionsFromPlan/);
    expect(autopilot).not.toMatch(/generateAutopilotPlan\(/);
    /*
     * The action read moved out of the `"use server"` module into
     * `server-only`. Exported as a server action it was a callable entry that
     * queried a supplied athlete id without authorizing the reader.
     */
    expect(autopilot).not.toMatch(/getTodaysActionsForAthlete/);
    const reader = readFileSync(
      path.join(process.cwd(), "src/lib/autopilot/read-actions.ts"),
      "utf8",
    );
    expect(reader).toMatch(/^import "server-only";/);
    /*
     * Autopilot reads its queue through the shared next-step loader, so the
     * page and the emphasized step cannot be computed from different rows.
     */
    expect(autopilot).toMatch(/loadNextStep/);
    expect(autopilot).not.toMatch(/getAIProviderConfig/);
    // Today's actions now render through the tabbed Autopilot workspace.
    expect(autopilot).toMatch(/AutopilotWorkspace/);
    const workspace = readFileSync(
      path.join(process.cwd(), "src/components/dashboard/AutopilotWorkspace.tsx"),
      "utf8",
    );
    expect(workspace).toMatch(/TodaysAutopilotActions/);
    const panel = readFileSync(
      path.join(process.cwd(), "src/components/dashboard/AutopilotPlanPanel.tsx"),
      "utf8",
    );
    expect(panel).not.toMatch(/Confidence \{/);
    expect(panel).toContain("planGuidanceLabel");
  });
});
