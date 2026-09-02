import { describe, expect, it } from "vitest";
import { containsBannedClaim } from "@/lib/athlete-houze/safety";
import {
  FITMAP_DECISION_DISCLAIMER,
  FITMAP_DECISION_INTRO,
  FITMAP_EVAL_DISCLAIMER,
  FITMAP_EVAL_INTRO,
  FITMAP_DISCLAIMER,
  FITMAP_EMPTY_BOARD_COPY,
  FITMAP_INTRO,
  FITMAP_INVALID_SESSION_COPY,
  FITMAP_NO_SESSION_COPY,
  buildFitMapView,
} from "@/lib/fitmap";
import type { RecruitingTarget, TargetStatusMap } from "@/lib/recruiting-board/types";

const SESSION_ID = "11111111-1111-4111-8111-111111111111";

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

describe("buildFitMapView", () => {
  it("returns no_session when the selector is missing", () => {
    expect(buildFitMapView({ sessionId: null, targets: [makeTarget()] }).kind).toBe(
      "no_session",
    );
    expect(buildFitMapView({ sessionId: "  ", targets: [makeTarget()] }).kind).toBe(
      "no_session",
    );
  });

  it("returns invalid_session for non-UUID selectors", () => {
    expect(buildFitMapView({ sessionId: "sess-123", targets: [makeTarget()] }).kind).toBe(
      "invalid_session",
    );
  });

  it("returns empty_board when a valid session has no targets", () => {
    const view = buildFitMapView({ sessionId: SESSION_ID, targets: [] });
    expect(view).toEqual({ kind: "empty_board", sessionId: SESSION_ID });
    expect(buildFitMapView({ sessionId: SESSION_ID, targets: null }).kind).toBe(
      "empty_board",
    );
    expect(
      buildFitMapView({
        sessionId: SESSION_ID,
        targets: [],
        boardStatus: "completed_empty",
      }).kind,
    ).toBe("empty_board");
  });

  it("returns failed_board when a valid session failed without targets", () => {
    expect(
      buildFitMapView({
        sessionId: SESSION_ID,
        targets: [],
        boardStatus: "failed",
      }),
    ).toEqual({ kind: "failed_board", sessionId: SESSION_ID });
  });

  it("builds a shortlist and provenance from stored board fields only", () => {
    const targets = [
      makeTarget(),
      makeTarget({
        id: "org-2-2",
        organizationId: "org-2",
        organizationName: "Cedar Ridge College",
        targetRank: 2,
        bestContactUrl: "",
      }),
    ];
    const view = buildFitMapView({ sessionId: SESSION_ID, targets });
    expect(view.kind).toBe("ready");
    if (view.kind !== "ready") return;
    expect(view.sessionId).toBe(SESSION_ID);
    expect(view.boardTargetCount).toBe(2);
    expect(view.shortlist.length).toBe(2);
    expect(view.comparableTargets.length).toBe(2);
    expect(view.provenance).toHaveLength(2);
    expect(view.provenance[0]?.sourceUrl).toBe("https://example.edu/football");
    expect(view.provenance[0]?.officialSourceStored).toBe(true);
    expect(view.provenance[1]?.sourceUrl).toBeNull();
    expect(view.provenance[1]?.officialSourceStored).toBe(false);
    expect(JSON.stringify(view)).not.toMatch(/North Valley|Riverside State|Lakeview Technical/);
  });

  it("does not invent a source URL for javascript or empty values", () => {
    const view = buildFitMapView({
      sessionId: SESSION_ID,
      targets: [
        makeTarget({ bestContactUrl: "javascript:alert(1)" }),
      ],
    });
    expect(view.kind).toBe("ready");
    if (view.kind !== "ready") return;
    expect(view.provenance[0]?.sourceUrl).toBeNull();
    expect(view.provenance[0]?.officialSourceStored).toBe(false);
  });

  it("excludes do-not-use targets from the shortlist", () => {
    const statuses: TargetStatusMap = {
      "org-blocked": {
        targetId: "org-blocked",
        status: "do_not_use",
        updatedAt: "2026-08-01T00:00:00.000Z",
      },
    };
    const view = buildFitMapView({
      sessionId: SESSION_ID,
      targetStatuses: statuses,
      targets: [
        makeTarget({
          id: "org-blocked",
          contactPriority: "do_not_use",
          verificationStatus: "do_not_use",
        }),
        makeTarget({
          id: "org-ok",
          organizationId: "org-ok",
          organizationName: "Open Ridge University",
          targetRank: 2,
        }),
      ],
    });
    expect(view.kind).toBe("ready");
    if (view.kind !== "ready") return;
    expect(view.shortlist.map((item) => item.organizationName)).toEqual([
      "Open Ridge University",
    ]);
  });
});

describe("FitMap copy safety", () => {
  it("uses planning-aid language without banned claims", () => {
    const corpus = [
      FITMAP_DISCLAIMER,
      FITMAP_INTRO,
      FITMAP_NO_SESSION_COPY,
      FITMAP_INVALID_SESSION_COPY,
      FITMAP_EMPTY_BOARD_COPY,
      FITMAP_DECISION_INTRO,
      FITMAP_DECISION_DISCLAIMER,
      FITMAP_EVAL_INTRO,
      FITMAP_EVAL_DISCLAIMER,
    ].join("\n");
    expect(containsBannedClaim(corpus)).toBe(false);
    expect(corpus).toMatch(/planning aid/i);
    expect(corpus).not.toMatch(/guaranteed/i);
    expect(corpus).not.toMatch(/Recruiter Map/);
  });
});
