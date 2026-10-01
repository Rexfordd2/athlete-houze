import { describe, expect, it } from "vitest";
import { PUBLIC_COLLEGE_OPPORTUNITIES } from "@/lib/athlete-houze/public-college-opportunities";
import type { FootballOpportunityPreview } from "@/lib/athlete-houze/football-opportunity-graph";
import { createMemoryCollegeUniverseStore, resetMemoryCollegeUniverseStoreForTests } from "./store-memory";
import { resolveCollegeCandidateCatalog } from "./matcher-adapter";
import { buildPublicPreview } from "@/lib/recruiting-board/public-preview-match";
import {
  assertCandidatePoolDidNotCollapse,
  CandidatePoolCollapseError,
  footballIdentityKey,
  resolveCandidatePoolMode,
  unionCandidatePool,
} from "./candidate-pool";

function fakeProgram(
  name: string,
  state: string,
  id = `norm-${name}`,
): FootballOpportunityPreview {
  return {
    id,
    organizationName: name,
    opportunityLevel: "college",
    footballType: "tackle",
    contactType: "Official athletics page",
    bestContactPathType: "program_page",
    sourceUrl: `https://example.com/${id}`,
    sourceOfficial: true,
    confidence: 80,
    confidenceLabel: "high",
    contactAllowed: true,
    verificationStatus: "verified_current",
    contactPriority: "primary",
    lastVerifiedAt: "2026-09-01",
    lastVerifiedLabel: "verified",
    recheckNeeded: false,
    notes: "",
    warnings: "",
    divisionLabel: "NCAA Division I FBS",
    state,
    conference: "Test",
  };
}

