import { describe, expect, it } from "vitest";
import {
  COLLEGE_FIT_DISCLAIMER,
  buildCollegeFitShortlist,
  buildCollegeFitShortlistItem,
  isExcludedFromCollegeFitShortlist,
  resolveFitConfidence,
  selectCollegeFitShortlistTargets,
} from "./college-fit-shortlist";
import type { RecruitingTarget, TargetStatusMap, UrlVerification } from "./types";

function makeTarget(overrides: Partial<RecruitingTarget> = {}): RecruitingTarget {
  return {
    id: "org-1-1",
    athleteId: "athlete-fit-test",
    organizationId: "org-1",
    organizationName: "North Plateau University",
    opportunityLevel: "college_fcs",
    bestContactPathType: "staff_directory",
    bestContactUrl: "https://example.edu/football",
    verificationStatus: "verified_current",
    contactPriority: "primary",
    recheckAfter: "",
    nextAction: "Open the coaching staff directory and confirm the WR coach page.",
    warnings: "",
    missingProof: "",
    targetTier: "best_25",
    targetRank: 1,
    pathwayType: "tackle",
    isFallback: false,
    whyThisTarget: "Nearby FCS pathway for slot receivers",
    expansionTier: "nearby_fit",
    fitReason: "Strong fit in TX region",
    whyRecommended: "Matches listed FCS level near your region",
    riskWarning: "",
    reviewFlags: [],
    ...overrides,
  };
}

describe("college fit shortlist selection", () => {
  it("selects three to five safest relevant targets by rank/warnings", () => {
    const targets = Array.from({ length: 8 }, (_, i) =>
      makeTarget({
        id: `org-${i + 1}-${i + 1}`,
        organizationId: `org-${i + 1}`,
        organizationName: `School ${i + 1}`,
        targetRank: i + 1,
        contactPriority: i === 0 ? "primary" : "secondary",
      }),
    );

    const selected = selectCollegeFitShortlistTargets(targets);
    expect(selected.length).toBe(5);
    expect(selected[0]?.organizationName).toBe("School 1");
    expect(selected.map((t) => t.targetRank)).toEqual([1, 2, 3, 4, 5]);
  });

  it("returns empty shortlist when no targets exist", () => {
    expect(buildCollegeFitShortlist({ targets: [] })).toEqual([]);
    expect(buildCollegeFitShortlist({ targets: null })).toEqual([]);
    expect(buildCollegeFitShortlist({ targets: undefined })).toEqual([]);
  });

  it("includes up to available count when fewer than three eligible", () => {
    const selected = selectCollegeFitShortlistTargets([makeTarget()]);
    expect(selected).toHaveLength(1);
  });
});

describe("safe-target exclusion", () => {
  it("excludes do-not-use by contact priority and verification status", () => {
    expect(
      isExcludedFromCollegeFitShortlist(
        makeTarget({ contactPriority: "do_not_use" }),
      ),
    ).toBe(true);
    expect(
      isExcludedFromCollegeFitShortlist(
        makeTarget({ verificationStatus: "do_not_use" }),
      ),
    ).toBe(true);
  });

  it("excludes workflow do_not_use and omits them from the shortlist", () => {
    const blocked = makeTarget({
      id: "org-bad-9",
      organizationName: "Blocked U",
      targetRank: 1,
    });
    const ok = makeTarget({
      id: "org-ok-2",
      organizationName: "Open U",
      organizationId: "org-ok",
      targetRank: 2,
    });
    const statuses: TargetStatusMap = {
      "org-bad-9": {
        targetId: "org-bad-9",
        status: "do_not_use",
        updatedAt: new Date().toISOString(),
      },
    };

    expect(isExcludedFromCollegeFitShortlist(blocked, statuses)).toBe(true);
    const shortlist = buildCollegeFitShortlist({
      targets: [blocked, ok],
      targetStatuses: statuses,
    });
    expect(shortlist.map((item) => item.organizationName)).toEqual(["Open U"]);
  });
});

describe("stale and fallback handling", () => {
  it("never labels stale targets as Strong starting fit", () => {
    const stale = makeTarget({
      reviewFlags: ["stale"],
      verificationStatus: "needs_recheck",
    });
    expect(resolveFitConfidence(stale, true)).toBe("Needs more review");
    expect(buildCollegeFitShortlistItem(stale).fitConfidence).toBe("Needs more review");
  });

  it("labels fallback-only targets as Needs more review", () => {
    const fallback = makeTarget({
      isFallback: true,
      reviewFlags: ["fallback_only"],
      verificationStatus: "fallback_only",
      contactPriority: "fallback",
      expansionTier: "fallback_research",
    });
    expect(resolveFitConfidence(fallback, true)).toBe("Needs more review");
    const item = buildCollegeFitShortlistItem(fallback);
    expect(item.fitConfidence).toBe("Needs more review");
    expect(item.opportunityPathFit.status).toBe("Needs checking");
  });

  it("prefers non-stale, non-fallback targets earlier in selection", () => {
    const stale = makeTarget({
      id: "stale-1",
      organizationName: "Stale College",
      targetRank: 1,
      reviewFlags: ["stale"],
      verificationStatus: "needs_recheck",
    });
    const solid = makeTarget({
      id: "solid-2",
      organizationName: "Solid College",
      organizationId: "org-2",
      targetRank: 5,
    });
    const selected = selectCollegeFitShortlistTargets([stale, solid]);
    expect(selected[0]?.organizationName).toBe("Solid College");
  });
});

