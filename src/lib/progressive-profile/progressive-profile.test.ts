import { describe, expect, it } from "vitest";
import { deriveAgeBand, isYouthAthlete } from "./age-band";
import { COMPLETION_GROUP_LABELS, TRIGGER_SURFACE_ORDER } from "./catalog";
import {
  assertNoGlobalCompletionPercent,
  computeCompletionGroups,
} from "./completion-groups";
import {
  countRenderableModuleForms,
  decideProgressiveProfile,
} from "./decide-enrichment-requests";
import {
  acknowledgeGuardianPath,
  completeRequest,
  createEmptyProfileState,
  dismissRequest,
  enqueueRequest,
  buildRequestFromTrigger,
  isRequestSuppressed,
  mergeExtras,
  saveDraftAnswer,
  parseProfileState,
} from "./profile-state";
import { evaluateTriggers } from "./triggers";
import { whoCanSeeCopy, requirementLabel, effortLabel } from "./visibility-copy";
import type {
  ProgressiveIntakeSnapshot,
  ProgressiveProfileState,
  ProgressiveRuntimeContext,
  TriggerKey,
} from "./types";

const NOW = new Date("2026-07-14T12:00:00.000Z");

function baseIntake(
  overrides: Partial<ProgressiveIntakeSnapshot> = {},
): ProgressiveIntakeSnapshot {
  return {
    position: "WR",
    gradYear: "2027",
    currentLevel: "high_school",
    desiredLevels: ["college_fcs"],
    statesRegions: ["TX"],
    footballType: "tackle",
    radiusMiles: 200,
    academicGpaOptional: "",
    filmLinkOptional: "",
    notes: "",
    boardBuiltAt: "2026-07-13T12:00:00.000Z",
    ...overrides,
  };
}

function ctx(
  overrides: Partial<ProgressiveRuntimeContext> = {},
): ProgressiveRuntimeContext {
  return {
    now: NOW,
    intake: baseIntake(),
    hasShortlist: true,
    ...overrides,
  };
}

function decide(
  state: ProgressiveProfileState,
  runtime: ProgressiveRuntimeContext = ctx(),
) {
  return decideProgressiveProfile(state, runtime);
}

describe("age band", () => {
  it("derives underclass and upperclass from grad year", () => {
    expect(deriveAgeBand("high_school", "2029", NOW)).toBe("hs_underclass");
    expect(deriveAgeBand("high_school", "2027", NOW)).toBe("hs_upperclass");
    expect(deriveAgeBand("college", "2024", NOW)).toBe("post_hs");
  });

  it("marks high-school athletes as youth for guardian handling", () => {
    expect(isYouthAthlete("hs_upperclass", "high_school")).toBe(true);
    expect(isYouthAthlete("post_hs", "college")).toBe(false);
  });
});

