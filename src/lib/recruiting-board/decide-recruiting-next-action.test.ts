import { describe, expect, it } from "vitest";
import {
  READY_TO_ACT_DISCLAIMER,
  buildReadyToActChecklist,
  decideRecruitingNextAction,
  isAthleteProfileIncomplete,
} from "./decide-recruiting-next-action";
import type {
  AthleteFacingWeeklyPackage,
  RecruitingIntakeInput,
  RecruitingTarget,
  UrlVerification,
} from "./types";

function makeIntake(
  overrides: Partial<RecruitingIntakeInput> = {},
): RecruitingIntakeInput {
  return {
    athleteId: "athlete-next-action",
    position: "WR",
    gradYear: "2027",
    currentLevel: "high_school",
    desiredLevels: ["college_fcs"],
    statesRegions: ["TX"],
    countryPreference: "US",
    footballType: "tackle",
    urgency: "medium",
    filmLinkOptional: "https://example.com/film",
    profileLinkOptional: "https://example.com/profile",
    ...overrides,
  };
}

function makeTarget(overrides: Partial<RecruitingTarget> = {}): RecruitingTarget {
  return {
    id: "org-1-1",
    athleteId: "athlete-next-action",
    organizationId: "org-1",
    organizationName: "Action Test University",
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
    fitReason: "Strong fit in TX region",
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
    parsedAt: new Date().toISOString(),
    best25Targets: [makeTarget()],
    additional75Targets: [],
    outreachDrafts: [
      {
        id: "draft-1",
        athleteId: "athlete-next-action",
        organizationName: "Action Test University",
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

function verified(targetId = "org-1-1"): UrlVerification {
  return {
    targetId,
    sourceUrl: "https://example.edu/football",
    verifiedAt: "2026-07-13T12:00:00.000Z",
  };
}

describe("isAthleteProfileIncomplete", () => {
  it("flags missing required intake fields", () => {
    expect(isAthleteProfileIncomplete(null)).toBe(true);
    expect(isAthleteProfileIncomplete(makeIntake({ position: "" }))).toBe(true);
    expect(isAthleteProfileIncomplete(makeIntake())).toBe(false);
  });
});

describe("decideRecruitingNextAction priority branches", () => {
  it("1. invalid or unavailable session wins over everything", () => {
    const result = decideRecruitingNextAction({
      sessionId: "sess-1",
      sessionUnavailable: true,
      status: "completed",
      package: makePackage(),
      intake: makeIntake(),
    });
    expect(result.actionKey).toBe("invalid_session");
    expect(result.blocking).toBe(true);
    expect(result.whyItMatters.length).toBeGreaterThan(10);
    expect(result.ctaLabel).not.toMatch(/^continue$/i);
  });

  it("2. incomplete profile when no session", () => {
    expect(
      decideRecruitingNextAction({ sessionId: null }).actionKey,
    ).toBe("incomplete_profile");
  });

  it("2. incomplete profile when intake is incomplete", () => {
    expect(
      decideRecruitingNextAction({
        sessionId: "sess-1",
        status: "pending",
        intake: makeIntake({ desiredLevels: [] }),
      }).actionKey,
    ).toBe("incomplete_profile");
  });

  it("3. board not built for pending session with complete intake", () => {
    expect(
      decideRecruitingNextAction({
        sessionId: "sess-1",
        status: "pending",
        package: null,
        intake: makeIntake(),
      }).actionKey,
    ).toBe("board_not_built");
  });

  it("4. build running beats board_not_built", () => {
    expect(
      decideRecruitingNextAction({
        sessionId: "sess-1",
        status: "running",
        package: null,
        intake: makeIntake(),
      }).actionKey,
    ).toBe("build_running");
  });

  it("5. build failed", () => {
    expect(
      decideRecruitingNextAction({
        sessionId: "sess-1",
        status: "failed",
        intake: makeIntake(),
      }).actionKey,
    ).toBe("build_failed");
  });

  it("6. no safe targets when all do_not_use", () => {
    const result = decideRecruitingNextAction({
      sessionId: "sess-1",
      status: "completed",
      package: makePackage({
        best25Targets: [
          makeTarget({ contactPriority: "do_not_use", reviewFlags: ["needs_manual_review"] }),
        ],
      }),
    });
    expect(result.actionKey).toBe("no_safe_targets");
  });

  it("7. sources need verification before shortlist/proof/drafts", () => {
    const result = decideRecruitingNextAction({
      sessionId: "sess-1",
      status: "completed",
      package: makePackage({
        missingProof: [
          {
            athleteId: "athlete-next-action",
            proofItem: "film",
            priority: "High",
            notes: "",
          },
        ],
      }),
      verifications: [],
      verificationProgress: { total: 1, verified: 0, allVerified: false },
      targetStatusProgress: {
        total: 1,
        verified: 0,
        draftReady: 0,
        contactedManually: 0,
        followUpNeeded: 5,
        needsReview: 0,
      },
    });
    expect(result.actionKey).toBe("sources_need_verification");
  });

  it("8. shortlist missing when safe targets cannot form a shortlist", () => {
    const result = decideRecruitingNextAction({
      sessionId: "sess-1",
      status: "completed",
      package: makePackage({
        best25Targets: [
          makeTarget({
            organizationName: "",
            id: "org-empty-1",
            contactPriority: "primary",
          }),
        ],
      }),
      verifications: [verified("org-empty-1")],
      verificationProgress: { total: 1, verified: 1, allVerified: true },
    });
    // Empty organization name is excluded from shortlist; still "safe" via do_not_use check
    // organizationName "" → isExcludedFromCollegeFitShortlist true → shortlist empty
    // hasSafeBoardTargets: contactPriority primary, not do_not_use → true → shortlist_missing
    expect(result.actionKey).toBe("shortlist_missing");
  });

  it("9. highest-priority proof gap after sources verified and shortlist present", () => {
    const target = makeTarget();
    const result = decideRecruitingNextAction({
      sessionId: "sess-1",
      status: "completed",
      package: makePackage({
        best25Targets: [target],
        missingProof: [
          {
            athleteId: "athlete-next-action",
            proofItem: "film highlight",
            priority: "High",
            notes: "",
          },
        ],
      }),
      verifications: [verified(target.id)],
      verificationProgress: { total: 1, verified: 1, allVerified: true },
    });
    expect(result.actionKey).toBe("proof_gap");
    expect(result.title).toMatch(/film/i);
    expect(result.blocking).toBe(false);
  });

  it("9b. missing optional GPA alone does not become the primary High proof action", () => {
    const target = makeTarget();
    const result = decideRecruitingNextAction({
      sessionId: "sess-1",
      status: "completed",
      package: makePackage({
        best25Targets: [target],
        missingProof: [
          {
            athleteId: "athlete-next-action",
            proofItem: "GPA",
            priority: "Low",
            notes: "",
          },
        ],
        outreachDrafts: [],
      }),
      verifications: [verified(target.id)],
      verificationProgress: { total: 1, verified: 1, allVerified: true },
      intake: makeIntake({ academicGpaOptional: undefined, filmLinkOptional: "https://example.com/film" }),
      targetStatusProgress: {
        total: 1,
        verified: 1,
        draftReady: 0,
        contactedManually: 0,
        followUpNeeded: 0,
        needsReview: 0,
      },
    });
    // GPA defaults to Low priority — conversion stays progressive without treating optional GPA as blocking.
    expect(result.actionKey).not.toBe("proof_gap");
    expect(result.actionKey).not.toBe("incomplete_profile");
  });

  it("10. drafts locked when Top Verify done but Best 25 not fully verified", () => {
    const targets = [
      makeTarget({ id: "org-1-1", targetRank: 1, organizationId: "org-1" }),
      makeTarget({
        id: "org-2-2",
        targetRank: 2,
        organizationId: "org-2",
        organizationName: "Second U",
      }),
    ];
    // Top 5 will include both; verify only first so top5 incomplete → sources_need_verification
    // For drafts_locked: top5 all verified, but allVerified false
    // Need many targets so top5 is subset... TOP_VERIFY_COUNT is 5. With 2 targets, top5=2.
    // So verify both top5 but claim allVerified false with total 3 - inconsistent.
    // Better: 6 targets, verify top 5, leave 6th unverified → top5 complete, !allVerified
    const six = Array.from({ length: 6 }, (_, i) =>
      makeTarget({
        id: `org-${i + 1}-${i + 1}`,
        organizationId: `org-${i + 1}`,
        organizationName: `School ${i + 1}`,
        targetRank: i + 1,
      }),
    );
    const verifications = six.slice(0, 5).map((t) => verified(t.id));
    const result = decideRecruitingNextAction({
      sessionId: "sess-1",
      status: "completed",
      package: makePackage({ best25Targets: six, missingProof: [] }),
      verifications,
      verificationProgress: { total: 6, verified: 5, allVerified: false },
      targetStatusProgress: {
        total: 6,
        verified: 5,
        draftReady: 0,
        contactedManually: 0,
        followUpNeeded: 0,
        needsReview: 0,
      },
    });
    expect(result.actionKey).toBe("drafts_locked");
    expect(targets.length).toBe(2);
  });

  it("11. draft requires personalization when drafts unlocked", () => {
    const target = makeTarget();
    const result = decideRecruitingNextAction({
      sessionId: "sess-1",
      status: "completed",
      package: makePackage({ best25Targets: [target], missingProof: [] }),
      verifications: [verified(target.id)],
      verificationProgress: { total: 1, verified: 1, allVerified: true },
      targetStatusProgress: {
        total: 1,
        verified: 1,
        draftReady: 0,
        contactedManually: 0,
        followUpNeeded: 0,
        needsReview: 0,
      },
    });
    expect(result.actionKey).toBe("draft_requires_personalization");
  });

  it("12. first outreach ready after draft marked ready", () => {
    const target = makeTarget();
    const result = decideRecruitingNextAction({
      sessionId: "sess-1",
      status: "completed",
      package: makePackage({ best25Targets: [target], missingProof: [] }),
      verifications: [verified(target.id)],
      verificationProgress: { total: 1, verified: 1, allVerified: true },
      targetStatusProgress: {
        total: 1,
        verified: 1,
        draftReady: 1,
        contactedManually: 0,
        followUpNeeded: 0,
        needsReview: 0,
      },
    });
    expect(result.actionKey).toBe("first_outreach_ready");
    expect(result.whyItMatters).toMatch(/never sends/i);
  });

  it("13. follow-up due before continue wave", () => {
    const target = makeTarget();
    const result = decideRecruitingNextAction({
      sessionId: "sess-1",
      status: "completed",
      package: makePackage({ best25Targets: [target], missingProof: [] }),
      verifications: [verified(target.id)],
      verificationProgress: { total: 1, verified: 1, allVerified: true },
      targetStatusProgress: {
        total: 1,
        verified: 1,
        draftReady: 1,
        contactedManually: 1,
        followUpNeeded: 2,
        needsReview: 0,
      },
    });
    expect(result.actionKey).toBe("follow_up_due");
  });

  it("14. continue outreach wave as default progressive action", () => {
    const target = makeTarget();
    const result = decideRecruitingNextAction({
      sessionId: "sess-1",
      status: "completed",
      package: makePackage({ best25Targets: [target], missingProof: [] }),
      verifications: [verified(target.id)],
      verificationProgress: { total: 1, verified: 1, allVerified: true },
      targetStatusProgress: {
        total: 1,
        verified: 1,
        draftReady: 2,
        contactedManually: 1,
        followUpNeeded: 0,
        needsReview: 0,
      },
      personalizationComplete: true,
    });
    expect(result.actionKey).toBe("continue_outreach_wave");
    expect(result.destinationRoute).toContain("/plan?");
  });
});

describe("priority collisions", () => {
  it("running wins over failed-shaped missing package", () => {
    expect(
      decideRecruitingNextAction({
        sessionId: "sess-1",
        status: "running",
        intake: makeIntake(),
      }).actionKey,
    ).toBe("build_running");
  });

  it("failed wins over board_not_built", () => {
    expect(
      decideRecruitingNextAction({
        sessionId: "sess-1",
        status: "failed",
        intake: makeIntake(),
        package: null,
      }).actionKey,
    ).toBe("build_failed");
  });

  it("source verification wins over follow-up due", () => {
    const result = decideRecruitingNextAction({
      sessionId: "sess-1",
      status: "completed",
      package: makePackage(),
      verifications: [],
      verificationProgress: { total: 1, verified: 0, allVerified: false },
      targetStatusProgress: {
        total: 1,
        verified: 0,
        draftReady: 0,
        contactedManually: 0,
        followUpNeeded: 9,
        needsReview: 0,
      },
    });
    expect(result.actionKey).toBe("sources_need_verification");
  });

  it("never returns an action without whyItMatters or a destination", () => {
    const keys = [
      decideRecruitingNextAction({ sessionId: null }),
      decideRecruitingNextAction({
        sessionId: "s",
        status: "running",
        intake: makeIntake(),
      }),
      decideRecruitingNextAction({
        sessionId: "s",
        status: "completed",
        package: makePackage(),
        verifications: [verified()],
        verificationProgress: { total: 1, verified: 1, allVerified: true },
        targetStatusProgress: {
          total: 1,
          verified: 1,
          draftReady: 1,
          contactedManually: 1,
          followUpNeeded: 0,
          needsReview: 0,
        },
      }),
    ];
    for (const result of keys) {
      expect(result.whyItMatters.trim().length).toBeGreaterThan(0);
      expect(result.destinationRoute.startsWith("/dashboard/recruiting-board")).toBe(
        true,
      );
      expect(["2 minutes", "5 minutes", "15 minutes"]).toContain(
        result.estimatedEffort,
      );
    }
  });
});

describe("ready to act checklist", () => {
  it("marks known readiness signals without guaranteeing results", () => {
    const target = makeTarget();
    const checklist = buildReadyToActChecklist({
      sessionId: "sess-1",
      status: "completed",
      package: makePackage({ best25Targets: [target] }),
      verifications: [verified(target.id)],
      verificationProgress: { total: 1, verified: 1, allVerified: true },
      intake: makeIntake(),
      targetStatusProgress: {
        total: 1,
        verified: 1,
        draftReady: 1,
        contactedManually: 0,
        followUpNeeded: 0,
        needsReview: 0,
      },
      parentOrCoachReviewed: false,
    });
    expect(checklist.find((i) => i.id === "public_film_link")?.met).toBe(true);
    expect(checklist.find((i) => i.id === "source_confirmed_current")?.met).toBe(
      true,
    );
    expect(checklist.find((i) => i.id === "message_personalized")?.met).toBe(true);
    expect(checklist.find((i) => i.id === "parent_coach_reviewed")?.met).toBe(
      false,
    );
    expect(READY_TO_ACT_DISCLAIMER).toMatch(/does not guarantee/i);
  });
});

describe("sport gating", () => {
  it("sends a non-football athlete to college research, never the football board ladder", () => {
    for (const sport of ["basketball", "soccer", "track_and_field", "volleyball"]) {
      for (const input of [
        { sessionId: null },
        { sessionId: "session-1", intake: makeIntake({ footballType: "" }) },
        { sessionId: "session-1", status: "running" as const },
      ]) {
        const next = decideRecruitingNextAction({ ...input, sport });
        expect(next.actionKey).toBe("sport_not_supported");
        expect(next.destinationRoute).toBe("/dashboard/recruiting-fitmap/colleges?scope=all");
        expect(next.blocking).toBe(false);
        expect(`${next.title} ${next.whyItMatters}`).not.toMatch(/football type|Best 25/i);
      }
    }
  });

  it("keeps the football ladder for football, a missing sport, or an unknown caller", () => {
    for (const sport of ["football", "", null, undefined]) {
      expect(decideRecruitingNextAction({ sessionId: null, sport }).actionKey).toBe("incomplete_profile");
    }
  });
});
