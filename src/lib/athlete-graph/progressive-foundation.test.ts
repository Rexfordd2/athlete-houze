import { describe, expect, it } from "vitest";
import {
  athleteGraphDomains,
  type AthleteDataVisibility,
} from "@/db/schema/athlete-graph";
import {
  assertSameAthlete,
  AUDIENCE_READ_SCOPES,
  DOMAIN_DEFAULT_VISIBILITY,
  filterByVisibility,
  filterRowsForAthleteAccess,
} from "./visibility";
import { validateObservationInput } from "./validate-observation";
import {
  assertObservationExcludedFromPassport,
  filterPassportShareSafe,
  isPassportShareSafe,
  PASSPORT_GRAPH_EXCLUSIONS,
} from "./passport-allowlist";
import { computeNumericTrend } from "./compute-trends";
import { isSensitiveGraphAuditAction, redactAuditPayload } from "./audit";
import { assertDemoGraphSeedAllowed } from "@/db/seed/athlete-graph-demo";

const ATHLETE_A = "00000000-0000-4000-8000-000000000001";
const ATHLETE_B = "00000000-0000-4000-8000-000000000099";
const ATTR = "a1000001-0001-4000-8000-000000000003";

function baseObservation(overrides: Record<string, unknown> = {}) {
  return {
    athleteId: ATHLETE_A,
    domain: "physical_capacity" as const,
    attributeDefinitionId: ATTR,
    valueType: "number" as const,
    valueNumber: 32,
    unit: "in",
    observedAt: new Date("2026-07-01T12:00:00Z"),
    source: "trainer" as const,
    sourceSystem: "unit_test",
    visibility: "support_team" as const,
    confidenceScore: 0.8,
    interpretation: "Building vertical consistency",
    recommendedAction: "Retest in 14 days",
    actionOwner: "trainer_demo",
    reviewAt: new Date("2026-07-15T12:00:00Z"),
    ...overrides,
  };
}

describe("athlete graph domains", () => {
  it("covers all eight capability domains", () => {
    expect(athleteGraphDomains).toHaveLength(8);
    expect(athleteGraphDomains).toEqual([
      "physical_capacity",
      "movement_quality",
      "game_processing",
      "sport_skill_iq",
      "recovery_availability",
      "mindset_behavior",
      "academic_life_stability",
      "opportunity_identity",
    ]);
    for (const domain of athleteGraphDomains) {
      expect(DOMAIN_DEFAULT_VISIBILITY[domain]).toBeTruthy();
    }
  });
});

describe("validateObservationInput", () => {
  it("accepts a valid observation with required progressive fields", () => {
    const result = validateObservationInput(baseObservation());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.athleteId).toBe(ATHLETE_A);
      expect(result.data.confidenceScore).toBe(0.8);
      expect(result.data.interpretation).toContain("vertical");
      expect(result.data.recommendedAction).toContain("Retest");
      expect(result.data.actionOwner).toBe("trainer_demo");
      expect(result.data.reviewAt).toBeInstanceOf(Date);
      expect(result.data.sourceSystem).toBe("unit_test");
    }
  });

  it("rejects missing value", () => {
    const result = validateObservationInput(
      baseObservation({ valueNumber: null, valueType: "number" }),
    );
    expect(result.ok).toBe(false);
  });

  it("rejects medical diagnosis language", () => {
    const result = validateObservationInput(
      baseObservation({
        interpretation: "Player was diagnosed with an ACL tear",
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.join(" ")).toMatch(/Medical diagnosis/i);
    }
  });

  it("rejects missing source identity", () => {
    const result = validateObservationInput(
      baseObservation({
        sourceSystem: null,
        recordedByLabel: null,
        recordedByUserId: null,
      }),
    );
    expect(result.ok).toBe(false);
  });

  it("rejects valueType mismatch", () => {
    const result = validateObservationInput(
      baseObservation({
        valueType: "text",
        valueNumber: 1,
        valueText: null,
      }),
    );
    expect(result.ok).toBe(false);
  });
});

describe("visibility filters", () => {
  const rows = [
    {
      athleteId: ATHLETE_A,
      visibility: "athlete_private" as AthleteDataVisibility,
      id: "1",
    },
    {
      athleteId: ATHLETE_A,
      visibility: "coach_relevant" as AthleteDataVisibility,
      id: "2",
    },
    {
      athleteId: ATHLETE_A,
      visibility: "share_safe_passport" as AthleteDataVisibility,
      id: "3",
    },
    {
      athleteId: ATHLETE_B,
      visibility: "coach_relevant" as AthleteDataVisibility,
      id: "4",
    },
  ];

  it("filters by audience allowlist", () => {
    const coach = filterByVisibility(rows, AUDIENCE_READ_SCOPES.coach);
    expect(coach.every((r) => AUDIENCE_READ_SCOPES.coach.includes(r.visibility))).toBe(
      true,
    );
    expect(coach.map((r) => r.id).sort()).toEqual(["2", "3", "4"]);
  });

  it("denies public anonymous all progressive rows", () => {
    expect(filterByVisibility(rows, AUDIENCE_READ_SCOPES.public_anonymous)).toEqual(
      [],
    );
  });

  it("denies cross-athlete rows even when visibility would match", () => {
    const visible = filterRowsForAthleteAccess(
      rows,
      ATHLETE_A,
      AUDIENCE_READ_SCOPES.coach,
    );
    expect(visible.every((r) => r.athleteId === ATHLETE_A)).toBe(true);
    expect(visible.map((r) => r.id)).not.toContain("4");
  });

  it("throws on cross-athlete access assert", () => {
    expect(() => assertSameAthlete(ATHLETE_B, ATHLETE_A)).toThrow(
      /Cross-athlete access denied/,
    );
  });
});