describe("each trigger", () => {
  const cases: Array<{
    key: TriggerKey;
    runtime: ProgressiveRuntimeContext;
    extras?: ProgressiveProfileState["extras"];
  }> = [
    {
      key: "missing_film",
      runtime: ctx({ missingFilmProof: true, hasShortlist: true }),
    },
    {
      key: "proof_gap_next_action",
      runtime: ctx({ proofGapNextAction: true }),
      extras: { filmStatus: "highlight-ready" },
    },
    {
      key: "school_selected_for_outreach",
      runtime: ctx({
        schoolSelectedForOutreach: true,
        selectedSchoolId: "school-1",
      }),
      extras: { filmStatus: "highlight-ready", gpaBand: "3.0_3.4" },
    },
    {
      key: "missing_gpa_for_academic_fit",
      runtime: ctx({
        intake: baseIntake({ academicGpaOptional: "" }),
      }),
      extras: { filmStatus: "highlight-ready" },
    },
    {
      key: "new_position",
      runtime: ctx({ intake: baseIntake({ position: "RB" }) }),
      extras: {
        previousPosition: "WR",
        filmStatus: "highlight-ready",
        gpaBand: "3.0_3.4",
      },
    },
    {
      key: "declining_consistency",
      runtime: ctx({ decliningConsistencyEvidence: true }),
      extras: { filmStatus: "raw-clips", gpaBand: "3.0_3.4" },
    },
    {
      key: "suspected_barrier",
      runtime: ctx({ suspectedBarrier: true }),
      extras: { filmStatus: "raw-clips", gpaBand: "3.0_3.4" },
    },
    {
      key: "minor_saving_or_sharing_profile",
      runtime: ctx({ shareOrSaveAttempted: true }),
      extras: { filmStatus: "raw-clips", gpaBand: "3.0_3.4" },
    },
    {
      key: "coach_verification_needed",
      runtime: ctx({ coachClaimsNeedVerification: true }),
      extras: { filmStatus: "full-game-ready", gpaBand: "3.5_plus" },
    },
    {
      key: "intake_complete_idle",
      runtime: ctx({
        intake: baseIntake({
          boardBuiltAt: "2026-07-10T12:00:00.000Z",
          academicGpaOptional: "3.2",
          filmLinkOptional: "https://example.com/film",
        }),
        now: NOW,
      }),
      extras: {
        filmStatus: "highlight-ready",
        gpaBand: "3.0_3.4",
        lastProgressiveTouchAt: null,
      },
    },
    {
      key: "radius_unknown_national",
      runtime: ctx({
        intake: baseIntake({
          radiusMiles: null,
          notes: "Stay close to home",
          academicGpaOptional: "3.1",
          filmLinkOptional: "https://example.com/film",
        }),
      }),
      extras: { filmStatus: "highlight-ready", gpaBand: "3.0_3.4", stayNearHome: true },
    },
    {
      key: "guardian_invited_incomplete",
      runtime: ctx(),
      extras: {
        filmStatus: "highlight-ready",
        gpaBand: "3.0_3.4",
        guardianLinkStatus: "invited",
        guardianInvitedAt: "2026-06-01T12:00:00.000Z",
      },
    },
    {
      key: "passport_publish_incomplete",
      runtime: ctx({ passportBuilderOpen: true }),
      extras: { filmStatus: "highlight-ready", gpaBand: "3.0_3.4" },
    },
  ];

  for (const testCase of cases) {
    it(`fires ${testCase.key}`, () => {
      const state = createEmptyProfileState("athlete-1", NOW);
      const withExtras = mergeExtras(state, testCase.extras ?? {}, NOW);
      const triggers = evaluateTriggers(withExtras.extras, testCase.runtime);
      expect(triggers).toContain(testCase.key);
      const result = decide(withExtras, testCase.runtime);
      expect(result.activeTriggers).toContain(testCase.key);
      expect(
        result.requests.some((r) => r.triggerKey === testCase.key) ||
          result.primaryRequest?.triggerKey === testCase.key,
      ).toBe(true);
    });
  }
});

describe("conflicting triggers and priority", () => {
  it("keeps surface order when many triggers conflict", () => {
    const state = mergeExtras(
      createEmptyProfileState("a1", NOW),
      {
        previousPosition: "WR",
        previousTrainingConsistency: "consistent",
        trainingConsistency: "low",
      },
      NOW,
    );
    const runtime = ctx({
      shareOrSaveAttempted: true,
      suspectedBarrier: true,
      missingFilmProof: true,
      proofGapNextAction: true,
      schoolSelectedForOutreach: true,
      selectedSchoolId: "s1",
      decliningConsistencyEvidence: true,
      coachClaimsNeedVerification: true,
      intake: baseIntake({ position: "RB", academicGpaOptional: "" }),
    });
    const result = decide(state, runtime);
    expect(result.activeTriggers[0]).toBe("minor_saving_or_sharing_profile");
    expect(result.primaryRequest?.triggerKey).toBe(
      "minor_saving_or_sharing_profile",
    );
    expect(result.primaryRequest?.priority).toBe("urgent");
    // Conflicting queue may be long, but surface order is fixed.
    const idxs = result.activeTriggers.map((t) => TRIGGER_SURFACE_ORDER.indexOf(t));
    for (let i = 1; i < idxs.length; i += 1) {
      expect(idxs[i]).toBeGreaterThanOrEqual(idxs[i - 1]);
    }
  });

  it("raises GPA priority when school outreach is also active", () => {
    const state = mergeExtras(
      createEmptyProfileState("a1", NOW),
      { filmStatus: "highlight-ready" },
      NOW,
    );
    const result = decide(
      state,
      ctx({
        schoolSelectedForOutreach: true,
        selectedSchoolId: "s9",
        intake: baseIntake({ academicGpaOptional: "" }),
      }),
    );
    const gpa = result.requests.find(
      (r) => r.triggerKey === "missing_gpa_for_academic_fit",
    );
    expect(gpa?.priority).toBe("high");
  });
});

