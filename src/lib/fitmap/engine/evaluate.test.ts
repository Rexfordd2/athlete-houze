import { describe, expect, it } from "vitest";
import { containsBannedClaim } from "@/lib/athlete-houze/safety";
import {
  athleteProofFromIntake,
  emptyPreferenceInput,
  evaluateFitMap,
  preferencesFromIntake,
  snapshotHasAggregateScore,
} from "./evaluate";
import {
  FITMAP_DIMENSIONS,
  FITMAP_EVAL_CONTRACT_VERSION,
  type EvaluateFitMapInput,
  type FitMapFactorResult,
} from "./types";

const NOW = new Date("2026-09-01T12:00:00.000Z");

function factor(
  snapshot: ReturnType<typeof evaluateFitMap>,
  dimension: FitMapFactorResult["dimension"],
): FitMapFactorResult {
  const found = snapshot.factors.find((item) => item.dimension === dimension);
  if (!found) throw new Error(`missing ${dimension}`);
  return found;
}

function baseInput(overrides: Partial<EvaluateFitMapInput> = {}): EvaluateFitMapInput {
  return {
    preferences: emptyPreferenceInput({
      desiredLevels: ["college_fcs"],
      sportPositionPriorities: ["WR"],
      geography: ["TX"],
      homeState: "TX",
    }),
    athleteProof: {
      position: "WR",
      filmUrl: "https://example.com/film",
    },
    program: {
      id: "prog-1",
      organizationId: "org-1",
      sport: "football",
      division: "college_fcs",
      schoolState: "TX",
      officialAthleticsUrl: "https://example.edu/football",
      officialRosterUrl: "https://example.edu/roster",
      verificationStatus: "verified",
      lastVerifiedAt: "2026-08-01",
    },
    school: { state: "TX", city: "Waco" },
    boardTarget: {
      targetId: "org-1-1",
      organizationName: "North Plateau University",
      organizationId: "org-1",
      opportunityLevel: "college_fcs",
      sourceUrl: "https://example.edu/football",
      sourceVerification: "verified_current",
      lastVerifiedDate: "2026-08-01",
    },
    now: NOW,
    ...overrides,
  };
}

