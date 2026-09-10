import { describe, expect, it } from "vitest";
import {
  boardFitScoreFromRaw,
  boardTargetsToRecruitingRows,
  canonicalArchetype,
  filmObservationsToContentAssets,
  mergeNewestFirst,
  scoringIdForBoardTarget,
  testingObservationsToAssessments,
  voiceValuesFromObservations,
} from "./supported-passport-inputs";

describe("supported passport scoring inputs", () => {
  it("does not invent a high fit score when the board row has none", () => {
    expect(boardFitScoreFromRaw({})).toBe(0);
    expect(boardFitScoreFromRaw({ whyThisTarget: "spread offense" })).toBe(0);
    expect(boardFitScoreFromRaw({ fitScore: 41.2 })).toBe(41);
  });

  it("unions board targets without duplicating named schools", () => {
    const rows = boardTargetsToRecruitingRows(
      "athlete-1",
      [
        {
          id: "oregon-1",
          organizationName: "Oregon",
          rank: 1,
          rawSafeJson: {},
        },
        {
          id: "oregon-2",
          organizationName: "Oregon",
          rank: 2,
          rawSafeJson: {},
        },
        {
          id: "stanford-3",
          organizationName: "Stanford",
          rank: 3,
          rawSafeJson: { fitScore: 12 },
        },
      ],
      ["Oregon"],
    );
    expect(rows.map((row) => row.schoolName)).toEqual(["Stanford"]);
    expect(rows[0]?.fitScore).toBe(12);
    expect(rows[0]?.id).toBe(scoringIdForBoardTarget("stanford-3"));
  });

  it("maps graph voice fields and position into profile completeness inputs", () => {
    expect(canonicalArchetype("unspecified", "QB")).toBe("QB");
    expect(canonicalArchetype("Explosive Slot", "QB")).toBe("Explosive Slot");
    const voice = voiceValuesFromObservations([
      {
        id: "1",
        attributeKey: "athlete_strength",
        valueText: "Quick release",
        observedAt: new Date(),
      },
      {
        id: "2",
        attributeKey: "development_goal",
        valueText: "Footwork under pressure",
        observedAt: new Date(),
      },
    ]);
    expect(voice.strengths).toEqual(["Quick release"]);
    expect(voice.goals).toEqual(["Footwork under pressure"]);
    expect(voice.weaknesses).toEqual(["Footwork under pressure"]);
  });

  it("counts https film observations as ready content assets", () => {
    const assets = filmObservationsToContentAssets("athlete-1", [
      {
        id: "11111111-1111-4111-8111-111111111111",
        attributeKey: "film_url",
        valueText: "https://example.com/hudl/reed",
        observedAt: new Date("2026-09-01T00:00:00.000Z"),
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        attributeKey: "film_url",
        valueText: "javascript:alert(1)",
        observedAt: new Date(),
      },
    ]);
    expect(assets).toHaveLength(1);
    expect(assets[0]?.status).toBe("ready");
    expect(assets[0]?.url).toBe("https://example.com/hudl/reed");
  });

  it("counts self-reported testing as assessments without inventing a GameSpeed score", () => {
    const newer = new Date("2026-09-10T00:00:00.000Z");
    const older = new Date("2026-08-01T00:00:00.000Z");
    const assessments = testingObservationsToAssessments("athlete-1", [
      {
        id: "33333333-3333-4333-8333-333333333333",
        attributeKey: "forty_yard_s",
        valueText: "4.72",
        observedAt: newer,
      },
      {
        id: "44444444-4444-4444-8444-444444444444",
        attributeKey: "vertical_jump_in",
        valueText: "28",
        observedAt: older,
      },
    ]);
    expect(assessments).toHaveLength(2);
    expect(assessments[0]?.score).toBeNull();
    expect(assessments[0]?.assessmentType).toBe("self_reported_testing");
    expect(assessments[0]?.summary).toMatch(/not a GameSpeed/i);
    const merged = mergeNewestFirst(
      [{ id: "old-asset", createdAt: older }],
      [{ id: "film-asset", createdAt: newer }],
      (row) => row.createdAt,
    );
    expect(merged.map((row) => row.id)).toEqual(["film-asset", "old-asset"]);
  });
});