describe("optional skip, save/resume, dismissal, re-prompt", () => {
  it("allows optional skip without blocking unrelated intake basics", () => {
    let state = createEmptyProfileState("a1", NOW);
    state = mergeExtras(state, { filmStatus: "highlight-ready" }, NOW);
    const built = buildRequestFromTrigger("missing_gpa_for_academic_fit", NOW);
    state = enqueueRequest(state, built, NOW);
    state = dismissRequest(state, built.id, NOW, "season_skip");
    expect(state.extras.gpaSeasonSkipped).toBe(true);
    expect(state.requests[built.id]?.status).toBe("skipped");
    const result = decide(
      state,
      ctx({ intake: baseIntake({ academicGpaOptional: "" }) }),
    );
    expect(
      result.requests.some((r) => r.triggerKey === "missing_gpa_for_academic_fit"),
    ).toBe(false);
    expect(hasBasicsStill(result)).toBe(true);
  });

  it("saves draft answers and resumes from parsed state", () => {
    let state = createEmptyProfileState("session-42", NOW);
    state = saveDraftAnswer(state, "height_in", 71, NOW);
    state = mergeExtras(state, { primaryGoal: "Build shortlist", actorRole: "parent" }, NOW);
    const raw = JSON.parse(JSON.stringify(state)) as unknown;
    const resumed = parseProfileState(raw);
    expect(resumed?.profileKey).toBe("session-42");
    expect(resumed?.extras.draftAnswers?.height_in).toBe(71);
    expect(resumed?.extras.primaryGoal).toBe("Build shortlist");
    expect(resumed?.extras.actorRole).toBe("parent");
  });

  it("soft-dismisses and respects re-prompt timing", () => {
    let state = createEmptyProfileState("a1", NOW);
    const built = buildRequestFromTrigger("missing_film", NOW);
    state = enqueueRequest(state, built, NOW);
    state = dismissRequest(state, built.id, NOW, "soft_dismiss");
    expect(state.requests[built.id]?.status).toBe("dismissed");
    expect(state.requests[built.id]?.dueAt).toBeTruthy();

    const soon = new Date(NOW.getTime() + 86400000);
    expect(isRequestSuppressed(state.requests[built.id]!, soon)).toBe(true);

    const later = new Date(NOW.getTime() + 4 * 86400000);
    expect(isRequestSuppressed(state.requests[built.id]!, later)).toBe(false);

    state = enqueueRequest(
      state,
      buildRequestFromTrigger("missing_film", later),
      later,
    );
    expect(state.requests[built.id]?.status).toBe("reminded");

    const result = decideProgressiveProfile(state, {
      now: later,
      intake: baseIntake({
        academicGpaOptional: "3.4",
        boardBuiltAt: later.toISOString(),
      }),
      hasShortlist: true,
      missingFilmProof: true,
    });
    expect(result.activeTriggers).toContain("missing_film");
    expect(result.primaryRequest?.triggerKey).toBe("missing_film");
  });

  it("completes a request and stops surfacing it", () => {
    let state = createEmptyProfileState("a1", NOW);
    const built = buildRequestFromTrigger("missing_film", NOW);
    state = enqueueRequest(state, built, NOW);
    state = completeRequest(
      state,
      built.id,
      { filmStatus: "raw-clips" },
      NOW,
    );
    const result = decide(state, ctx({ missingFilmProof: false, hasShortlist: true }));
    expect(
      result.requests.some((r) => r.triggerKey === "missing_film"),
    ).toBe(false);
  });
});

