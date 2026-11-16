import { describe, expect, it } from "vitest";
import {
  buildApprovedShareScope,
  parseApprovedShareScope,
} from "./approved-share-scope";
import type { ProofCardShareFields } from "./approved-share-scope";
import {
  DEFAULT_AUTHORIZED_SYNTHETIC_ATHLETE_ID,
  classifyIdentity,
  classifyReviewEvidence,
  classifyShareScope,
  nameHeuristicSyntheticOrPreview,
  parseAuthorizedIdList,
  redactAuditError,
  summarizeShareScopeAudit,
  type AuditPassportRow,
} from "./production-share-scope-audit";

const NOW = "2026-09-10T12:00:00.000Z";
const SYNTHETIC_ID = DEFAULT_AUTHORIZED_SYNTHETIC_ATHLETE_ID;
const UNKNOWN_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const REAL_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CARD_A = "11111111-1111-4111-8111-111111111111";
const CARD_B = "22222222-2222-4222-8222-222222222222";

function validScope(overrides: Record<string, unknown> = {}) {
  return {
    version: 1,
    reviewedAt: NOW,
    reviewedBy: "Preview Parent Cole",
    cards: [
      {
        id: CARD_A,
        proofKey: "card-a",
        proofType: "performance",
        title: "Reviewed title",
        summary: "Reviewed summary",
        metricLabel: "metric",
        metricValue: "1",
        evidenceUrl: null,
        confidenceScore: 80,
        contentFingerprint: "abc",
        updatedAt: NOW,
      },
    ],
    ...overrides,
  };
}

function cardFields(): ProofCardShareFields {
  return {
    id: CARD_A,
    athleteId: "athlete-1",
    passportId: "passport-1",
    proofKey: "card-a",
    proofType: "performance",
    title: "Reviewed title",
    summary: "Reviewed summary",
    metricLabel: "metric",
    metricValue: "1",
    evidenceUrl: null,
    confidenceScore: 80,
    visibility: "internal",
    approvalStatus: "draft",
    metadata: {},
    createdAt: new Date(NOW),
    updatedAt: new Date(NOW),
  };
}

function row(overrides: Partial<AuditPassportRow> = {}): AuditPassportRow {
  return {
    passportId: "passport-1",
    athleteId: UNKNOWN_ID,
    metadata: { approvedShareScope: validScope() },
    displayName: "Unverified athlete",
    headline: "Quarterback",
    activeLinkCount: 1,
    proofCards: [
      {
        id: CARD_A,
        approvalStatus: "approved",
        visibility: "private_share",
      },
    ],
    reviewEvents: [],
    ...overrides,
  };
}

const emptyLists = {
  syntheticAthleteIds: [SYNTHETIC_ID],
  realAthleteIds: [] as string[],
};

describe("production share-scope audit classification", () => {
  it("treats missing, null, and non-object scopes as missing_or_invalid using the runtime parser", () => {
    expect(classifyShareScope(undefined).kind).toBe("missing_or_invalid");
    expect(classifyShareScope(null).kind).toBe("missing_or_invalid");
    expect(classifyShareScope({}).kind).toBe("missing_or_invalid");
    expect(classifyShareScope({ approvedShareScope: null }).kind).toBe(
      "missing_or_invalid",
    );
    expect(classifyShareScope({ approvedShareScope: [] }).kind).toBe(
      "missing_or_invalid",
    );
    expect(parseApprovedShareScope({ approvedShareScope: null })).toBeNull();
    expect(classifyShareScope(undefined)).toMatchObject({
      kind: "missing_or_invalid",
      reason: "missing",
    });
    expect(classifyShareScope({ approvedShareScope: [] })).toMatchObject({
      kind: "missing_or_invalid",
      reason: "not_object",
    });
  });

  it("treats a scope object with missing cards as invalid, matching the parser not SQL NULL", () => {
    const metadata = {
      approvedShareScope: {
        version: 1,
        reviewedAt: NOW,
        reviewedBy: "Preview Parent Cole",
      },
    };
    expect(parseApprovedShareScope(metadata)).toBeNull();
    expect(classifyShareScope(metadata)).toEqual({
      kind: "missing_or_invalid",
      reason: "cards_missing_or_not_array",
    });
  });

  it("treats malformed card entries as invalid even when cards is an array", () => {
    const metadata = {
      approvedShareScope: validScope({
        cards: [{ id: CARD_A, title: "incomplete" }],
      }),
    };
    expect(parseApprovedShareScope(metadata)).toBeNull();
    expect(classifyShareScope(metadata)).toEqual({
      kind: "missing_or_invalid",
      reason: "malformed_card_entry",
    });
  });

  it("rejects string version '1' the same way the runtime parser does", () => {
    const metadata = {
      approvedShareScope: validScope({ version: "1" }),
    };
    expect(parseApprovedShareScope(metadata)).toBeNull();
    expect(classifyShareScope(metadata)).toEqual({
      kind: "missing_or_invalid",
      reason: "unsupported_version",
    });
  });

  it("classifies a parser-valid scope as valid and labels empty reviewer/cards as stricter, not invalid", () => {
    const emptyReviewer = {
      approvedShareScope: validScope({ reviewedBy: "", cards: [] }),
    };
    expect(parseApprovedShareScope(emptyReviewer)).not.toBeNull();
    const classified = classifyShareScope(emptyReviewer);
    expect(classified.kind).toBe("valid");
    if (classified.kind !== "valid") return;
    expect(classified.stricter).toEqual([
      "empty_reviewed_by",
      "empty_cards",
    ]);
  });

  it("agrees with buildApprovedShareScope output from the production helper", () => {
    const scope = buildApprovedShareScope([cardFields()], {
      athleteId: "athlete-1",
      passportId: "passport-1",
      reviewedBy: "Preview Parent Cole",
      reviewedAt: new Date(NOW),
    });
    const classified = classifyShareScope({ approvedShareScope: scope });
    expect(classified.kind).toBe("valid");
  });
});