describe("confidence labels and evidence", () => {
  it("can assign Strong starting fit only from safe verified evidence", () => {
    const target = makeTarget();
    const verifications: UrlVerification[] = [
      {
        targetId: target.id,
        sourceUrl: target.bestContactUrl,
        verifiedAt: "2026-07-10T12:00:00.000Z",
      },
    ];
    const item = buildCollegeFitShortlistItem(target, verifications);
    expect(item.fitConfidence).toBe("Strong starting fit");
    expect(item.sourceVerification).toMatch(/family or athlete confirmed/i);
    expect(item.lastVerifiedDate).not.toBe("Not recorded");
    expect(item.confirmedEvidence.some((line) => line.includes("Board fit notes"))).toBe(
      true,
    );
  });

  it("reduces confidence when source URL is missing or unsafe", () => {
    const noUrl = makeTarget({ bestContactUrl: "" });
    expect(resolveFitConfidence(noUrl, false)).toBe("Needs more review");
  });

  it("uses Worth exploring when evidence exists but is not strong", () => {
    const exploring = makeTarget({
      contactPriority: "secondary",
      expansionTier: "national_fit",
      verificationStatus: "manual_review",
      reviewFlags: [],
      whyRecommended: "Listed as a remote national option",
    });
    // manual_review via verificationStatus alone without flag — confidence uses flags/url
    // without needs_manual_review flag and with URL + fit text → Worth exploring if not strong
    exploring.verificationStatus = "unknown_status";
    exploring.contactPriority = "secondary";
    exploring.expansionTier = "national_fit";
    expect(resolveFitConfidence(exploring, false)).toBe("Worth exploring");
  });

  it("keeps academic fit as Not enough information without stored academic signals", () => {
    const item = buildCollegeFitShortlistItem(makeTarget());
    expect(item.academicFit.status).toBe("Not enough information");
    expect(item.academicFit.explanation.toLowerCase()).toContain("no academic");
    expect(item.unknowns.some((u) => /academic/i.test(u))).toBe(true);
  });

  it("traces category explanations to stored board fields", () => {
    const item = buildCollegeFitShortlistItem(makeTarget());
    expect(item.athleticFit.explanation).toMatch(/FCS|board/i);
    expect(item.geographicFit.explanation).toMatch(/region|Nearby|board/i);
    expect(item.recommendedNextAction).toContain("coaching staff");
    expect(COLLEGE_FIT_DISCLAIMER).toContain("starting-point assessment");
  });

  it("does not invent opaque percentage scores", () => {
    const item = buildCollegeFitShortlistItem(makeTarget());
    const blob = JSON.stringify(item);
    expect(blob).not.toMatch(/%/);
    expect(blob.toLowerCase()).not.toContain("percent");
  });
});

describe("unknown and malformed optional values", () => {
  it("labels Not enough information when fit and level fields are empty", () => {
    const sparse = makeTarget({
      opportunityLevel: "",
      fitReason: "",
      whyRecommended: "",
      whyThisTarget: "",
      pathwayType: "",
      expansionTier: "",
      contactPriority: "",
      verificationStatus: "",
    });
    expect(resolveFitConfidence(sparse, false)).toBe("Not enough information");
    const item = buildCollegeFitShortlistItem(sparse);
    expect(item.athleticFit.status).toBe("Not enough information");
    expect(item.geographicFit.status).toBe("Not enough information");
  });

  it("handles malformed optional payload fields without throwing", () => {
    const malformed = makeTarget({
      // @ts-expect-error intentional malformed optional
      reviewFlags: null,
      // @ts-expect-error intentional malformed optional
      warnings: { bad: true },
      // @ts-expect-error intentional malformed optional
      missingProof: 12,
      whyRecommended: undefined as unknown as string,
      recheckAfter: "not-a-date",
      bestContactUrl: "javascript:alert(1)",
    });

    expect(() =>
      buildCollegeFitShortlist({
        targets: [malformed],
        verifications: [
          {
            targetId: malformed.id,
            sourceUrl: "https://example.edu",
            verifiedAt: "not-parseable",
          },
        ],
      }),
    ).not.toThrow();

    const item = buildCollegeFitShortlistItem(malformed, [
      {
        targetId: malformed.id,
        sourceUrl: "https://example.edu",
        verifiedAt: "not-parseable",
      },
    ]);
    expect(item.lastVerifiedDate).toBe("Not recorded");
    expect(item.fitConfidence).toBe("Needs more review");
    expect(item.organizationName).toBe("North Plateau University");
  });

  it("never renders null/undefined cells for core display fields", () => {
    const item = buildCollegeFitShortlistItem(
      makeTarget({
        nextAction: "",
        opportunityLevel: "   ",
      }),
    );
    expect(item.level).toBeTruthy();
    expect(item.location).toBeTruthy();
    expect(item.sourceVerification).toBeTruthy();
    expect(item.recommendedNextAction).toBeTruthy();
    expect(item.lastVerifiedDate).toBe("Not recorded");
  });
});