describe("transitional union candidate pool", () => {
  it("does not collapse 30 normalized programs plus 170 legacy rows into a 30-program universe", () => {
    const normalized = PUBLIC_COLLEGE_OPPORTUNITIES.slice(0, 30).map((row, index) =>
      fakeProgram(row.organizationName, row.state ?? "TX", `norm-${index}`),
    );
    const result = unionCandidatePool({
      eligibleNormalized: normalized,
      legacy: PUBLIC_COLLEGE_OPPORTUNITIES,
    });
    expect(PUBLIC_COLLEGE_OPPORTUNITIES).toHaveLength(170);
    expect(normalized).toHaveLength(30);
    expect(result.catalog.length).toBe(170);
    expect(result.catalog.length).not.toBe(30);
    expect(result.normalizedCount).toBe(30);
    expect(result.replacedCount).toBe(30);
    expect(result.legacyRetainedCount).toBe(140);
    expect(result.source).toBe("union");
    assertCandidatePoolDidNotCollapse(result, 170);
  });

  it("replaces only matching legacy records and keeps unmatched legacy eligible", () => {
    const match = PUBLIC_COLLEGE_OPPORTUNITIES[0]!;
    const unmatched = PUBLIC_COLLEGE_OPPORTUNITIES[1]!;
    const normalized = [fakeProgram(match.organizationName, match.state ?? "TX", "norm-match")];
    const result = unionCandidatePool({
      eligibleNormalized: normalized,
      legacy: PUBLIC_COLLEGE_OPPORTUNITIES,
    });
    const names = result.catalog.map((row) => row.organizationName);
    expect(names).toContain(match.organizationName);
    expect(names).toContain(unmatched.organizationName);
    const preferred = result.catalog.find((row) => row.organizationName === match.organizationName);
    expect(preferred?.candidateSource).toBe("normalized");
    expect(preferred?.id).toBe("norm-match");
    expect(
      result.catalog.filter((row) => row.organizationName === match.organizationName),
    ).toHaveLength(1);
    expect(result.legacyRetainedCount).toBe(169);
  });

  it("does not emit duplicate programs", () => {
    const first = PUBLIC_COLLEGE_OPPORTUNITIES[0]!;
    const normalized = [
      fakeProgram(first.organizationName, first.state ?? "TX", "n1"),
      fakeProgram(first.organizationName, first.state ?? "TX", "n2"),
    ];
    const result = unionCandidatePool({
      eligibleNormalized: normalized,
      legacy: PUBLIC_COLLEGE_OPPORTUNITIES,
    });
    const keys = result.catalog.map((row) =>
      footballIdentityKey(row.organizationName, row.state),
    );
    expect(new Set(keys).size).toBe(keys.length);
    expect(result.catalog.filter((row) => row.id === first.id)).toHaveLength(0);
  });

  it("keeps unmatched legacy when normalized names do not match", () => {
    const normalized = [fakeProgram("Reviewed Sample University", "AL", "sample-1")];
    const result = unionCandidatePool({
      eligibleNormalized: normalized,
      legacy: PUBLIC_COLLEGE_OPPORTUNITIES,
    });
    expect(result.catalog.length).toBe(171);
    expect(result.legacyRetainedCount).toBe(170);
    expect(result.replacedCount).toBe(0);
    assertCandidatePoolDidNotCollapse(result, 170);
  });

  it("fails release validation when a partial import silently drops legacy rows", () => {
    const collapsed = {
      catalog: [fakeProgram("Only One", "TX") as never],
      source: "union" as const,
      adapterActive: false,
      normalizedCount: 30,
      legacyRetainedCount: 0,
      replacedCount: 0,
      suppressedInactiveCount: 0,
    };
    expect(() => assertCandidatePoolDidNotCollapse(collapsed, 170)).toThrow(
      CandidatePoolCollapseError,
    );
  });

  it("restores the previous complete candidate pool through the legacy kill switch", () => {
    const normalized = PUBLIC_COLLEGE_OPPORTUNITIES.slice(0, 5).map((row) =>
      fakeProgram(row.organizationName, row.state ?? "TX"),
    );
    const result = unionCandidatePool({
      eligibleNormalized: normalized,
      legacy: PUBLIC_COLLEGE_OPPORTUNITIES,
      mode: "legacy",
    });
    expect(result.catalog).toHaveLength(170);
    expect(result.source).toBe("legacy_public_registry");
    expect(result.catalog.every((row) => row.candidateSource === "legacy_compatibility")).toBe(
      true,
    );
    expect(
      resolveCandidatePoolMode({
        ...process.env,
        COLLEGE_UNIVERSE_CANDIDATE_POOL: "legacy",
      }),
    ).toBe("legacy");
    expect(resolveCandidatePoolMode({ ...process.env, COLLEGE_UNIVERSE_CANDIDATE_POOL: "" })).toBe(
      "union",
    );
  });

  it("builds 25 multi-state targets through the program-centric store path", async () => {
    resetMemoryCollegeUniverseStoreForTests();
    const store = createMemoryCollegeUniverseStore();
    const states = ["TX", "CA", "GA"] as const;
    const divisions = [
      { division: "I", subdivision: "FBS" },
      { division: "I", subdivision: "FCS" },
      { division: "II", subdivision: null },
      { division: "III", subdivision: null },
    ] as const;

    for (let index = 0; index < 30; index += 1) {
      const state = states[index % states.length]!;
      const level = divisions[index % divisions.length]!;
      const institution = await store.upsertInstitution({
        officialName: `Matcher Program ${String(index + 1).padStart(2, "0")}`,
        state,
        ipedsUnitid: String(900000 + index),
        institutionType: "four_year",
        institutionStatus: "current",
        officialWebsite: `https://school-${index}.example.edu`,
      });
      await store.upsertProgram({
        institutionId: institution.record.id,
        programName: institution.record.officialName,
        sport: "football",
        governingBody: "ncaa",
        division: level.division,
        subdivision: level.subdivision,
        programStatus: "active",
        verificationStatus: "verified",
        officialAthleticsUrl: `https://school-${index}.example.edu/football`,
        lastVerifiedAt: "2026-09-01T00:00:00.000Z",
      });
    }

    let slowUniverseReadCalled = false;
    store.listInstitutions = async () => {
      slowUniverseReadCalled = true;
      throw new Error("full institution hydration must not be used");
    };

    const resolved = await resolveCollegeCandidateCatalog(store);
    const preview = buildPublicPreview(
      {
        desiredLevels: [
          "college_fbs",
          "college_fcs",
          "college_d2",
          "college_d3",
          "naia",
          "juco",
          "cccaa",
        ],
        statesRegions: ["TX", "CA", "GA"],
        footballType: "tackle",
        position: "QB",
      },
      resolved.catalog,
    );

    expect(slowUniverseReadCalled).toBe(false);
    expect(preview.targets).toHaveLength(25);
    expect(new Set(preview.targets.map((target) => target.locationLabel.slice(0, 2))).size).toBeGreaterThan(1);
    expect(preview.selectionExplanation?.fewerThan25Reason).toBeNull();
  });

  it("suppresses a legacy row only when a matching program is verified inactive", () => {
    const target = PUBLIC_COLLEGE_OPPORTUNITIES[0]!;
    const result = unionCandidatePool({
      eligibleNormalized: [],
      verifiedInactiveIdentities: [
        { name: target.organizationName, state: target.state, sourceUrl: target.sourceUrl },
      ],
      legacy: PUBLIC_COLLEGE_OPPORTUNITIES,
    });
    expect(result.catalog.some((row) => row.id === target.id)).toBe(false);
    expect(result.suppressedInactiveCount).toBe(1);
    expect(result.catalog.length).toBe(169);
  });
});
