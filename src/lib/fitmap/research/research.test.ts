import { describe, expect, it } from "vitest";
import { createCollegeScorecardProvider } from "./college-scorecard";
import { detectStaffChanges, PROGRAM_INFO_CHANGED_ALERT } from "./coach-tracker";
import { createOfficialUrlProvider } from "./curated-providers";
import { ingestFitMapResearch } from "./ingest";
import { createFixtureProvider } from "./providers";
import {
  reviewFitMapResearchFact,
  reviewFitMapResearchQueue,
} from "./review";
import {
  createMemoryFitMapResearchStore,
  resetMemoryFitMapResearchStoreForTests,
  seedMemoryFitMapKnownStaff,
} from "./store-memory";
import {
  classifyStyleEvidence,
  FOOTBALL_STYLE_TAGS,
  summarizeStyleTags,
} from "./style-taxonomy";
import type {
  FitMapProviderRecord,
  FitMapResearchSourceInput,
} from "./types";

const PROGRAM_ID = "11111111-1111-4111-8111-111111111111";
const NOW = new Date("2026-09-01T12:00:00.000Z");

function source(
  overrides: Partial<FitMapResearchSourceInput> = {},
): FitMapResearchSourceInput {
  return {
    provider: "athlete_houze_review",
    sourceUrl: "https://example.edu/athletics",
    sourceTitle: "Example Athletics",
    retrievedAt: NOW.toISOString(),
    dataYear: "2026",
    evidenceClass: "declared",
    confidence: "medium",
    reviewerLabel: "tester",
    recheckAfter: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function record(
  overrides: Partial<FitMapProviderRecord> = {},
  sourceOverrides: Partial<FitMapResearchSourceInput> = {},
): FitMapProviderRecord {
  return {
    source: source(sourceOverrides),
    facts: [
      {
        factKind: "campus",
        factKey: "school_name",
        factValue: "Example University",
      },
    ],
    ...overrides,
  };
}

describe("FitMap research provenance", () => {
  it("queues missing sources instead of inventing facts", async () => {
    resetMemoryFitMapResearchStoreForTests();
    const store = createMemoryFitMapResearchStore();
    const result = await ingestFitMapResearch({
      store,
      programProfileId: PROGRAM_ID,
      providerId: "ncaa",
      registry: {
        ncaa: createFixtureProvider("ncaa", () => ({
          ok: false,
          code: "not_found",
          message: "ncaa returned no records.",
        })),
      },
      now: NOW,
    });
    expect(result.ingestedFacts).toBe(0);
    expect(result.queueItems.some((item) => item.queueKind === "missing_source")).toBe(
      true,
    );
    expect(await store.listFactsForReview(PROGRAM_ID)).toEqual([]);
  });

  it("keeps conflicting source-backed values and queues a conflict", async () => {
    resetMemoryFitMapResearchStoreForTests();
    const store = createMemoryFitMapResearchStore();
    const result = await ingestFitMapResearch({
      store,
      programProfileId: PROGRAM_ID,
      records: [
        record({
          facts: [{ factKind: "cost", factKey: "avg_net_price", factValue: 18000 }],
        }),
        record(
          {
            facts: [{ factKind: "cost", factKey: "avg_net_price", factValue: 24000 }],
          },
          {
            provider: "college_scorecard",
            sourceUrl: "https://collegescorecard.ed.gov/",
            sourceTitle: "College Scorecard",
          },
        ),
      ],
      now: NOW,
    });
    expect(result.ingestedFacts).toBe(2);
    const facts = await store.listFacts({
      programProfileId: PROGRAM_ID,
      factKind: "cost",
      factKey: "avg_net_price",
    });
    expect(facts).toHaveLength(2);
    expect(result.queueItems.some((item) => item.queueKind === "conflicting_fact")).toBe(
      true,
    );
  });

  it("queues stale facts that pass their recheck date", async () => {
    resetMemoryFitMapResearchStoreForTests();
    const store = createMemoryFitMapResearchStore();
    const result = await ingestFitMapResearch({
      store,
      programProfileId: PROGRAM_ID,
      records: [
        record({}, { staleAt: "2026-01-01T00:00:00.000Z", recheckAfter: null }),
      ],
      now: NOW,
    });
    expect(result.ingestedSources).toBe(1);
    expect(result.queueItems.some((item) => item.queueKind === "source_stale")).toBe(true);
  });

  it("records source-backed coach changes and program-changed alerts", async () => {
    resetMemoryFitMapResearchStoreForTests();
    seedMemoryFitMapKnownStaff([
      {
        programProfileId: PROGRAM_ID,
        personIdentity: "Jordan Lee",
        role: "Head Coach",
        isActive: true,
      },
      {
        programProfileId: PROGRAM_ID,
        personIdentity: "Casey Nguyen",
        role: "WR Coach",
        positionGroup: "WR",
        isActive: true,
      },
      {
        programProfileId: PROGRAM_ID,
        personIdentity: "Riley Brooks",
        role: "Offensive Coordinator",
        isActive: true,
      },
    ]);
    const store = createMemoryFitMapResearchStore();
    const result = await ingestFitMapResearch({
      store,
      programProfileId: PROGRAM_ID,
      records: [
        record({
          facts: [
            {
              factKind: "staff",
              factKey: "current_staff",
              factValue: [
                { personIdentity: "Jordan Lee", role: "Head Coach", isActive: true },
                {
                  personIdentity: "Morgan Patel",
                  role: "Defensive Coordinator",
                  isActive: true,
                },
                {
                  personIdentity: "Riley Brooks",
                  role: "Quarterbacks Coach",
                  isActive: true,
                },
              ],
            },
          ],
        }),
      ],
      now: NOW,
    });
    expect(result.staffEvents.map((event) => event.changeKind).sort()).toEqual([
      "coordinator_changed",
      "departed",
      "hired",
    ]);
    expect(result.staffEvents.every((event) => event.alertMessage === PROGRAM_INFO_CHANGED_ALERT)).toBe(
      true,
    );
    expect(result.queueItems.some((item) => item.queueKind === "staff_change")).toBe(true);
  });

  it("detects position-coach changes without inventing a replacement", () => {
    const changes = detectStaffChanges({
      known: [
        {
          personIdentity: "Alex Rivera",
          role: "Linebackers Coach",
          isActive: true,
        },
      ],
      incoming: [
        {
          personIdentity: "Alex Rivera",
          role: "Safeties Coach",
          isActive: true,
        },
      ],
    });
    expect(changes).toEqual([
      expect.objectContaining({
        changeKind: "position_coach_changed",
        personIdentity: "Alex Rivera",
      }),
    ]);
  });

  it("skips unknown values instead of fabricating them", async () => {
    resetMemoryFitMapResearchStoreForTests();
    const store = createMemoryFitMapResearchStore();
    const result = await ingestFitMapResearch({
      store,
      programProfileId: PROGRAM_ID,
      records: [
        record({
          facts: [
            { factKind: "safety", factKey: "clery_count", factValue: null },
            { factKind: "cost", factKey: "avg_net_price", factValue: "unknown" },
            { factKind: "climate", factKey: "normals", factValue: { unknown: true } },
          ],
        }),
      ],
      now: NOW,
    });
    expect(result.ingestedFacts).toBe(0);
    expect(result.skippedUnknown).toBe(3);
    expect(result.queueItems.some((item) => item.queueKind === "missing_source")).toBe(
      true,
    );
  });

  it("queues provider failures from fixture adapters", async () => {
    resetMemoryFitMapResearchStoreForTests();
    const store = createMemoryFitMapResearchStore();
    const result = await ingestFitMapResearch({
      store,
      programProfileId: PROGRAM_ID,
      providerId: "ipeds",
      registry: {
        ipeds: createFixtureProvider("ipeds", () => ({
          ok: false,
          code: "provider_failure",
          message: "ipeds: timeout",
        })),
      },
      now: NOW,
    });
    expect(result.errors[0]?.code).toBe("provider_failure");
    expect(result.queueItems[0]?.queueKind).toBe("provider_failure");
    expect(result.ingestedFacts).toBe(0);
  });

  it("does not call College Scorecard when the API key is absent", async () => {
    const fetchImpl = async () => {
      throw new Error("live Scorecard must not be called");
    };
    const provider = createCollegeScorecardProvider({
      apiKey: null,
      fetchImpl,
    });
    const fetched = await provider.fetchRecords({ schoolName: "Example" });
    expect(fetched).toEqual({
      ok: false,
      code: "missing_api_key",
      message: "college_scorecard requires a server-side API key.",
    });

    resetMemoryFitMapResearchStoreForTests();
    const store = createMemoryFitMapResearchStore();
    const result = await ingestFitMapResearch({
      store,
      programProfileId: PROGRAM_ID,
      providerId: "college_scorecard",
      lookup: { schoolName: "Example" },
      registry: { college_scorecard: provider },
      now: NOW,
    });
    expect(result.queueItems[0]?.title).toMatch(/API key is missing/i);
  });

  it("rejects unsafe URLs and records official URLs without fetching HTML", async () => {
    resetMemoryFitMapResearchStoreForTests();
    const store = createMemoryFitMapResearchStore();
    const unsafe = await ingestFitMapResearch({
      store,
      programProfileId: PROGRAM_ID,
      records: [
        record({}, { sourceUrl: "javascript:alert(1)", sourceTitle: "Unsafe" }),
      ],
      now: NOW,
    });
    expect(unsafe.ingestedFacts).toBe(0);
    expect(unsafe.queueItems.some((item) => item.queueKind === "unsafe_url")).toBe(true);

    const official = createOfficialUrlProvider();
    const fetched = await official.fetchRecords(
      { officialUrl: "https://example.edu/athletics" },
      { now: NOW },
    );
    expect(fetched.ok).toBe(true);
    if (fetched.ok) {
      expect(fetched.records[0]?.facts[0]?.factValue).toBe(
        "https://example.edu/athletics",
      );
    }
  });

  it("deduplicates the same provider URL and data year", async () => {
    resetMemoryFitMapResearchStoreForTests();
    const store = createMemoryFitMapResearchStore();
    const first = await ingestFitMapResearch({
      store,
      programProfileId: PROGRAM_ID,
      records: [record()],
      now: NOW,
    });
    const second = await ingestFitMapResearch({
      store,
      programProfileId: PROGRAM_ID,
      records: [record()],
      now: NOW,
    });
    expect(first.ingestedSources).toBe(1);
    expect(second.ingestedSources).toBe(0);
    expect(second.duplicates).toBe(1);
    expect((await store.listSources(PROGRAM_ID)).length).toBe(1);
  });

  it("stores Scorecard facts from a fixture fetch without exposing the API key", async () => {
    const provider = createCollegeScorecardProvider({
      apiKey: "test-scorecard-key",
      fetchImpl: async (input) => {
        const url = String(input);
        expect(url).toContain("api_key=test-scorecard-key");
        return new Response(
          JSON.stringify({
            results: [
              {
                "school.name": "Example University",
                "latest.cost.avg_net_price.overall": 17250,
                "school.school_url": "https://example.edu",
              },
            ],
          }),
          { status: 200 },
        );
      },
    });
    const fetched = await provider.fetchRecords({ schoolName: "Example" }, { now: NOW });
    expect(fetched.ok).toBe(true);
    if (fetched.ok) {
      expect(fetched.records[0]?.source.sourceUrl).toBe("https://example.edu");
      expect(fetched.records[0]?.source.sourceUrl).not.toContain("api_key");
    }
  });

  it("lets an operator approve, correct, mark stale, and reject facts", async () => {
    resetMemoryFitMapResearchStoreForTests();
    const store = createMemoryFitMapResearchStore();
    await ingestFitMapResearch({
      store,
      programProfileId: PROGRAM_ID,
      records: [record()],
      now: NOW,
    });
    const [fact] = await store.listFactsForReview(PROGRAM_ID);
    const approved = await reviewFitMapResearchFact(store, {
      factId: fact.id,
      action: "approve",
      reviewerLabel: "founder",
    });
    expect(approved.reviewStatus).toBe("approved");

    const corrected = await reviewFitMapResearchFact(store, {
      factId: fact.id,
      action: "correct",
      factValue: "Example College",
      reviewerLabel: "founder",
    });
    expect(corrected.reviewStatus).toBe("corrected");
    expect(corrected.factValue).toBe("Example College");

    const stale = await reviewFitMapResearchFact(store, {
      factId: fact.id,
      action: "stale",
      reviewerLabel: "founder",
    });
    expect(stale.reviewStatus).toBe("stale");

    const rejected = await reviewFitMapResearchFact(store, {
      factId: fact.id,
      action: "reject",
      reviewerLabel: "founder",
    });
    expect(rejected.reviewStatus).toBe("rejected");

    const [queueItem] = await store.listQueue("open");
    if (queueItem) {
      const resolved = await reviewFitMapResearchQueue(store, {
        queueId: queueItem.id,
        status: "resolved",
      });
      expect(resolved.status).toBe("resolved");
    }
  });

  it("distinguishes declared, observed, and inferred football style tags", () => {
    expect(FOOTBALL_STYLE_TAGS.offense).toContain("air_raid");
    expect(FOOTBALL_STYLE_TAGS.defense).toContain("4-2-5");
    expect(classifyStyleEvidence("declared")).toBe("declared");
    expect(classifyStyleEvidence("observed")).toBe("observed");
    expect(classifyStyleEvidence("inferred")).toBe("inferred");
    const inferred = summarizeStyleTags({
      tags: ["Air Raid", "tempo/no-huddle", "mystery"],
      evidenceClass: "inferred",
    });
    expect(inferred.knownTags).toEqual(["air_raid", "tempo_no_huddle"]);
    expect(inferred.unknownTags).toEqual(["mystery"]);
    expect(inferred.evidenceKind).toBe("inferred");
    expect(inferred.usableForAlignment).toBe(false);
    expect(
      summarizeStyleTags({ tags: ["spread"], evidenceClass: "declared" }).usableForAlignment,
    ).toBe(true);
  });
});