describe("production share-scope audit identity", () => {
  it("does not treat a Preview/Synthetic display name as a verified identity", () => {
    expect(
      classifyIdentity(
        {
          athleteId: UNKNOWN_ID,
          metadata: {},
        },
        emptyLists,
      ),
    ).toBe("unknown");
    expect(
      nameHeuristicSyntheticOrPreview(
        "Preview Athlete Reed",
        "Synthetic fixture: quick release",
      ),
    ).toBe(true);
  });

  it("classifies known authorized fixture IDs and trustworthy metadata as synthetic", () => {
    expect(
      classifyIdentity(
        { athleteId: SYNTHETIC_ID, metadata: {} },
        emptyLists,
      ),
    ).toBe("synthetic");
    expect(
      classifyIdentity(
        {
          athleteId: UNKNOWN_ID,
          metadata: { authorizedSyntheticFixture: true },
        },
        emptyLists,
      ),
    ).toBe("synthetic");
  });

  it("classifies real only from an authorized ID list, never from a non-matching name", () => {
    expect(
      classifyIdentity(
        {
          athleteId: UNKNOWN_ID,
          metadata: {},
        },
        { syntheticAthleteIds: [SYNTHETIC_ID], realAthleteIds: [REAL_ID] },
      ),
    ).toBe("unknown");
    expect(
      classifyIdentity(
        { athleteId: REAL_ID, metadata: {} },
        { syntheticAthleteIds: [SYNTHETIC_ID], realAthleteIds: [REAL_ID] },
      ),
    ).toBe("real");
    expect(
      classifyIdentity(
        { athleteId: SYNTHETIC_ID, metadata: {} },
        { syntheticAthleteIds: [SYNTHETIC_ID], realAthleteIds: [SYNTHETIC_ID] },
      ),
    ).toBe("unknown");
  });

  it("parses authorized UUID lists and ignores junk", () => {
    expect(
      parseAuthorizedIdList(` ${SYNTHETIC_ID}, not-an-id, ${SYNTHETIC_ID} `),
    ).toEqual([SYNTHETIC_ID]);
  });
});

describe("production share-scope audit review evidence", () => {
  it("does not treat a published/approved event as content-specific share approval", () => {
    expect(
      classifyReviewEvidence([
        { eventType: "approved", metadata: { action: "published" } },
      ]),
    ).toEqual({
      anyApprovalEvent: true,
      contentSpecificShareScopeApproval: false,
    });
  });

  it("requires approved_share_scope plus card ids for content-specific evidence", () => {
    expect(
      classifyReviewEvidence([
        {
          eventType: "approved",
          metadata: {
            action: "approved_share_scope",
            approvedProofCardIds: [CARD_A],
          },
        },
      ]),
    ).toEqual({
      anyApprovalEvent: true,
      contentSpecificShareScopeApproval: true,
    });
  });
});

