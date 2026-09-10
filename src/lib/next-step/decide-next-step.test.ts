import { describe, expect, it } from "vitest";
import type { AutopilotActionRow } from "@/lib/autopilot/create-actions-from-plan";
import { decideRecruitingNextAction } from "@/lib/recruiting-board/decide-recruiting-next-action";
import type {
  AthleteFacingWeeklyPackage,
  RecruitingTarget,
} from "@/lib/recruiting-board/types";
import { decideNextStep, pickAutopilotAction } from "./decide-next-step";
import type { DecideNextStepInput } from "./decide-next-step";

/**
 * Fixtures from the completion prompt: new athlete, saved ready board,
 * verification needed, submitted item awaiting review, overdue task, purchased
 * sprint obligation, empty plan history, and a temporary load failure.
 *
 * These assert the shared decision itself. Home and Autopilot both call
 * `loadNextStep`, which is the only thing that computes a step on either
 * surface, so a single winning id here is what makes the two agree.
 */

function actionRow(overrides: Partial<AutopilotActionRow> = {}): AutopilotActionRow {
  return {
    id: "action-1",
    athleteId: "athlete-1",
    planId: null,
    agentRunId: null,
    actionKey: "training_mission",
    category: "training",
    title: "Complete today's training mission",
    description: "Three sets of the prescribed movement.",
    whyItMatters: "Consistency compounds.",
    instructions: "Warm up, then work the circuit.",
    expectedOutcome: "Session logged",
    dueDate: new Date("2026-09-01T12:00:00Z"),
    status: "todo",
    priority: "medium",
    humanReviewRequired: false,
    approvalStatus: "draft",
    reviewReason: null,
    reviewedAt: null,
    reviewedBy: null,
    completedAt: null,
    metadata: {},
    createdAt: new Date("2026-08-30T12:00:00Z"),
    updatedAt: new Date("2026-08-30T12:00:00Z"),
    ...overrides,
  } as AutopilotActionRow;
}

function makeTarget(overrides: Partial<RecruitingTarget> = {}): RecruitingTarget {
  return {
    id: "org-1-1",
    athleteId: "athlete-1",
    organizationId: "org-1",
    organizationName: "State University",
    opportunityLevel: "college_fcs",
    bestContactPathType: "staff_directory",
    bestContactUrl: "https://example.edu/football",
    verificationStatus: "verified_current",
    contactPriority: "primary",
    recheckAfter: "",
    nextAction: "Confirm the staff directory page.",
    warnings: "",
    missingProof: "",
    targetTier: "best_25",
    targetRank: 1,
    pathwayType: "tackle",
    isFallback: false,
    whyThisTarget: "Nearby FCS pathway",
    expansionTier: "nearby_fit",
    fitReason: "Strong regional fit",
    whyRecommended: "Matches FCS level near your region",
    riskWarning: "",
    reviewFlags: [],
    ...overrides,
  };
}

function makePackage(
  overrides: Partial<AthleteFacingWeeklyPackage> = {},
): AthleteFacingWeeklyPackage {
  return {
    parsedAt: "2026-08-30T12:00:00.000Z",
    best25Targets: [makeTarget()],
    additional75Targets: [],
    outreachDrafts: [
      {
        id: "draft-1",
        athleteId: "athlete-1",
        organizationName: "State University",
        draftSubject: "Introduction",
        draftBody: "Hello coach",
        followUpDays: 7,
        warnings: "",
        draftOnly: true,
      },
    ],
    missingProof: [],
    pathwaySummary: null,
    ...overrides,
  };
}

function baseInput(
  overrides: Partial<DecideNextStepInput> = {},
): DecideNextStepInput {
  return {
    recruitingAction: decideRecruitingNextAction({ sessionId: null }),
    sessionUnavailable: false,
    sprint: null,
    autopilotActions: [],
    provenance: { kind: "unrecorded" },
    loadError: null,
    ...overrides,
  };
}

/**
 * A saved board with sources confirmed and outreach underway, so the recruiting
 * decision is a non-blocking suggestion. That is the state in which purchased
 * obligations and saved Autopilot work are allowed to win.
 */
