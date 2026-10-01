import { afterEach, describe, expect, it, vi } from "vitest";
import { athletePassports, passportProofCards } from "@/db/schema";
import {
  buildApprovedShareScope,
  isPassportShareUsable,
  listProofCardsToPromote,
  parseApprovedShareScope,
  proofCardContentFingerprint,
  proofCardsForPublicShare,
  proofCardShareState,
  selectReviewableProofCards,
  shareReviewRequired,
  SHARE_REVIEW_REQUIRED_MESSAGE,
  shareScopeIsStale,
  type ProofCardShareFields,
} from "./approved-share-scope";

const NOW = new Date("2026-09-10T12:00:00.000Z");

function card(
  overrides: Partial<ProofCardShareFields> & Pick<ProofCardShareFields, "id" | "title">,
): ProofCardShareFields {
  return {
    athleteId: "athlete-1",
    passportId: "passport-1",
    proofKey: overrides.id,
    proofType: "performance",
    summary: `${overrides.title} summary`,
    metricLabel: "metric",
    metricValue: "1",
    evidenceUrl: null,
    confidenceScore: 80,
    visibility: "internal",
    approvalStatus: "draft",
    metadata: {},
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe("approved share scope", () => {
  const included = card({
    id: "card-included",
    title: "MARKER_INCLUDED_alpha",
    summary: "Visible to coaches after publish",
  });
  const rejected = card({
    id: "card-rejected",
    title: "MARKER_REJECTED_bravo",
    approvalStatus: "rejected",
  });
  const excluded = card({
    id: "card-excluded",
    title: "MARKER_PRIVATE_charlie",
    metadata: { excludedFromShare: true },
  });
  const unlinked = card({
    id: "card-unlinked",
    title: "MARKER_UNLINKED_delta",
    passportId: null,
  });
  const foreign = card({
    id: "card-foreign",
    title: "MARKER_FOREIGN_echo",
    athleteId: "athlete-other",
  });
  const otherPassport = card({
    id: "card-other-passport",
    title: "MARKER_OTHER_PASSPORT_foxtrot",
    passportId: "passport-2",
  });

  const reviewableSet = [
    included,
    rejected,
    excluded,
    unlinked,
    foreign,
    otherPassport,
  ];

  it("reviewable cards exclude rejected, private, unlinked, and foreign rows", () => {
    const reviewable = selectReviewableProofCards(reviewableSet, {
      athleteId: "athlete-1",
      passportId: "passport-1",
    });
    expect(reviewable.map((row) => row.title)).toEqual(["MARKER_INCLUDED_alpha"]);
  });

  it("approval snapshot binds to the exact reviewed content fingerprint", () => {
    const scope = buildApprovedShareScope(reviewableSet, {
      athleteId: "athlete-1",
      passportId: "passport-1",
      reviewedBy: "Preview Parent Cole",
      reviewedAt: NOW,
    });
    expect(scope.cards).toHaveLength(1);
    expect(scope.cards[0]?.id).toBe("card-included");
    expect(scope.cards[0]?.contentFingerprint).toBe(
      proofCardContentFingerprint(included),
    );
    expect(parseApprovedShareScope({ approvedShareScope: scope })).toEqual(scope);
  });

  it("publish promotion keeps excluded cards private even if owned by the same athlete", () => {
    const scope = buildApprovedShareScope(reviewableSet, {
      athleteId: "athlete-1",
      passportId: "passport-1",
      reviewedBy: "Preview Parent Cole",
      reviewedAt: NOW,
    });
    const postApproval = card({
      id: "card-post-approval",
      title: "MARKER_POST_APPROVAL_golf",
      summary: "Added after the reviewer approved",
      updatedAt: new Date("2026-09-10T13:00:00.000Z"),
    });
    const edited = {
      ...included,
      summary: "MATERIAL EDIT after approval",
      updatedAt: new Date("2026-09-10T13:00:00.000Z"),
    };
    const toPromote = listProofCardsToPromote(
      [edited, rejected, excluded, unlinked, foreign, otherPassport, postApproval],
      { athleteId: "athlete-1", passportId: "passport-1" },
      scope,
    );
    expect(toPromote.map((row) => row.id)).toEqual([]);
  });

  it("promotes the approved card only when its fingerprint still matches", () => {
    const scope = buildApprovedShareScope(reviewableSet, {
      athleteId: "athlete-1",
      passportId: "passport-1",
      reviewedBy: "Preview Parent Cole",
      reviewedAt: NOW,
    });
    const toPromote = listProofCardsToPromote(reviewableSet, {
      athleteId: "athlete-1",
      passportId: "passport-1",
    }, scope);
    expect(toPromote.map((row) => row.title)).toEqual(["MARKER_INCLUDED_alpha"]);
  });

  it("public share data keeps unique excluded markers out and serves the approved snapshot after an edit", () => {
    const scope = buildApprovedShareScope(reviewableSet, {
      athleteId: "athlete-1",
      passportId: "passport-1",
      reviewedBy: "Preview Parent Cole",
      reviewedAt: NOW,
    });
    const promotedIncluded = {
      ...included,
      approvalStatus: "approved" as const,
      visibility: "private_share" as const,
    };
    const wronglyPromotedRejected = {
      ...rejected,
      approvalStatus: "approved" as const,
      visibility: "private_share" as const,
    };
    const editedLive = {
      ...promotedIncluded,
      summary: "Silently changed after share",
    };
    const postApproval = {
      ...card({
        id: "card-post-approval",
        title: "MARKER_POST_APPROVAL_golf",
        approvalStatus: "approved",
        visibility: "private_share",
      }),
    };

    const shared = proofCardsForPublicShare(
      [editedLive, wronglyPromotedRejected, postApproval],
      scope,
    );
    const titles = shared.map((row) => row.title);
    const summaries = shared.map((row) => row.summary);
    expect(titles).toEqual(["MARKER_INCLUDED_alpha"]);
    expect(summaries).toEqual(["Visible to coaches after publish"]);
    expect(titles.join(" ")).not.toMatch(/MARKER_REJECTED|MARKER_PRIVATE|MARKER_UNLINKED|MARKER_POST_APPROVAL|MARKER_FOREIGN|MARKER_OTHER_PASSPORT/);
  });

  it("legacy published passports without a snapshot expose no coach-visible proof", () => {
    const live = {
      ...included,
      approvalStatus: "approved" as const,
      visibility: "private_share" as const,
    };
    expect(proofCardsForPublicShare([live], null).map((row) => row.id)).toEqual(
      [],
    );
  });

  it("malformed or unsupported review scopes authorize no proof", () => {
    const live = {
      ...included,
      approvalStatus: "approved" as const,
      visibility: "private_share" as const,
    };
    expect(
      proofCardsForPublicShare(
        [live],
        parseApprovedShareScope({
          approvedShareScope: { version: 99, reviewedAt: "x", reviewedBy: "y", cards: [] },
        }),
      ),
    ).toEqual([]);
    expect(
      proofCardsForPublicShare(
        [live],
        parseApprovedShareScope({
          approvedShareScope: { version: 1, reviewedAt: NOW.toISOString() },
        }),
      ),
    ).toEqual([]);
  });

  it("withdraws a previously scoped card that is later rejected, private, excluded, or unlinked", () => {
    const scope = buildApprovedShareScope([included], {
      athleteId: "athlete-1",
      passportId: "passport-1",
      reviewedBy: "Preview Parent Cole",
      reviewedAt: NOW,
    });
    const promoted = {
      ...included,
      approvalStatus: "approved" as const,
      visibility: "private_share" as const,
    };
    expect(
      proofCardsForPublicShare(
        [{ ...promoted, approvalStatus: "rejected" }],
        scope,
      ),
    ).toEqual([]);
    expect(
      proofCardsForPublicShare(
        [{ ...promoted, visibility: "internal" }],
        scope,
      ),
    ).toEqual([]);
    expect(
      proofCardsForPublicShare(
        [{ ...promoted, metadata: { excludedFromShare: true } }],
        scope,
      ),
    ).toEqual([]);
    expect(
      proofCardsForPublicShare(
        [{ ...promoted, passportId: null }],
        scope,
      ),
    ).toEqual([]);
  });

  it("keeps reviewed confidence and copy after a live edit", () => {
    const scope = buildApprovedShareScope([included], {
      athleteId: "athlete-1",
      passportId: "passport-1",
      reviewedBy: "Preview Parent Cole",
      reviewedAt: NOW,
    });
    const edited = {
      ...included,
      approvalStatus: "approved" as const,
      visibility: "private_share" as const,
      summary: "Silently changed after share",
      confidenceScore: 12,
    };
    const shared = proofCardsForPublicShare([edited], scope);
    expect(shared).toHaveLength(1);
    expect(shared[0]?.summary).toBe("Visible to coaches after publish");
    expect(shared[0]?.confidenceScore).toBe(80);
  });

  it("marks scope stale when a new reviewable card appears after approval", () => {
    const scope = buildApprovedShareScope([included], {
      athleteId: "athlete-1",
      passportId: "passport-1",
      reviewedBy: "Preview Parent Cole",
      reviewedAt: NOW,
    });
    const added = card({
      id: "card-new",
      title: "MARKER_NEW_hotel",
    });
    expect(
      shareScopeIsStale([included, added], {
        athleteId: "athlete-1",
        passportId: "passport-1",
      }, scope),
    ).toBe(true);
    expect(
      shareScopeIsStale([included], {
        athleteId: "athlete-1",
        passportId: "passport-1",
      }, scope),
    ).toBe(false);
  });

  it("explicit re-review snapshots the new eligible card so a later publish can share it", () => {
    const first = buildApprovedShareScope([included], {
      athleteId: "athlete-1",
      passportId: "passport-1",
      reviewedBy: "Preview Parent Cole",
      reviewedAt: NOW,
    });
    const added = card({
      id: "card-new",
      title: "MARKER_NEW_hotel",
    });
    expect(
      listProofCardsToPromote([included, added], {
        athleteId: "athlete-1",
        passportId: "passport-1",
      }, first).map((row) => row.id),
    ).toEqual(["card-included"]);

    const reReview = buildApprovedShareScope([included, added], {
      athleteId: "athlete-1",
      passportId: "passport-1",
      reviewedBy: "Preview Parent Cole",
      reviewedAt: new Date("2026-09-10T14:00:00.000Z"),
    });
    expect(
      listProofCardsToPromote([included, added], {
        athleteId: "athlete-1",
        passportId: "passport-1",
      }, reReview).map((row) => row.id).sort(),
    ).toEqual(["card-included", "card-new"]);
  });

  it("labels stored share state for UI and regression checks", () => {
    const scope = buildApprovedShareScope([included], {
      athleteId: "athlete-1",
      passportId: "passport-1",
      reviewedBy: "Preview Parent Cole",
      reviewedAt: NOW,
    });
    const input = { athleteId: "athlete-1", passportId: "passport-1" };
    expect(proofCardShareState(included, input, scope)).toBe("approved-share");
    expect(proofCardShareState(rejected, input, scope)).toBe("rejected");
    expect(proofCardShareState(excluded, input, scope)).toBe("excluded");
    expect(proofCardShareState(unlinked, input, scope)).toBe("excluded");
    expect(
      proofCardShareState(
        card({ id: "card-new", title: "pending" }),
        input,
        scope,
      ),
    ).toBe("pending");
  });

  it("treats a missing scope as review-required, not as reconstructed approval", () => {
    const live = {
      ...included,
      approvalStatus: "approved" as const,
      visibility: "private_share" as const,
    };
    expect(shareReviewRequired(undefined)).toBe(true);
    expect(shareReviewRequired({ approvalStatus: "approved" })).toBe(true);
    expect(
      isPassportShareUsable({
        status: "published",
        visibility: "private_share",
        approvalStatus: "approved",
        metadata: {},
      }),
    ).toEqual({ usable: false, reason: "review_required" });
    expect(SHARE_REVIEW_REQUIRED_MESSAGE).toBe("Review required before sharing");
    const scoped = buildApprovedShareScope([included], {
      athleteId: "athlete-1",
      passportId: "passport-1",
      reviewedBy: "Preview Parent Cole",
      reviewedAt: NOW,
    });
    expect(
      isPassportShareUsable({
        status: "published",
        visibility: "private_share",
        approvalStatus: "approved",
        metadata: { approvedShareScope: scoped },
      }).usable,
    ).toBe(true);
    expect(proofCardShareState(live, { athleteId: "athlete-1", passportId: "passport-1" }, null)).toBe(
      "pending",
    );
  });
});

describe("publishAthletePassport review boundary", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function stubEligibleReadiness(
    proofCards: ProofCardShareFields[],
    overallScore = 80,
  ) {
    vi.spyOn(await import("./build-passport-context"), "buildPassportContext")
      .mockResolvedValue({ proofCards } as never);
    vi.spyOn(
      await import("./compute-passport-readiness"),
      "computePassportReadiness",
    ).mockReturnValue({
      overallScore,
      profileCompleteness: overallScore,
      performanceProof: overallScore,
      contentProof: overallScore,
      recruitingReadiness: overallScore,
      sponsorReadiness: 0,
      reviewReadiness: overallScore,
      missingItems: [],
      nextBestActions: [],
    });
  }

  it("does not blanket-approve unlinked or rejected cards", async () => {
    const { publishAthletePassport } = await import("./publish-athlete-passport");

    const included = card({
      id: "11111111-1111-4111-8111-111111111111",
      title: "MARKER_INCLUDED_live",
    });
    const rejected = card({
      id: "22222222-2222-4222-8222-222222222222",
      title: "MARKER_REJECTED_live",
      approvalStatus: "rejected",
    });
    const unlinked = card({
      id: "33333333-3333-4333-8333-333333333333",
      title: "MARKER_UNLINKED_live",
      passportId: null,
    });
    const cards = [included, rejected, unlinked];
    const scope = buildApprovedShareScope(cards, {
      athleteId: "athlete-1",
      passportId: "passport-1",
      reviewedBy: "Preview Parent Cole",
      reviewedAt: NOW,
    });
    const passport = {
      id: "passport-1",
      athleteId: "athlete-1",
      readinessScore: 80,
      humanReviewRequired: true,
      approvalStatus: "approved",
      status: "pending_review",
      visibility: "internal",
      publishedAt: null,
      readinessBreakdown: {},
      metadata: { approvedShareScope: scope },
      updatedAt: NOW,
    };

    const proofUpdates: Array<Record<string, unknown>> = [];
    const db = {
      select: vi.fn().mockImplementation(() => ({
        from: (table: unknown) => ({
          where: () => {
            const rows =
              table === athletePassports
                ? [passport]
                : table === passportProofCards
                  ? cards.filter((row) => row.passportId === "passport-1")
                  : [];
            return {
              limit: async () => rows.slice(0, 1),
              then: (
                resolve: (value: unknown) => unknown,
                reject?: (reason: unknown) => unknown,
              ) => Promise.resolve(rows).then(resolve, reject),
            };
          },
        }),
      })),
      update: vi.fn().mockImplementation((table: unknown) => ({
        set: (values: Record<string, unknown>) => ({
          where: () => ({
            returning: async () => {
              if (table === athletePassports) {
                Object.assign(passport, values);
                return [{ id: passport.id }];
              }
              if (table === passportProofCards) {
                proofUpdates.push(values);
                const ids = listProofCardsToPromote(
                  cards,
                  { athleteId: "athlete-1", passportId: "passport-1" },
                  scope,
                ).map((row) => row.id);
                for (const row of cards) {
                  if (!ids.includes(row.id)) continue;
                  Object.assign(row, values);
                }
                return ids.map((id) => ({ id }));
              }
              return [];
            },
          }),
        }),
      })),
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([{ id: "event-1" }]),
        }),
      }),
    };

    await stubEligibleReadiness(cards);
    const result = await publishAthletePassport(db as never, {
      athleteId: "athlete-1",
      passportId: "passport-1",
    });
    expect(result.status).toBe("published");
    expect(included.approvalStatus).toBe("approved");
    expect(included.visibility).toBe("private_share");
    expect(rejected.approvalStatus).toBe("rejected");
    expect(rejected.visibility).toBe("internal");
    expect(unlinked.approvalStatus).toBe("draft");
    expect(unlinked.visibility).toBe("internal");
    expect(unlinked.passportId).toBeNull();
    expect(proofUpdates).toHaveLength(1);
  });

  it("reverts the passport when proof promotion throws so nothing becomes shareable", async () => {
    const { publishAthletePassport } = await import("./publish-athlete-passport");
    const included = card({
      id: "11111111-1111-4111-8111-111111111111",
      title: "MARKER_INCLUDED_live",
    });
    const scope = buildApprovedShareScope([included], {
      athleteId: "athlete-1",
      passportId: "passport-1",
      reviewedBy: "Preview Parent Cole",
      reviewedAt: NOW,
    });
    const passport = {
      id: "passport-1",
      athleteId: "athlete-1",
      readinessScore: 80,
      humanReviewRequired: true,
      approvalStatus: "approved",
      status: "pending_review",
      visibility: "internal",
      publishedAt: null,
      readinessBreakdown: {},
      metadata: { approvedShareScope: scope },
      updatedAt: NOW,
    };
    const statuses: string[] = [];

    const db = {
      select: vi.fn().mockImplementation(() => ({
        from: (table: unknown) => ({
          where: () => {
            const rows = table === athletePassports ? [passport] : [included];
            return {
              limit: async () => rows.slice(0, 1),
              then: (
                resolve: (value: unknown) => unknown,
                reject?: (reason: unknown) => unknown,
              ) => Promise.resolve(rows).then(resolve, reject),
            };
          },
        }),
      })),
      update: vi.fn().mockImplementation((table: unknown) => ({
        set: (values: Record<string, unknown>) => ({
          where: () => {
            const apply = async () => {
              if (table === athletePassports) {
                statuses.push(String(values.status ?? passport.status));
                Object.assign(passport, values);
                return [{ id: passport.id }];
              }
              throw new Error("synthetic promotion failure");
            };
            const promise = apply();
            return Object.assign(promise, { returning: () => promise });
          },
        }),
      })),
      insert: vi.fn(),
    };

    vi.spyOn(await import("./build-passport-context"), "buildPassportContext")
      .mockResolvedValue({ proofCards: [included] } as never);
    vi.spyOn(
      await import("./compute-passport-readiness"),
      "computePassportReadiness",
    ).mockReturnValue({
      overallScore: 80,
      profileCompleteness: 80,
      performanceProof: 80,
      contentProof: 80,
      recruitingReadiness: 80,
      sponsorReadiness: 0,
      reviewReadiness: 80,
      missingItems: [],
      nextBestActions: [],
    });

    await expect(
      publishAthletePassport(db as never, {
        athleteId: "athlete-1",
        passportId: "passport-1",
      }),
    ).rejects.toThrow(/synthetic promotion failure/);
    expect(statuses).toContain("published");
    expect(statuses.at(-1)).toBe("pending_review");
    expect(passport.status).toBe("pending_review");
    expect(included.approvalStatus).toBe("draft");
    expect(included.visibility).toBe("internal");
  });
});
