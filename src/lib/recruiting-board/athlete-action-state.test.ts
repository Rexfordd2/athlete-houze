import { describe, expect, it } from "vitest";
import {
  classifyTargetPath,
  deriveAthleteRecruitingActionState,
} from "./athlete-action-state";
import type { AthleteFacingWeeklyPackage, RecruitingTarget } from "./types";

function makeTarget(
  overrides: Partial<RecruitingTarget> & {
    bestContactPathType: string;
    bestContactUrl?: string;
  },
): RecruitingTarget {
  return {
    id: overrides.id ?? "t1",
    athleteId: "a1",
    organizationId: "o1",
    organizationName: overrides.organizationName ?? "Test College",
    opportunityLevel: overrides.opportunityLevel ?? "college_d2",
    bestContactPathType: overrides.bestContactPathType,
    bestContactUrl: overrides.bestContactUrl ?? "https://example.edu/football",
    verificationStatus: "verified_current",
    contactPriority: "high",
    recheckAfter: "",
    nextAction: "",
    warnings: "",
    missingProof: "",
    targetTier: "best_25",
    targetRank: overrides.targetRank ?? 1,
    pathwayType: "",
    isFallback: false,
    whyThisTarget: "",
    expansionTier: "",
    fitReason: overrides.fitReason ?? "Strong fit in TX region",
    whyRecommended: "",
    riskWarning: "",
    reviewFlags: [],
  };
}

function makePkg(targets: RecruitingTarget[]): AthleteFacingWeeklyPackage {
  return {
    parsedAt: new Date().toISOString(),
    best25Targets: targets,
    additional75Targets: [],
    outreachDrafts: [],
    missingProof: [],
    pathwaySummary: null,
  };
}

describe("deriveAthleteRecruitingActionState", () => {
  it("drafts > 0 → drafts_available", () => {
    const result = deriveAthleteRecruitingActionState({
      package: makePkg([
        makeTarget({ bestContactPathType: "staff_directory" }),
      ]),
      draftCount: 3,
    });
    expect(result.state).toBe("drafts_available");
    expect(result.counts.draftCount).toBe(3);
  });

  it("zero drafts + questionnaire → questionnaire_available", () => {
    const result = deriveAthleteRecruitingActionState({
      package: makePkg([
        makeTarget({
          bestContactPathType: "recruiting_questionnaire",
          bestContactUrl: "https://example.edu/recruit",
        }),
        makeTarget({
          id: "t2",
          bestContactPathType: "staff_directory",
          bestContactUrl: "https://example.edu/staff",
        }),
      ]),
      draftCount: 0,
    });
    expect(result.state).toBe("questionnaire_available");
    expect(result.counts.questionnaireCount).toBe(1);
  });

  it("zero drafts + staff directory → staff_directory_available", () => {
    const result = deriveAthleteRecruitingActionState({
      package: makePkg([
        makeTarget({
          bestContactPathType: "staff_directory",
          bestContactUrl: "https://example.edu/staff",
        }),
      ]),
      draftCount: 0,
    });
    expect(result.state).toBe("staff_directory_available");
  });

  it("zero drafts + football page only → official_program_paths_only", () => {
    const result = deriveAthleteRecruitingActionState({
      package: makePkg([
        makeTarget({
          bestContactPathType: "general_athletics",
          bestContactUrl: "https://example.edu/athletics",
        }),
      ]),
      draftCount: 0,
    });
    expect(result.state).toBe("official_program_paths_only");
  });

  it("zero drafts + enrichment pending → contact_enrichment_pending", () => {
    const result = deriveAthleteRecruitingActionState({
      package: makePkg([
        makeTarget({
          bestContactPathType: "needs_enrichment",
          bestContactUrl: "",
        }),
      ]),
      draftCount: 0,
    });
    expect(result.state).toBe("contact_enrichment_pending");
  });

  it("zero targets + zero drafts → completed_empty", () => {
    const result = deriveAthleteRecruitingActionState({
      package: makePkg([]),
      draftCount: 0,
    });
    expect(result.state).toBe("completed_empty");
  });

  it("staff directory plus rejected questionnaire URL → staff_directory_available", () => {
    const result = deriveAthleteRecruitingActionState({
      package: makePkg([
        makeTarget({
          id: "q",
          bestContactPathType: "questionnaire",
          bestContactUrl: "not-a-url",
        }),
        makeTarget({
          id: "s",
          bestContactPathType: "staff_directory",
          bestContactUrl: "https://example.edu/staff",
        }),
      ]),
      draftCount: 0,
    });
    expect(result.state).toBe("staff_directory_available");
    expect(result.counts.questionnaireCount).toBe(0);
    expect(result.counts.staffDirectoryCount).toBe(1);
  });

  it("outreach-ready style path without drafts does not imply drafts_available", () => {
    const result = deriveAthleteRecruitingActionState({
      package: makePkg([
        makeTarget({
          bestContactPathType: "staff_directory",
          bestContactUrl: "https://example.edu/staff",
        }),
      ]),
      draftCount: 0,
    });
    expect(result.state).not.toBe("drafts_available");
    expect(result.counts.draftCount).toBe(0);
  });

  it("prefers draftCount over empty outreachDrafts bodies", () => {
    const pkg = makePkg([
      makeTarget({ bestContactPathType: "staff_directory" }),
    ]);
    pkg.outreachDrafts = [];
    const result = deriveAthleteRecruitingActionState({
      package: pkg,
      draftCount: 15,
    });
    expect(result.state).toBe("drafts_available");
  });
});

describe("classifyTargetPath", () => {
  it("does not treat unsafe questionnaire URL as questionnaire", () => {
    expect(
      classifyTargetPath(
        makeTarget({
          bestContactPathType: "questionnaire",
          bestContactUrl: "mailto:coach@example.com",
        }),
      ),
    ).toBe("enrichment_pending");
  });
});