function settledRecruitingAction() {
  const action = decideRecruitingNextAction({
    sessionId: "session-1",
    status: "completed",
    package: makePackage(),
    verifications: [
      {
        targetId: "org-1-1",
        sourceUrl: "https://example.edu/football",
        verifiedAt: "2026-08-30T12:00:00.000Z",
      },
    ],
    verificationProgress: { total: 1, verified: 1, allVerified: true },
    targetStatusProgress: {
      total: 1,
      verified: 1,
      draftReady: 1,
      contactedManually: 1,
      followUpNeeded: 0,
      needsReview: 0,
    },
    personalizationComplete: true,
  });
  // Guard the fixture itself: a blocking action would silently defeat the test.
  expect(action.blocking).toBe(false);
  return action;
}

describe("decideNextStep precedence", () => {
  it("reports unavailable data instead of absent data", () => {
    const model = decideNextStep(
      baseInput({
        sessionUnavailable: true,
        recruitingAction: decideRecruitingNextAction({
          sessionId: "session-1",
          sessionUnavailable: true,
        }),
        loadError: "Your recruiting board could not be loaded.",
        // Even a due task must not displace the load failure: acting on stale
        // inputs is worse than being told the board did not load.
        autopilotActions: [actionRow({ priority: "urgent" })],
      }),
    );

    expect(model.step?.tier).toBe("unavailable");
    expect(model.step?.id).toBe("recruiting:invalid_session");
    expect(model.loadError).toBeTruthy();
  });

  it("keeps a queue load failure distinct from an empty queue", () => {
    const model = decideNextStep(
      baseInput({
        loadError: "Your action queue could not be loaded. Your saved work is unchanged.",
        autopilotActions: [],
      }),
    );

    expect(model.loadError).toMatch(/action queue could not be loaded/);
    expect(model.loadError).not.toMatch(/empty/i);
  });

  it("sends a new athlete to finish their profile", () => {
    const model = decideNextStep(baseInput());

    expect(model.step?.tier).toBe("recruiting_blocking");
    expect(model.step?.blocking).toBe(true);
    expect(model.step?.href).toContain("/dashboard/recruiting-board");
  });

  it("puts blocking verification ahead of a purchased obligation", () => {
    const recruitingAction = decideRecruitingNextAction({
      sessionId: "session-1",
      status: "completed",
      package: makePackage(),
      verificationProgress: { total: 5, verified: 2, allVerified: false },
    });
    expect(recruitingAction.blocking).toBe(true);

    const model = decideNextStep(
      baseInput({
        recruitingAction,
        sprint: {
          lifecycle: "in_review",
          title: "Work the 14-day proof checklist",
          reason: "An operator is reviewing your package.",
          href: "/dashboard/proof-sprint",
          dueAt: null,
        },
      }),
    );

    expect(model.step?.tier).toBe("recruiting_blocking");
  });

  it("puts a purchased obligation ahead of optional recruiting work", () => {
    const model = decideNextStep(
      baseInput({
        recruitingAction: settledRecruitingAction(),
        sprint: {
          lifecycle: "ready",
          title: "Review the completed proof package",
          reason: "Human-reviewed deliverables are ready.",
          href: "/dashboard/proof-sprint",
          dueAt: "2026-09-10T00:00:00.000Z",
        },
      }),
    );

    expect(model.step?.tier).toBe("sprint_obligation");
    // Its own namespace, not a borrowed recruiting key.
    expect(model.step?.id).toBe("sprint:ready");
    expect(model.step?.href).toBe("/dashboard/proof-sprint");
    expect(model.step?.dueAt).toBe("2026-09-10T00:00:00.000Z");
  });

  it("does not treat a delivered sprint as outstanding work", () => {
    const model = decideNextStep(
      baseInput({
        recruitingAction: settledRecruitingAction(),
        sprint: {
          lifecycle: "delivered",
          title: "Use the delivered proof package",
          reason: "The case is marked delivered.",
          href: "/dashboard/proof-sprint",
          dueAt: null,
        },
        autopilotActions: [actionRow({ id: "action-due" })],
      }),
    );

    expect(model.step?.id).toBe("autopilot:action-due");
  });

  it("reports a sprint awaiting the operator as somebody else's turn", () => {
    const model = decideNextStep(
      baseInput({
        recruitingAction: settledRecruitingAction(),
        sprint: {
          lifecycle: "awaiting_acceptance",
          title: "Waiting for operator acceptance",
          reason: "The clock starts on acceptance.",
          href: "/dashboard",
          dueAt: null,
        },
      }),
    );

    expect(model.step?.tier).toBe("recruiting_suggestion");
    expect(model.awaiting.map((item) => item.id)).toContain(
      "sprint:awaiting_acceptance",
    );
  });

  it("keeps a finished day finished instead of inventing more work", () => {
    const model = decideNextStep(
      baseInput({
        recruitingAction: settledRecruitingAction(),
        autopilotActions: [],
        todayPlanFinished: true,
      }),
    );

    expect(model.step?.tier).toBe("planned_complete");
    expect(model.step?.id).toBe("autopilot:planned-complete");
  });

  it("never emphasizes an item that is waiting on a reviewer", () => {
    const model = decideNextStep(
      baseInput({
        recruitingAction: settledRecruitingAction(),
        autopilotActions: [
          actionRow({ id: "submitted", status: "submitted", priority: "urgent" }),
          actionRow({ id: "todo", status: "todo", priority: "low" }),
        ],
      }),
    );

    expect(model.step?.id).toBe("autopilot:todo");
    expect(model.awaiting.map((item) => item.id)).toEqual([
      "autopilot:submitted",
    ]);
  });

  it("carries an empty plan history through to the recruiting next step", () => {
    const recruitingAction = settledRecruitingAction();

    const model = decideNextStep(
      baseInput({ recruitingAction, autopilotActions: [] }),
    );

    expect(model.step?.tier).toBe("recruiting_suggestion");
    expect(model.step?.id).toBe(`recruiting:${recruitingAction.actionKey}`);
    expect(model.step?.autopilotActionId).toBeNull();
  });

  it("offers a completion control only for a saved autopilot action", () => {
    const autopilot = decideNextStep(
      baseInput({
        recruitingAction: settledRecruitingAction(),
        autopilotActions: [actionRow({ id: "action-9" })],
      }),
    );
    expect(autopilot.step?.autopilotActionId).toBe("action-9");

    const recruiting = decideNextStep(baseInput());
    expect(recruiting.step?.autopilotActionId).toBeNull();
  });

  it("passes recorded provenance through untouched", () => {
    const model = decideNextStep(
      baseInput({
        provenance: {
          kind: "ai_model",
          providerName: "anthropic",
          modelName: "claude-3",
        },
      }),
    );

    expect(model.provenance).toEqual({
      kind: "ai_model",
      providerName: "anthropic",
      modelName: "claude-3",
    });
  });
});