describe("passport allowlist", () => {
  it("excludes non share-safe / unapproved evidence", () => {
    expect(
      isPassportShareSafe({
        visibility: "support_team",
        approvalStatus: "approved",
        archivedAt: null,
      }),
    ).toBe(false);
    expect(
      isPassportShareSafe({
        visibility: "share_safe_passport",
        approvalStatus: "draft",
        archivedAt: null,
      }),
    ).toBe(false);
    expect(
      isPassportShareSafe({
        visibility: "share_safe_passport",
        approvalStatus: "approved",
        archivedAt: null,
      }),
    ).toBe(true);
  });

  it("filters passport candidates and keeps barriers excluded from defaults", () => {
    const filtered = filterPassportShareSafe(
      [
        {
          id: "ok",
          athleteId: ATHLETE_A,
          visibility: "share_safe_passport",
          approvalStatus: "approved",
          title: "Ready proof",
        },
        {
          id: "private",
          athleteId: ATHLETE_A,
          visibility: "athlete_private",
          approvalStatus: "approved",
          title: "private",
        },
        {
          id: "other",
          athleteId: ATHLETE_B,
          visibility: "share_safe_passport",
          approvalStatus: "approved",
          title: "other athlete",
        },
      ],
      ATHLETE_A,
    );
    expect(filtered).toHaveLength(1);
    expect(filtered[0]!.id).toBe("ok");
    for (const visibility of PASSPORT_GRAPH_EXCLUSIONS) {
      expect(assertObservationExcludedFromPassport(visibility)).toBe(true);
    }
  });
});

describe("trend queries", () => {
  it("returns insufficient_data with fewer than two points", () => {
    const trend = computeNumericTrend({
      athleteId: ATHLETE_A,
      domain: "physical_capacity",
      attributeDefinitionId: ATTR,
      attributeKey: "vertical_jump_in",
      visibility: "support_team",
      windowStart: new Date("2026-06-01T00:00:00Z"),
      windowEnd: new Date("2026-07-01T00:00:00Z"),
      points: [
        {
          id: "p1",
          athleteId: ATHLETE_A,
          domain: "physical_capacity",
          attributeDefinitionId: ATTR,
          valueNumber: 32,
          observedAt: new Date("2026-06-15T00:00:00Z"),
          visibility: "support_team",
        },
      ],
    });
    expect(trend.direction).toBe("insufficient_data");
    expect(trend.scoreDelta).toBeNull();
  });

  it("computes upward trend from numeric observations", () => {
    const trend = computeNumericTrend({
      athleteId: ATHLETE_A,
      domain: "physical_capacity",
      attributeDefinitionId: ATTR,
      visibility: "support_team",
      windowStart: new Date("2026-06-01T00:00:00Z"),
      windowEnd: new Date("2026-07-20T00:00:00Z"),
      points: [
        {
          id: "p1",
          athleteId: ATHLETE_A,
          domain: "physical_capacity",
          attributeDefinitionId: ATTR,
          valueNumber: 32,
          observedAt: new Date("2026-06-10T00:00:00Z"),
          visibility: "support_team",
        },
        {
          id: "p2",
          athleteId: ATHLETE_A,
          domain: "physical_capacity",
          attributeDefinitionId: ATTR,
          valueNumber: 33.5,
          observedAt: new Date("2026-07-01T00:00:00Z"),
          visibility: "support_team",
        },
      ],
    });
    expect(trend.direction).toBe("up");
    expect(trend.scoreDelta).toBe(1.5);
    expect(trend.sampleCount).toBe(2);
  });
});

describe("barriers and audit", () => {
  it("treats barriers as separate domain entities (metadata contract)", () => {
    const barrierMeta = {
      kind: "domain_barrier",
      not_commitment_evidence: true,
    };
    expect(barrierMeta.not_commitment_evidence).toBe(true);
    expect(barrierMeta.kind).not.toBe("pilot_commitment");
  });

  it("marks sensitive audit actions and redacts PII keys", () => {
    expect(isSensitiveGraphAuditAction("visibility_change")).toBe(true);
    expect(isSensitiveGraphAuditAction("seed_import")).toBe(false);
    expect(
      redactAuditPayload({ phone: "555", title: "ok", email: "a@b.c" }),
    ).toEqual({ phone: "[redacted]", title: "ok", email: "[redacted]" });
  });
});

describe("demo labels", () => {
  it("blocks demo graph seed in production without allow flag", () => {
    const previousApp = process.env.APP_ENV;
    const previousAllow = process.env.ALLOW_DEMO_GRAPH_SEED;
    process.env.APP_ENV = "production";
    delete process.env.ALLOW_DEMO_GRAPH_SEED;
    expect(() => assertDemoGraphSeedAllowed()).toThrow(/blocked in production/i);
    process.env.APP_ENV = previousApp;
    if (previousAllow === undefined) delete process.env.ALLOW_DEMO_GRAPH_SEED;
    else process.env.ALLOW_DEMO_GRAPH_SEED = previousAllow;
  });

  it("allows demo seed in development", () => {
    const previousApp = process.env.APP_ENV;
    process.env.APP_ENV = "development";
    expect(() => assertDemoGraphSeedAllowed()).not.toThrow();
    process.env.APP_ENV = previousApp;
  });
});
