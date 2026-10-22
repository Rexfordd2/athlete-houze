import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  gateBoardSummaryForClient,
  OWNED_BOARD_BEST25_LIMIT,
  OWNED_BOARD_SUMMARY_MAX_BYTES,
  type OwnedBoardSummary,
} from "./load-owned-board-summary";
import { decideRecruitingNextAction } from "./decide-recruiting-next-action";
import type { RecruitingTarget } from "./types";

function makeTarget(rank: number): RecruitingTarget {
  return {
    id: `org-${rank}-${rank}`,
    athleteId: "athlete-1",
    organizationId: `org-${rank}`,
    organizationName: `School ${rank}`,
    opportunityLevel: "D2",
    bestContactPathType: "staff_directory",
    bestContactUrl: `https://example.edu/football/${rank}`,
    verificationStatus: "verified_current",
    contactPriority: "primary",
    recheckAfter: "",
    nextAction: "Verify source",
    warnings: "",
    missingProof: "",
    targetTier: "best_25",
    targetRank: rank,
    pathwayType: "college",
    isFallback: false,
    whyThisTarget: "Fit",
    expansionTier: "",
    fitReason: "TX fit",
    whyRecommended: "Fit",
    riskWarning: "",
    reviewFlags: [],
  };
}

function makeSummary(
  overrides: Partial<OwnedBoardSummary> = {},
): OwnedBoardSummary {
  return {
    sessionId: "11111111-1111-4111-8111-111111111111",
    status: "completed",
    stage: "done",
    isDevDemo: false,
    publicError: null,
    draftCount: 3,
    best25Targets: [makeTarget(1), makeTarget(2)],
    missingProof: [],
    verifications: [],
    targetStatuses: {},
    outreachDrafts: [],
    weeklyTracker: {
      days: {
        day1: { status: "not_started", notes: "" },
        day2: { status: "not_started", notes: "" },
        day3: { status: "not_started", notes: "" },
        day5: { status: "not_started", notes: "" },
        day7: { status: "not_started", notes: "" },
      },
      updatedAt: new Date().toISOString(),
    },
    optionalDegraded: false,
    sourceType: "local_engine",
    athleteId: "athlete-1",
    ...overrides,
  };
}