describe("evaluateFitMap", () => {
  it("returns every dimension with required provenance fields and no aggregate score", () => {
    const snapshot = evaluateFitMap(baseInput());
    expect(snapshot.contractVersion).toBe(FITMAP_EVAL_CONTRACT_VERSION);
    expect(snapshot.factors.map((item) => item.dimension)).toEqual([...FITMAP_DIMENSIONS]);
    expect(snapshotHasAggregateScore(snapshot)).toBe(false);
    for (const item of snapshot.factors) {
      expect(item.explanation.length).toBeGreaterThan(10);
      expect(item.athletePreferenceUsed.length).toBeGreaterThan(0);
      expect(Array.isArray(item.sourceIds)).toBe(true);
      expect(item).toHaveProperty("lastVerifiedDate");
      expect(item).toHaveProperty("confidence");
      expect(Array.isArray(item.missingInformation)).toBe(true);
      expect(item.nextVerificationAction.length).toBeGreaterThan(5);
      if (item.status === "unknown") {
        expect(item.confidence).toBe("none");
      }
    }
    expect(JSON.stringify(snapshot)).not.toMatch(/[ABCDF] grade|scoutingGrade|red\/yellow\/green|fit_score/i);
  });

  it("keeps missing roster, academic, cost, and campus facts unknown", () => {
    const snapshot = evaluateFitMap(baseInput());
    expect(factor(snapshot, "roster_position_opportunity").status).toBe("unknown");
    expect(factor(snapshot, "academic_alignment").status).toBe("unknown");
    expect(factor(snapshot, "affordability").status).toBe("unknown");
    expect(factor(snapshot, "campus_lifestyle").status).toBe("unknown");
    expect(factor(snapshot, "roster_position_opportunity").explanation).toMatch(/not an opening/i);
  });

  it("does not treat missing athletic proof as aligned", () => {
    const snapshot = evaluateFitMap(
      baseInput({
        athleteProof: { position: "WR" },
      }),
    );
    const athletic = factor(snapshot, "athletic_proof");
    expect(athletic.status).toBe("unknown");
    expect(athletic.confidence).toBe("none");
  });

  it("marks athletic proof aligned only when film and a desired level are both present", () => {
    const aligned = evaluateFitMap(baseInput());
    expect(factor(aligned, "athletic_proof").status).toBe("aligned");

    const conflict = evaluateFitMap(
      baseInput({
        program: {
          id: "prog-1",
          sport: "football",
          division: "college_fbs",
          verificationStatus: "verified",
        },
      }),
    );
    expect(factor(conflict, "athletic_proof").status).toBe("conflict");
  });

  it("does not let unverified staff become a positive stability reading", () => {
    const snapshot = evaluateFitMap(
      baseInput({
        staff: [
          {
            id: "staff-1",
            personIdentity: "Jane Coach",
            role: "head_coach",
            priorStops: [],
            isActive: true,
            startedOn: "2020-01-01",
            verificationStatus: "unverified",
          },
        ],
      }),
    );
    expect(factor(snapshot, "coaching_staff_stability").status).toBe("unknown");
  });

  it("uses verified staff tenure without inventing playing time", () => {
    const snapshot = evaluateFitMap(
      baseInput({
        staff: [
          {
            id: "staff-1",
            personIdentity: "Jane Coach",
            role: "head_coach",
            priorStops: [],
            isActive: true,
            startedOn: "2023-01-01",
            lastVerifiedAt: "2026-08-01",
            officialSourceUrl: "https://example.edu/staff",
            verificationStatus: "verified",
          },
          {
            id: "staff-2",
            personIdentity: "Dev Staff",
            role: "director of player development",
            priorStops: [],
            isActive: true,
            lastVerifiedAt: "2026-08-01",
            verificationStatus: "verified",
          },
        ],
      }),
    );
    expect(factor(snapshot, "coaching_staff_stability").status).toBe("aligned");
    expect(factor(snapshot, "development_support").status).toBe("mixed");
    expect(factor(snapshot, "development_support").explanation).toMatch(/not a playing-time prediction/i);
  });

  it("keeps unverified scheme tags unknown and verified matching tags aligned", () => {
    const unverified = evaluateFitMap(
      baseInput({
        systemEvidence: [
          {
            id: "sys-1",
            sport: "football",
            phaseCategory: "offense",
            schemeTags: ["WR"],
            formationPersonnelTags: [],
            evidenceClass: "unverified",
            sourceIds: [],
            confidence: "none",
          },
        ],
      }),
    );
    expect(factor(unverified, "scheme_role_usage").status).toBe("unknown");

    const verified = evaluateFitMap(
      baseInput({
        systemEvidence: [
          {
            id: "sys-2",
            sport: "football",
            phaseCategory: "offense",
            schemeTags: ["spread"],
            formationPersonnelTags: ["WR"],
            evidenceClass: "verified_feedback",
            sourceIds: ["graph:ev-1"],
            confidence: "medium",
            lastVerifiedAt: "2026-07-01",
          },
        ],
      }),
    );
    expect(factor(verified, "scheme_role_usage").status).toBe("aligned");
    expect(factor(verified, "scheme_role_usage").sourceIds).toContain("graph:ev-1");
  });

  it("keeps inferred scheme tags unknown even when they match a preference", () => {
    const snapshot = evaluateFitMap(
      baseInput({
        systemEvidence: [
          {
            id: "sys-inferred",
            sport: "football",
            phaseCategory: "offense",
            schemeTags: ["spread"],
            formationPersonnelTags: ["WR"],
            evidenceClass: "inferred",
            sourceIds: ["research:inferred"],
            confidence: "low",
          },
        ],
      }),
    );
    expect(factor(snapshot, "scheme_role_usage").status).toBe("unknown");
    expect(factor(snapshot, "scheme_role_usage").explanation).toMatch(/inferred/i);
  });

  it("blocks preference-dependent factors when guardian approval is required and missing", () => {
    const snapshot = evaluateFitMap(
      baseInput({
        preferences: emptyPreferenceInput({
          guardianApprovalState: "pending",
          desiredLevels: ["college_fcs"],
          geography: ["TX"],
          homeState: "TX",
        }),
      }),
    );
    expect(factor(snapshot, "athletic_proof").status).toBe("unknown");
    expect(factor(snapshot, "travel_distance").status).toBe("unknown");
    expect(factor(snapshot, "athletic_proof").missingInformation).toContain(
      "Guardian approval for FitMap preferences",
    );
    expect(factor(snapshot, "evidence_quality").status).not.toBe("unknown");
  });

  it("does not keep a factor aligned when a hard constraint cannot be checked", () => {
    const snapshot = evaluateFitMap(
      baseInput({
        preferences: emptyPreferenceInput({
          desiredLevels: ["college_fcs"],
          sportPositionPriorities: ["WR"],
          geography: ["TX"],
          homeState: "TX",
          hardConstraints: [{ field: "conference", op: "in", values: ["Big Sky"] }],
        }),
      }),
    );
    expect(factor(snapshot, "athletic_proof").status).toBe("unknown");
    expect(factor(snapshot, "athletic_proof").missingInformation.join(" ")).toMatch(/conference/i);
  });

  it("treats mileage without coordinates as unknown", () => {
    const snapshot = evaluateFitMap(
      baseInput({
        preferences: emptyPreferenceInput({
          desiredLevels: ["college_fcs"],
          geography: ["TX"],
          homeState: "TX",
          maxDistanceMiles: 250,
        }),
      }),
    );
    expect(factor(snapshot, "travel_distance").status).toBe("unknown");
    expect(factor(snapshot, "travel_distance").explanation).toMatch(/does not invent distance/i);
  });

  it("hydrates intake preferences without inventing program facts", () => {
    const prefs = preferencesFromIntake({
      position: "QB",
      desiredLevels: ["college_d2"],
      statesRegions: ["OK"],
      radiusMiles: 200,
    });
    expect(prefs.sportPositionPriorities).toEqual(["QB"]);
    expect(prefs.desiredLevels).toEqual(["college_d2"]);
    const proof = athleteProofFromIntake({ filmLinkOptional: "javascript:alert(1)" });
    const snapshot = evaluateFitMap({
      preferences: prefs,
      athleteProof: proof,
      now: NOW,
    });
    expect(factor(snapshot, "athletic_proof").status).toBe("unknown");
    expect(snapshot.organizationName).toBeNull();
  });
});

describe("FitMap evaluation copy", () => {
  it("uses planning language without banned claims", () => {
    const snapshot = evaluateFitMap(baseInput());
    const corpus = snapshot.factors.map((item) => item.explanation).join("\n");
    expect(containsBannedClaim(corpus)).toBe(false);
    expect(corpus).not.toMatch(/guaranteed/i);
  });
});
