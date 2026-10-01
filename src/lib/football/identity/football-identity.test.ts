import { beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { FOOTBALL_TAXONOMY_CONCEPTS, FOOTBALL_TAXONOMY_VERSION } from "../taxonomy-v1";
import {
  FootballIdentityOwnershipError,
  applyFootballIdentitySave,
  createMemoryFootballIdentityStore,
  isUnknownAthleteRating,
  resetMemoryFootballIdentityStoreForTests,
  resolveFootballIdentityQuestions,
} from "./index";

const ATHLETE_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ATHLETE_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const SESSION_A = "11111111-1111-4111-8111-111111111111";
const SESSION_B = "22222222-2222-4222-8222-222222222222";

describe("football identity", () => {
  beforeEach(() => {
    resetMemoryFootballIdentityStoreForTests();
  });

  it("uses football-taxonomy-v1 with unique canonical keys", () => {
    expect(FOOTBALL_TAXONOMY_VERSION).toBe("football-taxonomy-v1");
    const keys = FOOTBALL_TAXONOMY_CONCEPTS.map((concept) => concept.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain("run.inside_zone");
    expect(keys).toContain("wr.slot");
    expect(keys).toContain("ol.wide_zone_reach");
    expect(keys).toContain("qb.shotgun_operation");
  });

  it("treats 0 as unknown rather than verified absence or poor skill", () => {
    expect(isUnknownAthleteRating(0)).toBe(true);
    expect(isUnknownAthleteRating(null)).toBe(true);
    expect(isUnknownAthleteRating(1)).toBe(false);
    expect(isUnknownAthleteRating(5)).toBe(false);
    const profile = applyFootballIdentitySave(null, {
      athleteId: ATHLETE_A,
      sessionId: SESSION_A,
      primaryPosition: "wr",
      ratings: [{ taxonomyKey: "wr.slot", rating: 0 }],
    });
    expect(profile.ratings[0]?.rating).toBe(0);
    expect(isUnknownAthleteRating(profile.ratings[0]?.rating)).toBe(true);
  });

  it("saves incrementally, survives refresh, and resumes later", async () => {
    const store = createMemoryFootballIdentityStore();
    const first = await store.save({
      athleteId: ATHLETE_A,
      sessionId: SESSION_A,
      primaryPosition: "wr",
      ratings: [{ taxonomyKey: "wr.slot", rating: 5, evidenceState: "self_declared" }],
    });
    expect(first.primaryPosition).toBe("wr");
    expect(first.ratings).toHaveLength(1);

    const incremental = await store.save({
      athleteId: ATHLETE_A,
      sessionId: SESSION_A,
      ratings: [{ taxonomyKey: "wr.motion_receiver", rating: 4 }],
    });
    expect(incremental.id).toBe(first.id);
    expect(incremental.ratings).toHaveLength(2);
    expect(incremental.ratings.find((row) => row.taxonomyKey === "wr.slot")?.rating).toBe(5);

    const refreshed = await store.getByOwner({ athleteId: ATHLETE_A, sessionId: SESSION_A });
    expect(refreshed?.updatedAt).toBe(incremental.updatedAt);
    expect(refreshed?.ratings.map((row) => row.taxonomyKey).sort()).toEqual([
      "wr.motion_receiver",
      "wr.slot",
    ]);
  });

  it("resolves primary and secondary position-specific concepts", () => {
    const wr = resolveFootballIdentityQuestions({ primaryPosition: "wr" });
    expect(wr.concepts.some((concept) => concept.key === "wr.slot")).toBe(true);
    expect(wr.concepts.some((concept) => concept.key === "personnel.11")).toBe(true);
    expect(wr.concepts.some((concept) => concept.key === "cb.press_man")).toBe(false);

    const wrAndCb = resolveFootballIdentityQuestions({
      primaryPosition: "wr",
      secondaryPositions: ["cb"],
    });
    expect(wrAndCb.concepts.some((concept) => concept.key === "wr.slot")).toBe(true);
    expect(wrAndCb.concepts.some((concept) => concept.key === "cb.press_man")).toBe(true);
    expect(wrAndCb.concepts.some((concept) => concept.key === "fronts.nickel")).toBe(true);

    const ol = resolveFootballIdentityQuestions({ primaryPosition: "ol" });
    expect(ol.concepts.some((concept) => concept.key === "ol.inside_zone_combos")).toBe(true);
    expect(ol.concepts.some((concept) => concept.key === "center.snap_responsibility")).toBe(false);

    const center = resolveFootballIdentityQuestions({ primaryPosition: "c" });
    expect(center.concepts.some((concept) => concept.key === "ol.wide_zone_reach")).toBe(true);
    expect(center.concepts.some((concept) => concept.key === "center.protection_calls")).toBe(true);
  });

  it("keeps athlete profiles isolated", async () => {
    const store = createMemoryFootballIdentityStore();
    await store.save({
      athleteId: ATHLETE_A,
      sessionId: SESSION_A,
      primaryPosition: "qb",
      ratings: [{ taxonomyKey: "qb.shotgun_operation", rating: 5 }],
    });
    await store.save({
      athleteId: ATHLETE_B,
      sessionId: SESSION_B,
      primaryPosition: "ol",
      ratings: [{ taxonomyKey: "ol.inside_zone_combos", rating: 3 }],
    });

    const a = await store.getByOwner({ athleteId: ATHLETE_A, sessionId: SESSION_A });
    const b = await store.getByOwner({ athleteId: ATHLETE_B, sessionId: SESSION_B });
    expect(a?.primaryPosition).toBe("qb");
    expect(b?.primaryPosition).toBe("ol");
    expect(a?.ratings[0]?.taxonomyKey).toBe("qb.shotgun_operation");
    expect(b?.ratings[0]?.taxonomyKey).toBe("ol.inside_zone_combos");

    expect(() =>
      applyFootballIdentitySave(a, {
        athleteId: ATHLETE_B,
        sessionId: SESSION_B,
        ratings: [{ taxonomyKey: "ol.inside_zone_combos", rating: 1 }],
      }),
    ).toThrow(FootballIdentityOwnershipError);
  });

  it("defaults intake evidence to self_declared and does not invent scouting grades", () => {
    const profile = applyFootballIdentitySave(null, {
      athleteId: ATHLETE_A,
      sessionId: SESSION_A,
      primaryPosition: "rb",
      ratings: [{ taxonomyKey: "rb.inside_zone_vision", rating: 3 }],
    });
    expect(profile.ratings[0]?.evidenceState).toBe("self_declared");
    expect(profile.taxonomyVersion).toBe("football-taxonomy-v1");
    expect(profile.profileVersion).toBe("football-identity-v1");
  });

  it("registers additive migration 0034 without destructive SQL", () => {
    const sql = readFileSync(
      path.join(process.cwd(), "src/db/migrations/0034_football_identity_profile.sql"),
      "utf8",
    );
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS \"recruiting_football_identity_profiles\"");
    expect(sql).toContain("recruiting_football_identity_ratings");
    expect(sql).toContain("taxonomy_version");
    expect(sql).not.toContain("DROP TABLE");
    expect(sql).not.toContain("DROP COLUMN");
    expect(sql).toMatch(/Do not run on production without review/);
  });
});