describe("loadOwnedBoardSummary source contract", () => {
  const source = readFileSync(
    path.join(process.cwd(), "src/lib/recruiting-board/load-owned-board-summary.ts"),
    "utf8",
  );

  it("uses a slim session projection without SELECT * or report markdown columns", () => {
    expect(source).toContain("package_summary_json->>'stage'");
    expect(source).toContain("output_counts_json");
    expect(source).not.toMatch(
      /select\s+\*\s+from\s+recruiting_board_sessions/i,
    );
    expect(source).toContain("intake_snapshot_json->>'filmLinkOptional'");
    expect(source).toContain("intake_snapshot_json->>'profileLinkOptional'");
    expect(source).not.toMatch(/^\s*intake_snapshot_json\s*(?:,|$)/m);
    expect(source).not.toContain(
      "intakeSnapshotJson: recruitingBoardSessions.intakeSnapshotJson,",
    );
    // Gate may blank operator doc keys; SQL must never select the markdown columns.
    expect(source).toMatch(/package_summary_json->>'stage'/);
    expect(source).not.toMatch(
      /package_summary_json->>'targetExpansionReportMd'/,
    );
    expect(source).not.toMatch(/package_summary_json->>'readmeWeeklyUseMd'/);
  });

  it("bounds Best 25 targets and does not load drafts on board surface by default", () => {
    expect(source).toContain("limit ${OWNED_BOARD_BEST25_LIMIT}");
    expect(source).toContain("board_type = 'best_25'");
    expect(source).toContain('surface === "drafts"');
    expect(OWNED_BOARD_BEST25_LIMIT).toBe(25);
  });

  it("board GET route uses cold-safe first-paint by default; drafts/plan hydrate via summary", () => {
    const route = readFileSync(
      path.join(
        process.cwd(),
        "src/app/api/recruiting-board/[sessionId]/route.ts",
      ),
      "utf8",
    );
    expect(route).toContain("getOwnedBoardFirstPaintColdSafe");
    expect(route).toContain("loadOwnedBoardSummary");
    expect(route).toContain("requireApiOwnedSession");
    expect(route).toContain("gateBoardSummaryForClient");
    expect(route).not.toContain("sync-external-engine-session");
    expect(route).not.toMatch(/loadSession\(/);
    expect(route).toMatch(/surface === \"board\"|parseSurface/);
  });
});

describe("gateBoardSummaryForClient", () => {
  it("omits Additional 75 and draft bodies while preserving Best 25 order and draftCount", () => {
    const gated = gateBoardSummaryForClient(
      makeSummary({
        best25Targets: [makeTarget(1), makeTarget(2), makeTarget(3)],
        draftCount: 5,
        outreachDrafts: [],
      }),
    );

    expect(gated.package?.best25Targets.map((t) => t.targetRank)).toEqual([
      1, 2, 3,
    ]);
    expect(gated.package?.additional75Targets).toEqual([]);
    expect(gated.package?.pathwaySummary).toBeNull();
    expect(gated.package?.outreachDrafts).toEqual([]);
    expect(gated.draftCount).toBe(5);

    const withNote = gateBoardSummaryForClient(
      makeSummary({
        eligibilityNote:
          "83 verified football programs were saved. The board was not filled out to 100.",
        verifiedRecommendationCount: 83,
        withheldCount: 17,
        pathwayBest25Count: 25,
        pathwayAdditionalCount: 58,
      }),
    );
    expect(withNote.package?.additional75Targets).toEqual([]);
    expect(withNote.package?.pathwaySummary?.eligibilityNote).toMatch(/not filled out to 100/i);
    expect(withNote.package?.pathwaySummary?.verifiedRecommendationCount).toBe(83);
    expect(withNote.package?.pathwaySummary?.additional75Count).toBe(58);
    expect(JSON.stringify(withNote)).not.toContain("targetExpansionReportMd");
    expect(JSON.stringify(gated)).not.toContain("intake");
    expect(JSON.stringify(gated)).not.toContain("targetExpansionReportMd");
  });

  it("renders honest empty package fields for zero-target completed boards", () => {
    const gated = gateBoardSummaryForClient(
      makeSummary({ best25Targets: [], missingProof: [], outreachDrafts: [] }),
    );
    expect(gated.status).toBe("completed_empty");
    expect(gated.package?.best25Targets ?? []).toEqual([]);
    expect(gated.verificationProgress.total).toBe(0);
  });

  it("keeps response under the soft byte budget for a full Best 25", () => {
    const gated = gateBoardSummaryForClient(
      makeSummary({
        best25Targets: Array.from({ length: 25 }, (_, i) => makeTarget(i + 1)),
      }),
    );
    const bytes = Buffer.byteLength(JSON.stringify(gated), "utf8");
    expect(bytes).toBeLessThanOrEqual(OWNED_BOARD_SUMMARY_MAX_BYTES);
  });
});

describe("next-action draftCount parity", () => {
  it("treats draftCount like hydrated drafts for personalization branch", () => {
    const verifiedTargets = [makeTarget(1)];
    const base = {
      sessionId: "11111111-1111-4111-8111-111111111111",
      status: "completed" as const,
      package: {
        parsedAt: new Date().toISOString(),
        best25Targets: verifiedTargets,
        additional75Targets: [],
        outreachDrafts: [],
        missingProof: [],
        pathwaySummary: null,
      },
      verifications: [
        {
          targetId: verifiedTargets[0]!.id,
          sourceUrl: verifiedTargets[0]!.bestContactUrl,
          verifiedAt: new Date().toISOString(),
        },
      ],
      verificationProgress: {
        total: 1,
        verified: 1,
        allVerified: true,
      },
      targetStatuses: {
        [verifiedTargets[0]!.id]: {
          targetId: verifiedTargets[0]!.id,
          status: "source_verified" as const,
          updatedAt: new Date().toISOString(),
        },
      },
      targetStatusProgress: {
        total: 1,
        verified: 1,
        draftReady: 0,
        contactedManually: 0,
        followUpNeeded: 0,
        needsReview: 0,
      },
    };

    const withCount = decideRecruitingNextAction({
      ...base,
      draftCount: 2,
    });
    const withBodies = decideRecruitingNextAction({
      ...base,
      draftCount: 0,
      package: {
        ...base.package,
        outreachDrafts: [
          {
            id: "draft-1",
            athleteId: "athlete-1",
            organizationName: "School 1",
            draftSubject: "Hello",
            draftBody: "Body",
            followUpDays: 7,
            warnings: "",
            draftOnly: true,
          },
        ],
      },
    });

    expect(withCount.actionKey).toBe("draft_requires_personalization");
    expect(withBodies.actionKey).toBe("draft_requires_personalization");
  });
});