describe("pickAutopilotAction ordering", () => {
  it("takes the most urgent action, not the first enum value", () => {
    /*
     * `action_priority` is declared low → urgent, so `ORDER BY priority ASC`
     * returns "low" first. Autopilot used to emphasize exactly that row.
     */
    const picked = pickAutopilotAction([
      actionRow({ id: "low", priority: "low" }),
      actionRow({ id: "urgent", priority: "urgent" }),
      actionRow({ id: "medium", priority: "medium" }),
    ]);

    expect(picked?.id).toBe("urgent");
  });

  it("breaks a priority tie by due date, then stably by id", () => {
    const picked = pickAutopilotAction([
      actionRow({
        id: "later",
        priority: "high",
        dueDate: new Date("2026-09-05T00:00:00Z"),
      }),
      actionRow({
        id: "overdue",
        priority: "high",
        dueDate: new Date("2026-08-01T00:00:00Z"),
      }),
      actionRow({ id: "undated", priority: "high", dueDate: null }),
    ]);

    expect(picked?.id).toBe("overdue");

    const tied = pickAutopilotAction([
      actionRow({ id: "b", priority: "high", dueDate: null }),
      actionRow({ id: "a", priority: "high", dueDate: null }),
    ]);
    expect(tied?.id).toBe("a");
  });

  it("returns nothing when every action is waiting on a reviewer", () => {
    expect(
      pickAutopilotAction([
        actionRow({ id: "s", status: "submitted" }),
        actionRow({ id: "n", status: "needs_review" }),
      ]),
    ).toBeNull();
  });
});
