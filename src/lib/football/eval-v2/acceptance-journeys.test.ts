import { describe, expect, it } from "vitest";
import { applyFootballIdentitySave } from "../identity/service";
import type { FootballIdentityProfile } from "../identity/types";
import type { ProgramFootballObservation } from "../observations/types";
import { evaluateFootballFitV2 } from "./evaluate";

const NOW = new Date("2026-09-01T12:00:00.000Z");
const VERIFIED = "2026-08-20T00:00:00.000Z";

function athlete(
  position: "wr" | "ol" | "qb",
  ratings: Array<{ key: string; rating: 0 | 1 | 2 | 3 | 4 | 5 }>,
): FootballIdentityProfile {
  return applyFootballIdentitySave(null, {
    athleteId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    sessionId: "11111111-1111-4111-8111-111111111111",
    primaryPosition: position,
    ratings: ratings.map((row) => ({ taxonomyKey: row.key, rating: row.rating })),
  });
}

function obs(
  taxonomyKey: string,
  usageRating: number | null,
  evidenceClass: ProgramFootballObservation["evidenceClass"] = "observed",
): ProgramFootballObservation {
  return {
    programKey: "org-a",
    organizationId: "org-a",
    programProfileId: null,
    season: "2025",
    phaseCategory: taxonomyKey.split(".")[0] ?? "run",
    taxonomyKey,
    usageRating,
    evidenceClass,
    confidence: "medium",
    sourceIds: ["src-1"],
    sourceTitle: "Official scheme page",
    sourceUrl: "https://example.edu/football",
    lastVerifiedAt: VERIFIED,
    updatedAt: VERIFIED,
  };
}

describe("FitMap v2 acceptance journeys", () => {
  it("grades a slot/motion/mesh-heavy WR program above a vertical-only comparison", () => {
    const wr = athlete("wr", [
      { key: "wr.slot", rating: 5 },
      { key: "wr.motion_receiver", rating: 5 },
      { key: "wr.mesh_crossers", rating: 4 },
      { key: "wr.screen_yac", rating: 4 },
      { key: "wr.vertical_routes", rating: 2 },
      { key: "wr.run_blocking", rating: 3 },
    ]);
    const slotHeavy = evaluateFootballFitV2({
      athlete: wr,
      observations: [
        obs("wr.slot", 5),
        obs("wr.motion_receiver", 5),
        obs("wr.mesh_crossers", 4),
        obs("wr.screen_yac", 4),
        obs("wr.vertical_routes", 2),
        obs("wr.run_blocking", 3),
      ],
      now: NOW,
    });
    const verticalOnly = evaluateFootballFitV2({
      athlete: wr,
      observations: [
        obs("wr.slot", 1),
        obs("wr.motion_receiver", 1),
        obs("wr.mesh_crossers", 1),
        obs("wr.screen_yac", 1),
        obs("wr.vertical_routes", 5),
        obs("wr.run_blocking", 2),
      ],
      now: NOW,
    });
    expect(slotHeavy.footballFit).toBe("scored");
    expect(verticalOnly.footballFit).toBe("scored");
    expect(slotHeavy.fitScore ?? 0).toBeGreaterThan(verticalOnly.fitScore ?? 0);
    expect(slotHeavy.explanations.join(" ")).toMatch(/slot/i);
    expect(slotHeavy.explanations.join(" ")).toContain("5/5");
  });

  it("grades a zone-heavy OL program above a gap-heavy comparison", () => {
    const ol = athlete("ol", [
      { key: "run.inside_zone", rating: 5 },
      { key: "run.wide_zone", rating: 5 },
      { key: "ol.wide_zone_reach", rating: 5 },
      { key: "ol.inside_zone_combos", rating: 4 },
      { key: "run.power", rating: 2 },
      { key: "run.counter", rating: 1 },
    ]);
    const zone = evaluateFootballFitV2({
      athlete: ol,
      observations: [
        obs("run.inside_zone", 5),
        obs("run.wide_zone", 5),
        obs("ol.wide_zone_reach", 5),
        obs("ol.inside_zone_combos", 4),
        obs("run.power", 2),
      ],
      now: NOW,
    });
    const gap = evaluateFootballFitV2({
      athlete: ol,
      observations: [
        obs("run.inside_zone", 1),
        obs("run.wide_zone", 1),
        obs("ol.wide_zone_reach", 1),
        obs("ol.inside_zone_combos", 1),
        obs("run.power", 5),
        obs("run.counter", 5),
      ],
      now: NOW,
    });
    expect(zone.evidenceCoverage).toBeGreaterThanOrEqual(0.6);
    expect(zone.fitScore ?? 0).toBeGreaterThan(gap.fitScore ?? 0);
  });

  it("grades a shotgun/RPO QB system above under-center/play-action", () => {
    const qb = athlete("qb", [
      { key: "qb.shotgun_operation", rating: 5 },
      { key: "qb.rpo_decision", rating: 5 },
      { key: "qb.zone_read_decision", rating: 4 },
      { key: "qb.under_center_operation", rating: 1 },
      { key: "qb.play_action_boot", rating: 2 },
    ]);
    const shotgun = evaluateFootballFitV2({
      athlete: qb,
      observations: [
        obs("qb.shotgun_operation", 5),
        obs("formation.shotgun", 5),
        obs("pass.rpo", 5),
        obs("run.zone_read", 4),
        obs("qb.under_center_operation", 1),
        obs("pass.play_action", 2),
      ],
      now: NOW,
    });
    const underCenter = evaluateFootballFitV2({
      athlete: qb,
      observations: [
        obs("qb.shotgun_operation", 1),
        obs("formation.shotgun", 1),
        obs("pass.rpo", 1),
        obs("run.zone_read", 1),
        obs("qb.under_center_operation", 5),
        obs("formation.under_center", 5),
        obs("pass.play_action", 5),
      ],
      now: NOW,
    });
    expect(shotgun.footballFit).toBe("scored");
    expect(shotgun.fitScore ?? 0).toBeGreaterThan(underCenter.fitScore ?? 0);
  });

  it("returns insufficient evidence when there is no scheme evidence", () => {
    const result = evaluateFootballFitV2({
      athlete: athlete("wr", [{ key: "wr.slot", rating: 5 }]),
      observations: [],
      now: NOW,
    });
    expect(result.footballFit).toBe("insufficient_evidence");
    expect(result.fitScore).toBeNull();
  });
});
