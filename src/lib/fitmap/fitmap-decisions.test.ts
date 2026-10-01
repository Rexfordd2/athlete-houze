import { beforeEach, describe, expect, it } from "vitest";
import { containsBannedClaim } from "@/lib/athlete-houze/safety";
import type { RecruitingBoardSession, RecruitingTarget } from "@/lib/recruiting-board/types";
import {
  FITMAP_DECISION_DISCLAIMER,
  FITMAP_DECISION_INTRO,
  FITMAP_DECISION_NOTE_HINT,
} from "./copy";
import {
  FitMapDecisionNotFoundError,
  FitMapDecisionValidationError,
  findBoardTargetForFitMap,
  parseFitMapDecisionKind,
  parseFitMapExplanation,
  sourceUrlFromBoardTarget,
} from "./decisions";
import { upsertFitMapDecisionForBoard } from "./persist-decision";
import {
  createMemoryFitMapDecisionStore,
  resetMemoryFitMapDecisionStoreForTests,
} from "./store-memory";

const SESSION_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_SESSION = "22222222-2222-4222-8222-222222222222";

function makeTarget(overrides: Partial<RecruitingTarget> = {}): RecruitingTarget {
  return {
    id: "org-1-1",
    athleteId: "athlete-fitmap-test",
    organizationId: "org-1",
    organizationName: "North Plateau University",
    opportunityLevel: "college_fcs",
    bestContactPathType: "staff_directory",
    bestContactUrl: "https://example.edu/football",
    verificationStatus: "verified_current",
    contactPriority: "primary",
    recheckAfter: "",
    nextAction: "Open the coaching staff directory.",
    warnings: "",
    missingProof: "",
    targetTier: "best_25",
    targetRank: 1,
    pathwayType: "tackle",
    isFallback: false,
    whyThisTarget: "Nearby FCS pathway",
    expansionTier: "nearby_fit",
    fitReason: "Strong fit in TX region",
    whyRecommended: "Matches listed FCS level near your region",
    riskWarning: "",
    reviewFlags: [],
    ...overrides,
  };
}

function makeSession(targets: RecruitingTarget[], sessionId = SESSION_ID): RecruitingBoardSession {
  return {
    id: sessionId,
    package: { best25Targets: targets },
  } as RecruitingBoardSession;
}

describe("FitMap decision validation", () => {
  it("accepts keep, compare, drop, and needs_review only", () => {
    expect(parseFitMapDecisionKind("keep")).toBe("keep");
    expect(parseFitMapDecisionKind("compare")).toBe("compare");
    expect(parseFitMapDecisionKind("drop")).toBe("drop");
    expect(parseFitMapDecisionKind("needs_review")).toBe("needs_review");
    expect(() => parseFitMapDecisionKind("offer")).toThrow(FitMapDecisionValidationError);
    expect(() => parseFitMapDecisionKind("best_fit")).toThrow(FitMapDecisionValidationError);
  });

  it("rejects oversized explanations instead of silently truncating", () => {
    expect(parseFitMapExplanation("  nearby FCS  ")).toBe("nearby FCS");
    expect(() => parseFitMapExplanation("x".repeat(501))).toThrow(FitMapDecisionValidationError);
  });

  it("copies a stored official URL and never invents one", () => {
    expect(sourceUrlFromBoardTarget(makeTarget())).toBe("https://example.edu/football");
    expect(sourceUrlFromBoardTarget(makeTarget({ bestContactUrl: "" }))).toBeNull();
    expect(
      sourceUrlFromBoardTarget(makeTarget({ bestContactUrl: "javascript:alert(1)" })),
    ).toBeNull();
    expect(findBoardTargetForFitMap(makeSession([]), "org-1-1")).toBeNull();
  });
});

describe("FitMap decision persistence", () => {
  beforeEach(() => {
    resetMemoryFitMapDecisionStoreForTests();
  });

  it("upserts one decision per session target and copies board fields only", async () => {
    const store = createMemoryFitMapDecisionStore();
    const session = makeSession([makeTarget()]);

    const first = await upsertFitMapDecisionForBoard({
      store,
      session,
      targetId: "org-1-1",
      decision: "keep",
      explanation: "Still worth the weekly plan",
      decidedByUserId: "user-1",
    });
    expect(first.decision).toBe("keep");
    expect(first.sourceUrl).toBe("https://example.edu/football");
    expect(first.organizationName).toBe("North Plateau University");
    expect(first.sessionId).toBe(SESSION_ID);

    const updated = await upsertFitMapDecisionForBoard({
      store,
      session,
      targetId: "org-1-1",
      decision: "compare",
      explanation: "Hold next to Cedar Ridge",
      decidedByUserId: "user-1",
    });
    expect(updated.id).toBe(first.id);
    expect(updated.decision).toBe("compare");

    const listed = await store.listBySession(SESSION_ID);
    expect(listed).toHaveLength(1);
    expect(listed[0]?.decision).toBe("compare");
    expect(JSON.stringify(listed)).not.toMatch(/fit_score|North Valley|guaranteed/i);
  });

  it("rejects targets that are not on the board and does not invent schools", async () => {
    const store = createMemoryFitMapDecisionStore();
    await expect(
      upsertFitMapDecisionForBoard({
        store,
        session: makeSession([makeTarget()]),
        targetId: "missing-target",
        decision: "keep",
      }),
    ).rejects.toBeInstanceOf(FitMapDecisionNotFoundError);
    await expect(store.listBySession(SESSION_ID)).resolves.toEqual([]);
  });

  it("keeps session decisions isolated", async () => {
    const store = createMemoryFitMapDecisionStore();
    const target = makeTarget();
    await upsertFitMapDecisionForBoard({
      store,
      session: makeSession([target], SESSION_ID),
      targetId: target.id,
      decision: "keep",
    });
    await upsertFitMapDecisionForBoard({
      store,
      session: makeSession([target], OTHER_SESSION),
      targetId: target.id,
      decision: "drop",
    });

    const first = await store.listBySession(SESSION_ID);
    const second = await store.listBySession(OTHER_SESSION);
    expect(first[0]?.decision).toBe("keep");
    expect(second[0]?.decision).toBe("drop");
  });
});

describe("FitMap decision copy safety", () => {
  it("uses planning-aid language without banned claims", () => {
    const corpus = [
      FITMAP_DECISION_INTRO,
      FITMAP_DECISION_DISCLAIMER,
      FITMAP_DECISION_NOTE_HINT,
    ].join("\n");
    expect(containsBannedClaim(corpus)).toBe(false);
    expect(corpus).toMatch(/planning/i);
    expect(corpus).not.toMatch(/guaranteed/i);
    expect(corpus).not.toMatch(/Recruiter Map/);
  });
});