describe("production share-scope audit summary", () => {
  it("counts distinct proof-card IDs when duplicate active links would otherwise multiply", () => {
    const invalidMetadata = { approvedShareScope: { version: 1 } };
    const duplicated: AuditPassportRow[] = [
      row({
        passportId: "passport-dup",
        athleteId: UNKNOWN_ID,
        metadata: invalidMetadata,
        activeLinkCount: 2,
        proofCards: [
          {
            id: CARD_A,
            approvalStatus: "approved",
            visibility: "private_share",
          },
          {
            id: CARD_B,
            approvalStatus: "approved",
            visibility: "public_demo",
          },
        ],
      }),
      row({
        passportId: "passport-dup",
        athleteId: UNKNOWN_ID,
        metadata: invalidMetadata,
        activeLinkCount: 2,
        proofCards: [
          {
            id: CARD_A,
            approvalStatus: "approved",
            visibility: "private_share",
          },
          {
            id: CARD_B,
            approvalStatus: "approved",
            visibility: "public_demo",
          },
        ],
      }),
    ];
    const summary = summarizeShareScopeAudit(
      { publishedPassports: 4, activeShareLinks: 5 },
      duplicated,
      emptyLists,
    );
    expect(summary.publishedWithActiveLink).toBe(1);
    expect(summary.missingOrInvalidScope).toBe(1);
    expect(summary.validScope).toBe(0);
    expect(summary.validPlusInvalidEqualsTotal).toBe(true);
    expect(summary.distinctAffectedShareableProofCards).toBe(2);
  });

  it("reconciles valid and invalid categories to the distinct published-with-active-link total", () => {
    const summary = summarizeShareScopeAudit(
      { publishedPassports: 3, activeShareLinks: 4 },
      [
        row({ passportId: "p-valid", metadata: { approvedShareScope: validScope() } }),
        row({
          passportId: "p-missing-cards",
          metadata: {
            approvedShareScope: {
              version: 1,
              reviewedAt: NOW,
              reviewedBy: "x",
            },
          },
          proofCards: [
            {
              id: CARD_A,
              approvalStatus: "approved",
              visibility: "private_share",
            },
          ],
        }),
        row({
          passportId: "p-malformed-card",
          metadata: {
            approvedShareScope: validScope({
              cards: [{ id: CARD_B }],
            }),
          },
          proofCards: [
            {
              id: CARD_B,
              approvalStatus: "approved",
              visibility: "private_share",
            },
          ],
        }),
        row({
          passportId: "p-null-scope",
          metadata: {},
          proofCards: [
            {
              id: "33333333-3333-4333-8333-333333333333",
              approvalStatus: "draft",
              visibility: "internal",
            },
          ],
        }),
      ],
      emptyLists,
    );
    expect(summary.publishedWithActiveLink).toBe(4);
    expect(summary.validScope).toBe(1);
    expect(summary.missingOrInvalidScope).toBe(3);
    expect(summary.validPlusInvalidEqualsTotal).toBe(true);
    expect(summary.distinctAffectedShareableProofCards).toBe(2);
    expect(summary.invalidReasonCounts.cards_missing_or_not_array).toBe(1);
    expect(summary.invalidReasonCounts.malformed_card_entry).toBe(1);
    expect(summary.invalidReasonCounts.missing).toBe(1);
    expect(summary.identityUnknown).toBe(4);
    expect(summary.identitySynthetic).toBe(0);
    expect(summary.identityReal).toBe(0);
  });

  it("keeps name-heuristic matches out of the synthetic identity total", () => {
    const summary = summarizeShareScopeAudit(
      { publishedPassports: 1, activeShareLinks: 1 },
      [
        row({
          athleteId: UNKNOWN_ID,
          displayName: "Preview Athlete Reed",
          headline: "Synthetic fixture — not a live athlete",
        }),
      ],
      emptyLists,
    );
    expect(summary.identityUnknown).toBe(1);
    expect(summary.identitySynthetic).toBe(0);
    expect(summary.nameHeuristicSyntheticOrPreview).toBe(1);
  });

  it("separates any approval event from content-specific review evidence", () => {
    const summary = summarizeShareScopeAudit(
      { publishedPassports: 2, activeShareLinks: 2 },
      [
        row({
          passportId: "p-published-event",
          metadata: {},
          reviewEvents: [{ eventType: "approved", metadata: { action: "published" } }],
        }),
        row({
          passportId: "p-scope-event",
          metadata: {},
          reviewEvents: [
            {
              eventType: "approved",
              metadata: {
                action: "approved_share_scope",
                approvedProofCardIds: [CARD_A],
              },
            },
          ],
        }),
      ],
      emptyLists,
    );
    expect(summary.missingScopeWithAnyApprovalEvent).toBe(2);
    expect(summary.missingScopeWithContentSpecificReviewEvidence).toBe(1);
  });

  it("redacts credentials, hosts, emails, and ids from audit errors", () => {
    const message = redactAuditError(
      new Error(
        "connect failed postgresql://user:secret@ep-rough-shadow-adoal8x9-pooler.c-2.us-east-1.aws.neon.tech/neondb athlete@example.com " +
          SYNTHETIC_ID,
      ),
    );
    expect(message).not.toMatch(/secret/);
    expect(message).not.toMatch(/ep-rough-shadow/);
    expect(message).not.toMatch(/athlete@example.com/);
    expect(message).not.toMatch(SYNTHETIC_ID);
    expect(message).toMatch(/\[redacted_url\]|\[redacted_host\]/);
  });
});
