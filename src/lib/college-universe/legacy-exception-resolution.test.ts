import { describe, expect, it } from "vitest";
import {
  classifyLegacyFootballException,
  legacyExclusionReason,
  type LegacyResolutionInstitution,
  type LegacyResolutionProgram,
} from "./legacy-exception-resolution";
import { createMemoryCollegeUniverseStore } from "./store-memory";

function institution(
  overrides: Partial<LegacyResolutionInstitution> & Pick<LegacyResolutionInstitution, "id" | "officialName">,
): LegacyResolutionInstitution {
  return {
    normalizedName: overrides.normalizedName ?? overrides.officialName.toLowerCase(),
    state: overrides.state ?? "AZ",
    officialWebsite: overrides.officialWebsite ?? null,
    ...overrides,
  };
}

function program(
  overrides: Partial<LegacyResolutionProgram> & Pick<LegacyResolutionProgram, "id" | "institutionId">,
): LegacyResolutionProgram {
  return {
    isPublished: true,
    sport: "football",
    officialAthleticsUrl: null,
    sportPageUrl: null,
    sourceProviders: ["ncaa"],
    ...overrides,
  };
}

describe("legacy football exception resolution", () => {
  it("records a resolution without creating a program", async () => {
    const store = createMemoryCollegeUniverseStore();
    const row = await store.insertException({
      exceptionKind: "unresolved_legacy_football",
      title: "Example College",
      payload: { legacyName: "Example College" },
    });
    const updated = await store.updateException(row.id, {
      status: "resolved",
      detail: "Already represented by an official program.",
      payload: { ...row.payload, resolution: { createdProgram: false } },
    });
    expect(updated?.status).toBe("resolved");
    expect(updated?.payload).toMatchObject({ resolution: { createdProgram: false } });
    expect(await store.listPrograms({ sport: "football" })).toEqual([]);
    expect(await store.updateException("missing", { status: "resolved" })).toBeNull();
  });

  it("closes a unique exact name when an official football program already exists", () => {
    const resolution = classifyLegacyFootballException(
      { title: "Arizona State University", state: "AZ", athleticsUrl: null },
      [
        institution({
          id: "asu",
          officialName: "Arizona State University",
          normalizedName: "arizona state university",
        }),
      ],
      [program({ id: "prog", institutionId: "asu", sourceProviders: ["ncaa", "eada"] })],
    );
    expect(resolution).toMatchObject({
      outcome: "covered_by_official_program",
      institutionId: "asu",
      programId: "prog",
      method: "exact_name_state",
      officialSources: ["ncaa", "eada"],
    });
    expect(legacyExclusionReason(resolution)).toBeNull();
  });

  it("accepts a Scorecard campus suffix and rejects a different campus name", () => {
    const institutions = [
      institution({
        id: "asu",
        officialName: "Arizona State University Campus Immersion",
        normalizedName: "arizona state university campus immersion",
      }),
      institution({
        id: "nau",
        officialName: "Northern Arizona University",
        normalizedName: "northern arizona university",
      }),
    ];
    const programs = [program({ id: "prog", institutionId: "asu" })];
    expect(
      classifyLegacyFootballException(
        { title: "Arizona State University", state: "AZ", athleticsUrl: null },
        institutions,
        programs,
      ),
    ).toMatchObject({ outcome: "covered_by_official_program", method: "campus_suffix" });
    expect(
      classifyLegacyFootballException(
        { title: "Arizona State University Flagstaff", state: "AZ", athleticsUrl: null },
        institutions,
        programs,
      ).outcome,
    ).toBe("no_authoritative_match");
  });

  it("does not create a program when the institution has no official football source", () => {
    const resolution = classifyLegacyFootballException(
      { title: "Example College", state: "TX", athleticsUrl: "https://example.edu/athletics" },
      [
        institution({
          id: "ex",
          officialName: "Example College",
          normalizedName: "example college",
          state: "TX",
          officialWebsite: "https://example.edu",
        }),
      ],
      [program({ id: "legacy", institutionId: "ex", sourceProviders: ["legacy_public_registry"] })],
    );
    expect(resolution).toEqual({
      outcome: "institution_without_official_football",
      institutionId: "ex",
    });
    expect(legacyExclusionReason(resolution)).toMatch(/no program was created/i);
  });

  it("keeps multiple name matches unresolved", () => {
    const resolution = classifyLegacyFootballException(
      { title: "Anderson University", state: "SC", athleticsUrl: null },
      [
        institution({
          id: "a",
          officialName: "Anderson University",
          normalizedName: "anderson university",
          state: "SC",
        }),
        institution({
          id: "b",
          officialName: "Anderson University Campus",
          normalizedName: "anderson university campus",
          state: "SC",
        }),
      ],
      [
        program({ id: "pa", institutionId: "a" }),
        program({ id: "pb", institutionId: "b" }),
      ],
    );
    expect(resolution).toMatchObject({
      outcome: "ambiguous",
      reason: "multiple_institutions",
    });
  });

  it("reads a state marker from the title when the row has no state", () => {
    const institutions = [
      institution({
        id: "ks",
        officialName: "Highland Community College",
        normalizedName: "highland community college",
        state: "KS",
      }),
      institution({
        id: "il",
        officialName: "Highland Community College",
        normalizedName: "highland community college",
        state: "IL",
      }),
      institution({
        id: "freed",
        officialName: "Freed-Hardeman University",
        normalizedName: "freed hardeman university",
        state: "TN",
      }),
    ];
    expect(
      classifyLegacyFootballException(
        { title: "Highland Community College - Kansas", state: "", athleticsUrl: null },
        institutions,
        [program({ id: "ks-prog", institutionId: "ks", sourceProviders: ["eada"] })],
      ),
    ).toMatchObject({
      outcome: "covered_by_official_program",
      institutionId: "ks",
      method: "exact_name_state",
    });
    expect(
      classifyLegacyFootballException(
        { title: "Freed-Hardeman (Tenn.)", state: null, athleticsUrl: null },
        institutions,
        [],
      ),
    ).toEqual({ outcome: "institution_without_official_football", institutionId: "freed" });
  });

  it("strips a repeated state marker and keeps a consortium unmatched", () => {
    const resolution = classifyLegacyFootballException(
      { title: "Albany State University (Georgia)", state: "GA", athleticsUrl: null },
      [
        institution({
          id: "albany",
          officialName: "Albany State University",
          normalizedName: "albany state university",
          state: "GA",
        }),
      ],
      [program({ id: "prog", institutionId: "albany", sourceProviders: ["eada"] })],
    );
    expect(resolution).toMatchObject({
      outcome: "covered_by_official_program",
      method: "exact_name_state",
      programId: "prog",
    });

    const consortium = classifyLegacyFootballException(
      {
        title: "Claremont McKenna-Harvey Mudd-Scripps Colleges",
        state: "CA",
        athleticsUrl: null,
      },
      [
        institution({
          id: "cmc",
          officialName: "Claremont McKenna College",
          normalizedName: "claremont mckenna college",
          state: "CA",
        }),
      ],
      [program({ id: "cmc-prog", institutionId: "cmc" })],
    );
    expect(consortium.outcome).toBe("no_authoritative_match");
  });

  it("accepts one unique official name and refuses a shared short name", () => {
    const institutions = [
      institution({
        id: "ben",
        officialName: "Benedictine College",
        normalizedName: "benedictine college",
        state: "KS",
      }),
      institution({
        id: "thomas-a",
        officialName: "Thomas University",
        normalizedName: "thomas university",
        state: "GA",
      }),
      institution({
        id: "thomas-b",
        officialName: "Thomas College",
        normalizedName: "thomas college",
        state: "GA",
      }),
    ];
    expect(
      classifyLegacyFootballException(
        { title: "Benedictine (KS)", state: "KS", athleticsUrl: null },
        institutions,
        [program({ id: "ben-prog", institutionId: "ben" })],
      ),
    ).toMatchObject({ outcome: "covered_by_official_program", method: "unique_official_name" });
    expect(
      classifyLegacyFootballException(
        { title: "Thomas", state: "GA", athleticsUrl: null },
        institutions,
        [
          program({ id: "ta", institutionId: "thomas-a" }),
          program({ id: "tb", institutionId: "thomas-b" }),
        ],
      ),
    ).toMatchObject({ outcome: "ambiguous", reason: "multiple_institutions" });
  });

  it("uses a unique athletics host and ignores association directory hosts", () => {
    const institutions = [
      institution({
        id: "citadel",
        officialName: "Citadel Military College",
        normalizedName: "citadel military college",
        state: "SC",
        officialWebsite: "https://www.citadel.edu",
      }),
    ];
    const programs = [
      program({
        id: "prog",
        institutionId: "citadel",
        officialAthleticsUrl: "https://citadelsports.com/football",
        sourceProviders: ["eada"],
      }),
    ];
    expect(
      classifyLegacyFootballException(
        { title: "The Citadel", state: "SC", athleticsUrl: "https://citadelsports.com/sports/football" },
        institutions,
        programs,
      ),
    ).toMatchObject({ outcome: "covered_by_official_program", method: "unique_official_name" });
    expect(
      classifyLegacyFootballException(
        {
          title: "Gridiron Academy",
          state: "SC",
          athleticsUrl: "https://gridiron.example.edu/football",
        },
        [
          institution({
            id: "grid",
            officialName: "Example Institute",
            normalizedName: "example institute",
            state: "SC",
            officialWebsite: "https://gridiron.example.edu",
          }),
        ],
        [program({ id: "grid-prog", institutionId: "grid", sourceProviders: ["ncaa"] })],
      ),
    ).toMatchObject({ outcome: "covered_by_official_program", method: "athletics_host" });
    expect(
      classifyLegacyFootballException(
        { title: "Mystery College", state: "SC", athleticsUrl: "https://www.ncaa.org/schools/mystery" },
        institutions,
        programs,
      ).outcome,
    ).toBe("no_authoritative_match");
  });

  it("maps Montana Tech to Montana Technological University and not Highlands", () => {
    const resolution = classifyLegacyFootballException(
      { title: "Montana Tech (MT)", state: "MT", athleticsUrl: null },
      [
        institution({
          id: "highlands",
          officialName: "Highlands College of Montana Tech",
          normalizedName: "highlands college montana tech",
          state: "MT",
        }),
        institution({
          id: "tech",
          officialName: "Montana Technological University",
          normalizedName: "montana technological university",
          state: "MT",
        }),
      ],
      [
        program({
          id: "tech-football",
          institutionId: "tech",
          sourceProviders: ["eada"],
        }),
      ],
    );
    expect(resolution).toMatchObject({
      outcome: "covered_by_official_program",
      institutionId: "tech",
      programId: "tech-football",
      method: "reviewed_alias",
      officialSources: ["eada"],
    });
    expect(legacyExclusionReason(resolution)).toBeNull();
  });
});
