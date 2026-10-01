import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { applyFootballIdentitySave } from "../identity/service";
import type { FootballIdentityProfile } from "../identity/types";
import type { ProgramFootballObservation } from "../observations/types";
import { FITMAP_EVAL_V2_CONTRACT_VERSION } from "./config";
import { evaluateFootballFitV2 } from "./evaluate";

const NOW = new Date("2026-09-01T12:00:00.000Z");
const VERIFIED = "2026-08-20T00:00:00.000Z";

function athlete(input: {
  position: "wr" | "ol" | "qb" | "c";
  secondary?: "cb";
  ratings: Array<{ key: string; rating: 0 | 1 | 2 | 3 | 4 | 5 }>;
}): FootballIdentityProfile {
  return applyFootballIdentitySave(null, {
    athleteId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    sessionId: "11111111-1111-4111-8111-111111111111",
    primaryPosition: input.position,
    secondaryPositions: input.secondary ? [input.secondary] : [],
    ratings: input.ratings.map((row) => ({ taxonomyKey: row.key, rating: row.rating })),
  });
}

function obs(
  taxonomyKey: string,
  usageRating: number | null,
  evidenceClass: ProgramFootballObservation["evidenceClass"] = "observed",
  extra: Partial<ProgramFootballObservation> = {},
): ProgramFootballObservation {
  return {
    programKey: extra.organizationId ?? "org-a",
    organizationId: extra.organizationId ?? "org-a",
    programProfileId: extra.programProfileId ?? null,
    season: extra.season ?? "2025",
    phaseCategory: taxonomyKey.split(".")[0] ?? "run",
    taxonomyKey,
    usageRating,
    evidenceClass,
    confidence: extra.confidence ?? "medium",
    sourceIds: extra.sourceIds ?? ["src-1"],
    sourceTitle: extra.sourceTitle ?? "Official scheme page",
    sourceUrl: extra.sourceUrl ?? "https://example.edu/football",
    lastVerifiedAt: extra.lastVerifiedAt === undefined ? VERIFIED : extra.lastVerifiedAt,
    updatedAt: VERIFIED,
  };
}

