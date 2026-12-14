import { describe, expect, it } from "vitest";
import { PUBLIC_COLLEGE_CATALOG } from "@/lib/athlete-houze/public-college-catalog.generated";
import { PUBLIC_COLLEGE_OPPORTUNITIES } from "@/lib/athlete-houze/public-college-opportunities";
import { FOOTBALL_OPPORTUNITY_PREVIEW } from "@/lib/athlete-houze/football-opportunity-graph";
import {
  PUBLIC_BOARD_DEFAULT_FILTERS,
  buildPublicBoardCards,
  filterPublicBoardOpportunities,
  getPublicBoardCatalog,
  toPublicBoardOpportunityCard,
} from "./public-board-view";
import { buildPublicPreview } from "./public-preview-match";
import {
  agePublicVerificationStatus,
  publicVerificationAgeDays,
  publicVerificationClaim,
} from "./public-verification-age";

const AS_OF = new Date("2026-11-21T20:00:00.000Z");

describe("public verification age", () => {
  it("keeps a 30-day-old official check as verified current", () => {
    expect(publicVerificationAgeDays("2026-10-22", AS_OF)).toBe(30);
    expect(agePublicVerificationStatus("verified_current", "2026-10-22", AS_OF)).toBe(
      "verified_current",
    );
  });

  it("moves a 31-day-old current check to verified recent and a 91-day-old check to recheck", () => {
    expect(agePublicVerificationStatus("verified_current", "2026-10-21", AS_OF)).toBe(
      "verified_recent",
    );
    expect(publicVerificationAgeDays("2026-08-22", AS_OF)).toBe(91);
    expect(agePublicVerificationStatus("verified_current", "2026-08-22", AS_OF)).toBe(
      "needs_recheck",
    );
    expect(agePublicVerificationStatus("verified_recent", "2026-08-22", AS_OF)).toBe(
      "needs_recheck",
    );
    expect(agePublicVerificationStatus("verified_recent", "2026-08-23", AS_OF)).toBe(
      "verified_recent",
    );
  });

  it("does not upgrade a fallback path and does not treat a missing or future date as current", () => {
    expect(agePublicVerificationStatus("fallback_only", "2026-01-01", AS_OF)).toBe(
      "fallback_only",
    );
    expect(agePublicVerificationStatus("needs_recheck", "2026-11-20", AS_OF)).toBe(
      "needs_recheck",
    );
    expect(agePublicVerificationStatus("verified_current", "", AS_OF)).toBe("needs_recheck");
    expect(agePublicVerificationStatus("verified_current", "2026-12-01", AS_OF)).toBe(
      "needs_recheck",
    );
  });

  it("rewrites the currentness phrase and keeps the original source date", () => {
    const claim = publicVerificationClaim(
      "Verified current — official football staff directory (source re-checked 2026-08-09)",
      "verified_current",
      "needs_recheck",
      "2026-08-09",
    );
    expect(claim).not.toMatch(/verified current/i);
    expect(claim).toMatch(/Recheck needed/);
    expect(claim).toContain("2026-08-09");
    expect(claim).toContain("official football staff directory");
  });

  it("does not show Verified current for the shipped board on 2026-11-21", () => {
    const before = PUBLIC_COLLEGE_OPPORTUNITIES.map((row) => ({
      id: row.id,
      status: row.verificationStatus,
      checked: row.lastVerifiedAt,
      label: row.lastVerifiedLabel,
    }));
    const cards = buildPublicBoardCards(
      PUBLIC_BOARD_DEFAULT_FILTERS,
      getPublicBoardCatalog(),
      AS_OF,
    );
    expect(cards.length).toBeGreaterThan(50);
    expect(cards.filter((card) => card.verificationLabel === "Verified current")).toHaveLength(0);
    for (const card of cards) {
      expect(card.fitSummary).not.toMatch(/verified current/i);
      expect(card.lastVerifiedLabel ?? "").not.toMatch(/verified current/i);
    }
    const currentFilter = filterPublicBoardOpportunities(
      getPublicBoardCatalog(),
      { ...PUBLIC_BOARD_DEFAULT_FILTERS, verification: "verified_current" },
      AS_OF,
    );
    expect(currentFilter).toHaveLength(0);
    expect(before).toEqual(
      PUBLIC_COLLEGE_OPPORTUNITIES.map((row) => ({
        id: row.id,
        status: row.verificationStatus,
        checked: row.lastVerifiedAt,
        label: row.lastVerifiedLabel,
      })),
    );
    expect(PUBLIC_COLLEGE_CATALOG.every((row) => row.sourceCheckedAt === "2026-08-09")).toBe(true);
    const ohio = FOOTBALL_OPPORTUNITY_PREVIEW.find((row) => row.id === "fog-osu");
    expect(ohio?.lastVerifiedAt).toBe("2026-08-09");
    expect(ohio?.verificationStatus).toBe("verified_current");
  });

  it("filters and badges an aged row without changing the stored status", () => {
    const row = {
      ...FOOTBALL_OPPORTUNITY_PREVIEW[0]!,
      id: "age-fixture",
      verificationStatus: "verified_current" as const,
      lastVerifiedAt: "2026-08-09",
      lastVerifiedLabel: "Verified current",
      recheckNeeded: false,
    };
    const matched = filterPublicBoardOpportunities(
      [row],
      { ...PUBLIC_BOARD_DEFAULT_FILTERS, verification: "needs_recheck" },
      AS_OF,
    );
    expect(matched).toHaveLength(1);
    expect(matched[0]?.verificationStatus).toBe("verified_current");
    expect(row.lastVerifiedAt).toBe("2026-08-09");
    const card = toPublicBoardOpportunityCard(row, AS_OF);
    expect(card.verificationLabel).toBe("Recheck needed");
    expect(card.lastVerifiedLabel).toContain("2026-08-09");
    expect(card.nextAction).toMatch(/recheck/i);
  });

  it("keeps the preview source date and drops the current claim", () => {
    const result = buildPublicPreview(
      {
        position: "WR",
        gradYear: "2027",
        desiredLevels: ["college_d2", "college_fcs"],
        statesRegions: ["TX"],
        footballType: "tackle",
      },
      PUBLIC_COLLEGE_OPPORTUNITIES,
      AS_OF,
    );
    expect(result.targets.length).toBeGreaterThan(0);
    for (const target of result.targets) {
      expect(target.verificationLabel).not.toMatch(/verified current/i);
      expect(target.sourceCheckedAt).toBe("2026-08-09");
      expect(target.verificationLabel).toContain("2026-08-09");
    }
  });
});