describe("minor flow", () => {
  it("blocks share until guardian path is acknowledged", () => {
    let state = createEmptyProfileState("minor-1", NOW);
    state = mergeExtras(state, { filmStatus: "raw-clips", gpaBand: "3.0_3.4" }, NOW);
    const blocked = decide(
      state,
      ctx({ shareOrSaveAttempted: true }),
    );
    expect(blocked.shareBlockedForMinor).toBe(true);
    expect(blocked.primaryRequest?.module).toBe("guardian_participation");
    expect(blocked.primaryRequest?.requirement).toBe("required");
    expect(blocked.primaryRequest?.whoCanSee.toLowerCase()).toContain("guardian");

    state = acknowledgeGuardianPath(state, NOW);
    const cleared = decide(state, ctx({ shareOrSaveAttempted: true }));
    expect(cleared.shareBlockedForMinor).toBe(false);
    expect(cleared.primaryRequest?.triggerKey).not.toBe(
      "minor_saving_or_sharing_profile",
    );
  });
});

describe("no all-modules-at-once + visibility explanation", () => {
  it("never shows all module forms at once", () => {
    const state = createEmptyProfileState("a1", NOW);
    const result = decide(
      state,
      ctx({
        shareOrSaveAttempted: true,
        suspectedBarrier: true,
        missingFilmProof: true,
        schoolSelectedForOutreach: true,
        decliningConsistencyEvidence: true,
        coachClaimsNeedVerification: true,
      }),
    );
    expect(result.showsAllModulesAtOnce).toBe(false);
    expect(countRenderableModuleForms(result)).toBe(1);
    expect(result.visibleModules.length).toBeGreaterThan(1);
    expect(result.primaryRequest).not.toBeNull();
  });

  it("includes reason, benefit, visibility, effort, requirement on every request", () => {
    const result = decide(
      createEmptyProfileState("a1", NOW),
      ctx({ missingFilmProof: true }),
    );
    const req = result.primaryRequest!;
    expect(req.why.length).toBeGreaterThan(10);
    expect(req.improves.length).toBeGreaterThan(0);
    expect(req.whoCanSee.length).toBeGreaterThan(5);
    expect(req.estimatedMinutes).toBeGreaterThan(0);
    expect(requirementLabel(req.requirement)).toBeTruthy();
    expect(effortLabel(req.estimatedMinutes)).toMatch(/About/);
    expect(whoCanSeeCopy(req.visibility)).toBe(req.whoCanSee);
  });

  it("keeps academic visibility family-scoped", () => {
    const copy = whoCanSeeCopy("athlete_and_guardian");
    expect(copy).toMatch(/guardian/i);
    expect(copy).toContain("Not public");
    expect(copy.toLowerCase().startsWith("public")).toBe(false);
  });
});

describe("completion groups", () => {
  it("exposes grouped outcomes without a global percent", () => {
    const state = mergeExtras(
      createEmptyProfileState("a1", NOW),
      { primaryGoal: "Film ready", filmStatus: "raw-clips", gpaBand: "3.0_3.4" },
      NOW,
    );
    const groups = computeCompletionGroups(state, ctx());
    expect(groups).toHaveLength(Object.keys(COMPLETION_GROUP_LABELS).length);
    assertNoGlobalCompletionPercent(groups);
    expect(groups.every((g) => g.label && g.tone && g.summary)).toBe(true);
  });
});

function hasBasicsStill(result: ReturnType<typeof decide>): boolean {
  const match = result.completionGroups.find((g) => g.id === "match_quality");
  return match?.tone === "strong" || match?.tone === "building";
}
