import { describe, expect, it } from "vitest";
import type { FootballOpportunityPreview } from "@/lib/athlete-houze/football-opportunity-graph";
import {
  PUBLIC_BOARD_COPY,
  PUBLIC_BOARD_DATA_LABEL,
  PUBLIC_BOARD_DEFAULT_FILTERS,
  PUBLIC_BOARD_UNKNOWN_LABEL,
  buildPublicBoardCards,
  filterPublicBoardOpportunities,
  filtersAreDefault,
  getPublicBoardCatalog,
  resetPublicBoardFilters,
  toPublicBoardOpportunityCard,
} from "./public-board-view";

const SAMPLE: FootballOpportunityPreview = {
  id: "fog-test",
  organizationName: "Test State University",
  opportunityLevel: "college",
  footballType: "tackle",
  contactType: "Recruiting page",
  bestContactPathType: "recruiting_questionnaire",
  sourceUrl: "https://example.edu/football/recruits",
  sourceOfficial: true,
  confidence: 80,
  confidenceLabel: "high",
  contactAllowed: true,
  verificationStatus: "verified_recent",
  contactPriority: "primary",
  lastVerifiedAt: "2026-07-07",
  lastVerifiedLabel: "Verified recent",
  recheckNeeded: false,
  notes: "Official public recruiting page",
  warnings: "",
};

describe("public-board-view", () => {
  it("filters change visible results by level and football type", () => {
    const catalog = getPublicBoardCatalog();
    expect(catalog.length).toBeGreaterThan(0);

    const college = filterPublicBoardOpportunities(catalog, {
      ...PUBLIC_BOARD_DEFAULT_FILTERS,
      level: "college",
    });
    expect(college.length).toBeGreaterThan(0);
    expect(college.every((row) => row.opportunityLevel === "college")).toBe(
      true,
    );

    const flag = filterPublicBoardOpportunities(catalog, {
      ...PUBLIC_BOARD_DEFAULT_FILTERS,
      footballType: "flag",
    });
    expect(flag.every((row) => row.footballType === "flag")).toBe(true);

    const none = filterPublicBoardOpportunities(catalog, {
      level: "college",
      footballType: "flag",
      verification: "verified_current",
    });
    // May be empty — that is an honest empty-filter state.
    expect(Array.isArray(none)).toBe(true);
  });

  it("reset restores the initial board filters and full catalog size", () => {
    const dirty = {
      level: "semi_pro" as const,
      footballType: "flag" as const,
      verification: "needs_recheck" as const,
    };
    expect(filtersAreDefault(dirty)).toBe(false);

    const reset = resetPublicBoardFilters();
    expect(reset).toEqual(PUBLIC_BOARD_DEFAULT_FILTERS);
    expect(filtersAreDefault(reset)).toBe(true);

    const defaultCards = buildPublicBoardCards(reset);
    const dirtyCards = buildPublicBoardCards(dirty);
    expect(defaultCards.length).toBe(getPublicBoardCatalog().length);
    expect(dirtyCards.length).toBeLessThanOrEqual(defaultCards.length);
  });

  it("renders unknown fields as reader-facing labels instead of internal field names", () => {
    const card = toPublicBoardOpportunityCard({
      ...SAMPLE,
      notes: "",
      warnings: "",
      sourceUrl: "",
      bestContactPathType: "",
    });

    expect(card.dataLabel).toBe(PUBLIC_BOARD_DATA_LABEL);
    expect(card.notes).toBe(PUBLIC_BOARD_UNKNOWN_LABEL);
    expect(card.contactPathLabel).toBe(PUBLIC_BOARD_UNKNOWN_LABEL);
    expect(card.sourceUrl).toBeNull();
    expect(card.unknownFields).toEqual(
      expect.arrayContaining([
        "Why this program may fit",
        "Cautions to check",
        "Official public source link",
        "Best contact path",
      ]),
    );
    // Internal property names must never reach the UI.
    for (const label of card.unknownFields) {
      expect(label).not.toMatch(/^(notes|warnings|sourceUrl|contactPath|lastVerified)$/);
    }
    expect(card.fitSummary).not.toMatch(/guaranteed|scholarship offer/i);
  });

  it("omits the warnings row entirely when there is no meaningful warning", () => {
    const card = toPublicBoardOpportunityCard({
      ...SAMPLE,
      notes: "Official public recruiting page",
      warnings: "",
    });

    expect(card.warnings).toBeNull();
    expect(card.unknownFields).not.toContain("warnings");
    expect(card.unknownFields).not.toContain("Cautions to check");
  });

  it("surfaces real warning text verbatim when one exists", () => {
    const card = toPublicBoardOpportunityCard({
      ...SAMPLE,
      warnings: "Confirm the recruiting coordinator before outreach",
    });

    expect(card.warnings).toBe("Confirm the recruiting coordinator before outreach");
  });

  it("never renders an internal field name in any catalog card", () => {
    const cards = buildPublicBoardCards(PUBLIC_BOARD_DEFAULT_FILTERS);
    for (const card of cards) {
      for (const label of card.unknownFields) {
        expect(label).not.toMatch(
          /^(notes|warnings|sourceUrl|contactPath|lastVerified|bestContactPathType)$/,
        );
      }
      expect(card.warnings === null || card.warnings.trim().length > 0).toBe(true);
    }
  });

  it("labels every catalog card as public source", () => {
    const cards = buildPublicBoardCards(PUBLIC_BOARD_DEFAULT_FILTERS);
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) {
      expect(card.dataLabel).toBe(PUBLIC_BOARD_DATA_LABEL);
      expect(card.nextAction.length).toBeGreaterThan(0);
    }
  });

  it("copy states no automated outreach", () => {
    expect(PUBLIC_BOARD_COPY.noOutreach).toMatch(/never emails or texts/i);
    expect(PUBLIC_BOARD_COPY.manualBeta).toMatch(/manual/i);
  });
});
