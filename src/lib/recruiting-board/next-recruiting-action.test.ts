import { describe, expect, it } from "vitest";
import {
  countTop5VerificationProgress,
  getNextRecruitingAction,
  type NextRecruitingActionInput,
} from "./next-recruiting-action";
import type {
  ParsedWeeklyPackage,
  RecruitingTarget,
  UrlVerification,
} from "./types";

function makeTarget(overrides: Partial<RecruitingTarget> = {}): RecruitingTarget {
  return {
    id: "t1",
    athleteId: "athlete-1",
    organizationId: "org-1",
    targetRank: 1,
    organizationName: "Example U",
    opportunityLevel: "college_d2",
    bestContactPathType: "web",
    bestContactUrl: "https://example.edu/recruiting",
    verificationStatus: "unverified",
    contactPriority: "primary",
    recheckAfter: "",
    nextAction: "",
    reviewFlags: [],
    fitReason: "Near your region",
    whyRecommended: "",
    whyThisTarget: "",
    expansionTier: "nearby_fit",
    pathwayType: "tackle",
    isFallback: false,
    missingProof: "",
    warnings: "",
    riskWarning: "",
    targetTier: "best_25",
    ...overrides,
  };
}

function makePackage(targets: RecruitingTarget[]): ParsedWeeklyPackage {
  return {
    parsedAt: "2026-01-01T00:00:00.000Z",
    best25Targets: targets,
    additional75Targets: [],
    outreachDrafts: [],
    missingProof: [],
    pathwaySummary: null,
    targetExpansionReportMd: "",
    readmeWeeklyUseMd: "",
  };
}

function makeVerification(targetId: string): UrlVerification {
  return {
    targetId,
    verifiedAt: "2026-01-01T00:00:00.000Z",
    sourceUrl: "https://example.edu/recruiting",
  };
}

function makeInput(
  overrides: Partial<NextRecruitingActionInput> = {},
): NextRecruitingActionInput {
  const targets = [
    makeTarget({ id: "t1", targetRank: 1 }),
    makeTarget({ id: "t2", targetRank: 2, organizationName: "Second U" }),
    makeTarget({ id: "t3", targetRank: 3, organizationName: "Third U" }),
    makeTarget({ id: "t4", targetRank: 4, organizationName: "Fourth U" }),
    makeTarget({ id: "t5", targetRank: 5, organizationName: "Fifth U" }),
    makeTarget({ id: "t6", targetRank: 6, organizationName: "Sixth U" }),
  ];

  return {
    sessionId: "session-1",
    status: "completed",
    package: makePackage(targets),
    verifications: [],
    verificationProgress: {
      total: targets.length,
      verified: 0,
      allVerified: false,
    },
    targetStatusProgress: {
      total: targets.length,
      verified: 0,
      draftReady: 0,
      contactedManually: 0,
      followUpNeeded: 0,
      needsReview: 0,
    },
    ...overrides,
  };
}

describe("countTop5VerificationProgress", () => {
  it("counts verified top-5 targets only", () => {
    const targets = [
      makeTarget({ id: "t1", targetRank: 1 }),
      makeTarget({ id: "t2", targetRank: 2 }),
      makeTarget({ id: "t6", targetRank: 6 }),
    ];
    const progress = countTop5VerificationProgress(targets, [makeVerification("t1")]);
    expect(progress.total).toBe(3);
    expect(progress.verified).toBe(1);
  });
});

describe("getNextRecruitingAction", () => {
  it("recommends finishing intake when there is no session", () => {
    const action = getNextRecruitingAction(makeInput({ sessionId: null }));
    expect(action).toEqual({
      stage: "finish_intake",
      message: "Finish your recruiting profile.",
    });
  });

  it("recommends waiting while the build is running", () => {
    const action = getNextRecruitingAction(
      makeInput({ status: "running", package: null }),
    );
    expect(action).toEqual({
      stage: "wait_for_build",
      message: "Wait while your board builds.",
    });
  });

  it("recommends retrying when the build failed", () => {
    const action = getNextRecruitingAction(makeInput({ status: "failed" }));
    expect(action).toEqual({
      stage: "build_failed",
      message: "Try again or ask coach/admin to review.",
    });
  });

  it("recommends verifying the first source link when top 5 are untouched", () => {
    const action = getNextRecruitingAction(makeInput());
    expect(action).toEqual({
      stage: "verify_first_source",
      message: "Verify your first source link.",
    });
  });

  it("recommends continuing top-5 verification when partially complete", () => {
    const action = getNextRecruitingAction(
      makeInput({
        verifications: [makeVerification("t1")],
        verificationProgress: { total: 6, verified: 1, allVerified: false },
      }),
    );
    expect(action).toEqual({
      stage: "verify_top5_remaining",
      message: "Keep verifying your Top 5.",
    });
  });

  it("recommends verifying remaining best-25 links on the board", () => {
    const action = getNextRecruitingAction(
      makeInput({
        verifications: [
          makeVerification("t1"),
          makeVerification("t2"),
          makeVerification("t3"),
          makeVerification("t4"),
          makeVerification("t5"),
        ],
        verificationProgress: { total: 6, verified: 5, allVerified: false },
      }),
      { page: "board" },
    );
    expect(action).toEqual({
      stage: "verify_best25_remaining",
      message: "Verify remaining Best 25 links.",
    });
  });

  it("recommends unlocking drafts on the drafts page when verification is incomplete", () => {
    const action = getNextRecruitingAction(
      makeInput({
        verifications: [
          makeVerification("t1"),
          makeVerification("t2"),
          makeVerification("t3"),
          makeVerification("t4"),
          makeVerification("t5"),
        ],
        verificationProgress: { total: 6, verified: 5, allVerified: false },
      }),
      { page: "drafts" },
    );
    expect(action).toEqual({
      stage: "unlock_drafts",
      message: "Finish source verification to unlock drafts.",
    });
  });

  it("recommends personalizing the first draft when drafts are unlocked", () => {
    const action = getNextRecruitingAction(
      makeInput({
        verifications: Array.from({ length: 6 }, (_, index) =>
          makeVerification(`t${index + 1}`),
        ),
        verificationProgress: { total: 6, verified: 6, allVerified: true },
      }),
    );
    expect(action).toEqual({
      stage: "personalize_first_draft",
      message: "Personalize your first message draft.",
    });
  });

  it("recommends sending manually after a draft is marked ready", () => {
    const action = getNextRecruitingAction(
      makeInput({
        verifications: Array.from({ length: 6 }, (_, index) =>
          makeVerification(`t${index + 1}`),
        ),
        verificationProgress: { total: 6, verified: 6, allVerified: true },
        targetStatusProgress: {
          total: 6,
          verified: 1,
          draftReady: 1,
          contactedManually: 0,
          followUpNeeded: 0,
          needsReview: 0,
        },
      }),
    );
    expect(action).toEqual({
      stage: "send_first_message",
      message: "Manually send your first message outside Athlete Houze, then log it.",
    });
  });

  it("recommends checking back after manual contact is logged", () => {
    const action = getNextRecruitingAction(
      makeInput({
        verifications: Array.from({ length: 6 }, (_, index) =>
          makeVerification(`t${index + 1}`),
        ),
        verificationProgress: { total: 6, verified: 6, allVerified: true },
        targetStatusProgress: {
          total: 6,
          verified: 1,
          draftReady: 1,
          contactedManually: 1,
          followUpNeeded: 0,
          needsReview: 0,
        },
      }),
    );
    expect(action).toEqual({
      stage: "check_back_follow_up",
      message: "Check back in 3 to 5 days and update status.",
    });
  });
});