describe("evaluateFootballFitV2", () => {
  it("keeps the v2 contract and uses actual ratings in explanations", () => {
    const result = evaluateFootballFitV2({
      athlete: athlete({
        position: "wr",
        ratings: [
          { key: "wr.slot", rating: 5 },
          { key: "wr.motion_receiver", rating: 5 },
        ],
      }),
      observations: [obs("wr.slot", 5), obs("wr.motion_receiver", 5)],
      now: NOW,
    });
    expect(result.contractVersion).toBe(FITMAP_EVAL_V2_CONTRACT_VERSION);
    expect(result.explanations.join(" ")).toContain("5/5");
    expect(result.explanations.join(" ")).not.toContain("Both are 3/3");
    expect(result.explanations.join(" ").toLowerCase()).not.toContain("you cannot play here");
  });

  it("treats all-unknown athlete data as coverage loss, not a zero skill score", () => {
    const result = evaluateFootballFitV2({
      athlete: athlete({
        position: "wr",
        ratings: [
          { key: "wr.slot", rating: 0 },
          { key: "wr.motion_receiver", rating: 0 },
        ],
      }),
      observations: [obs("wr.slot", 5), obs("wr.motion_receiver", 5)],
      now: NOW,
    });
    expect(result.footballFit).toBe("insufficient_evidence");
    expect(result.fitScore).toBeNull();
    expect(result.evidenceCoverage).toBeLessThan(0.6);
  });

  it("does not treat inferred-only or stale evidence as verified coverage", () => {
    const inferred = evaluateFootballFitV2({
      athlete: athlete({
        position: "wr",
        ratings: [{ key: "wr.slot", rating: 5 }],
      }),
      observations: [obs("wr.slot", 5, "inferred")],
      now: NOW,
    });
    expect(inferred.footballFit).toBe("insufficient_evidence");
    expect(inferred.fitScore).toBeNull();

    const stale = evaluateFootballFitV2({
      athlete: athlete({
        position: "wr",
        ratings: [{ key: "wr.slot", rating: 5 }],
      }),
      observations: [obs("wr.slot", 5, "observed", { lastVerifiedAt: "2025-01-01T00:00:00.000Z" })],
      now: NOW,
    });
    expect(stale.footballFit).toBe("insufficient_evidence");
  });

  it("blocks football fit on a hard constraint without saying the athlete cannot play", () => {
    const result = evaluateFootballFitV2({
      athlete: athlete({
        position: "wr",
        ratings: [{ key: "wr.slot", rating: 5 }],
      }),
      observations: [obs("wr.slot", 5)],
      hardConstraints: [{ field: "division", op: "in", values: ["college_fcs"] }],
      programDivision: "college_fbs",
      now: NOW,
    });
    expect(result.footballFit).toBe("blocked_by_constraint");
    expect(result.fitScore).toBeNull();
    expect(result.constraintMessage).toBe("Current evidence shows less direct transfer.");
  });

  it("marks unused factors N/A so OL coverage is not dragged below 60%", () => {
    const result = evaluateFootballFitV2({
      athlete: athlete({
        position: "ol",
        ratings: [
          { key: "run.inside_zone", rating: 5 },
          { key: "run.wide_zone", rating: 5 },
          { key: "ol.wide_zone_reach", rating: 5 },
          { key: "ol.inside_zone_combos", rating: 5 },
        ],
      }),
      observations: [
        obs("run.inside_zone", 5),
        obs("run.wide_zone", 5),
        obs("ol.wide_zone_reach", 5),
        obs("ol.inside_zone_combos", 5),
      ],
      now: NOW,
    });
    const role = result.factors.find((factor) => factor.id === "role_transferability");
    const opportunity = result.factors.find((factor) => factor.id === "position_opportunity");
    const staff = result.factors.find((factor) => factor.id === "staff_system_continuity");
    expect(opportunity?.status).toBe("na");
    expect(staff?.status).toBe("na");
    expect(role?.status).not.toBe("na");
    expect(result.evidenceCoverage).toBeGreaterThanOrEqual(0.6);
    expect(result.footballFit).toBe("scored");
    expect(result.fitScore).not.toBeNull();
  });

  it("includes secondary-position concepts when present", () => {
    const result = evaluateFootballFitV2({
      athlete: athlete({
        position: "wr",
        secondary: "cb",
        ratings: [
          { key: "wr.slot", rating: 5 },
          { key: "cb.press_man", rating: 4 },
        ],
      }),
      observations: [obs("wr.slot", 5), obs("cb.press_man", 4)],
      now: NOW,
    });
    expect(result.factors.some((factor) => factor.pairs.some((pair) => pair.taxonomyKey === "cb.press_man"))).toBe(
      true,
    );
  });

  it("does not export evaluateFitMapForBoardV2 through client barrels", () => {
    const fitmap = readFileSync(path.join(process.cwd(), "src/lib/fitmap/index.ts"), "utf8");
    const engine = readFileSync(path.join(process.cwd(), "src/lib/fitmap/engine/index.ts"), "utf8");
    const football = readFileSync(path.join(process.cwd(), "src/lib/football/index.ts"), "utf8");
    const board = readFileSync(
      path.join(process.cwd(), "src/lib/football/eval-v2/evaluate-for-board.ts"),
      "utf8",
    );
    const evalIndex = readFileSync(path.join(process.cwd(), "src/lib/football/eval-v2/index.ts"), "utf8");
    expect(fitmap).not.toContain("evaluateFitMapForBoardV2");
    expect(engine).not.toContain("evaluateFitMapForBoardV2");
    expect(football).not.toContain("evaluateFitMapForBoardV2");
    expect(evalIndex).not.toContain("evaluateFitMapForBoardV2");
    expect(board).toContain("server-only");
    expect(board).toContain("evaluateFitMapForBoardV2");
  });
});
