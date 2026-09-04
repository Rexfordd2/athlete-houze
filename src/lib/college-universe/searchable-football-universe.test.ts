import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  ingestSearchableFootballUniverse,
  parseSearchableFootballUniverse,
} from "./searchable-football-universe";
import {
  createMemoryCollegeUniverseStore,
  resetMemoryCollegeUniverseStoreForTests,
} from "./store-memory";
import { getPublicInstitutionDetail, searchCollegesPage } from "./search";
import { athleticProgramToOpportunity } from "./matcher-adapter";

function fixture() {
  return JSON.parse(
    readFileSync(
      path.join(
        process.cwd(),
        "src/lib/college-universe/fixtures/college-football-programs-2026-09-03.json",
      ),
      "utf8",
    ),
  ) as unknown;
}

function overlayPayload(options?: {
  name?: string;
  ipeds?: string;
  ncaaDivision?: string;
  ncaaSubdivision?: string | null;
  reverse?: boolean;
}) {
  const name = options?.name ?? "Ferris State University";
  const ipeds = options?.ipeds ?? "169910";
  const ncaa = {
    programName: name,
    sourceProvider: "ncaa" as const,
    sourceProgramKey: `football:${name}`,
    ipedsUnitid: ipeds,
    state: "MI",
    governingBody: "ncaa" as const,
    division: options?.ncaaDivision ?? "II",
    subdivision: options?.ncaaSubdivision ?? null,
    conference: null,
    programStatus: "active" as const,
    verificationStatus: "verified" as const,
    lastVerifiedAt: "2025-09-25",
  };
  const eada = {
    programName: name,
    sourceProvider: "eada" as const,
    sourceProgramKey: `eada:${ipeds}:football`,
    ipedsUnitid: ipeds,
    state: "MI",
    governingBody: "unknown" as const,
    division: null,
    subdivision: null,
    conference: null,
    programStatus: "active" as const,
    verificationStatus: "source_reported" as const,
    lastVerifiedAt: "2024-12-01",
  };
  return {
    schemaVersion: 1,
    releaseVersion: "test",
    generatedAt: "2026-09-03T00:00:00.000Z",
    sources: [
      {
        provider: "ncaa",
        url: "https://example.edu/ncaa.xlsx",
        season: "2025-26",
        rows: 1,
      },
      {
        provider: "eada",
        url: "https://example.edu/eada.zip",
        season: "2024-25",
        rows: 1,
      },
    ],
    programs: options?.reverse ? [eada, ncaa] : [ncaa, eada],
  };
}

describe("searchable football universe", () => {
  beforeEach(() => resetMemoryCollegeUniverseStoreForTests());

  it("contains the complete versioned source floor and current Azusa correction", () => {
    const parsed = parseSearchableFootballUniverse(fixture());
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.snapshot.programs).toHaveLength(899);
    expect(
      parsed.snapshot.programs.filter((row) => row.sourceProvider === "ncaa"),
    ).toHaveLength(665);
    expect(
      parsed.snapshot.programs.filter((row) => row.sourceProvider === "eada"),
    ).toHaveLength(233);
    expect(parsed.snapshot.programs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          programName: "Azusa Pacific University",
          governingBody: "ncaa",
          division: "III",
          programStatus: "returning",
        }),
      ]),
    );
  });

  it("rejects duplicate source identities", () => {
    const payload = {
      schemaVersion: 1,
      releaseVersion: "test",
      generatedAt: "2026-09-03T00:00:00.000Z",
      sources: [
        {
          provider: "ncaa",
          url: "https://example.edu/ncaa.xlsx",
          season: "2025-26",
          rows: 2,
        },
      ],
      programs: [
        {
          programName: "One",
          sourceProvider: "ncaa",
          sourceProgramKey: "football:one",
          ipedsUnitid: "1",
          state: "PA",
          governingBody: "ncaa",
          division: "II",
          subdivision: null,
          conference: null,
          programStatus: "active",
          verificationStatus: "verified",
          lastVerifiedAt: "2025-09-25",
        },
        {
          programName: "One duplicate",
          sourceProvider: "ncaa",
          sourceProgramKey: "football:one",
          ipedsUnitid: "1",
          state: "PA",
          governingBody: "ncaa",
          division: "II",
          subdivision: null,
          conference: null,
          programStatus: "active",
          verificationStatus: "verified",
          lastVerifiedAt: "2025-09-25",
        },
      ],
    };
    expect(parseSearchableFootballUniverse(payload)).toEqual({
      ok: false,
      error: "duplicate football source identity: ncaa|football:one",
    });
  });

  it("keeps multiple branded teams at one canonical institution independently searchable", async () => {
    const store = createMemoryCollegeUniverseStore();
    const institution = await store.upsertInstitution({
      ipedsUnitid: "498562",
      scorecardId: "498562",
      officialName: "Commonwealth University of Pennsylvania",
      city: "Bloomsburg",
      state: "PA",
    });
    const payload = {
      schemaVersion: 1,
      releaseVersion: "test",
      generatedAt: "2026-09-03T00:00:00.000Z",
      sources: [
        {
          provider: "ncaa",
          url: "https://example.edu/ncaa.xlsx",
          season: "2025-26",
          rows: 2,
        },
      ],
      programs: [
        {
          programName: "Bloomsburg University of Pennsylvania",
          sourceProvider: "ncaa",
          sourceProgramKey: "football:bloomsburg",
          ipedsUnitid: "498562",
          state: "PA",
          governingBody: "ncaa",
          division: "II",
          subdivision: null,
          conference: "PSAC",
          programStatus: "active",
          verificationStatus: "verified",
          lastVerifiedAt: "2025-09-25",
        },
        {
          programName: "Lock Haven University of Pennsylvania",
          sourceProvider: "ncaa",
          sourceProgramKey: "football:lock-haven",
          ipedsUnitid: "498562",
          state: "PA",
          governingBody: "ncaa",
          division: "II",
          subdivision: null,
          conference: "PSAC",
          programStatus: "active",
          verificationStatus: "verified",
          lastVerifiedAt: "2025-09-25",
        },
      ],
    };
    const result = await ingestSearchableFootballUniverse(store, payload);
    expect(result).toMatchObject({ imported: 2, mapped: 2, created: 2, unresolved: 0 });
    expect(await store.listPrograms({ institutionId: institution.record.id })).toHaveLength(2);

    const bloomsburg = await searchCollegesPage(
      store,
      { sport: "football", query: "Bloomsburg" },
      { page: 1, pageSize: 25 },
    );
    const lockHaven = await searchCollegesPage(
      store,
      { sport: "football", query: "Lock Haven" },
      { page: 1, pageSize: 25 },
    );
    expect(bloomsburg.results.map((row) => row.programName)).toEqual([
      "Bloomsburg University of Pennsylvania",
    ]);
    expect(lockHaven.results.map((row) => row.programName)).toEqual([
      "Lock Haven University of Pennsylvania",
    ]);
    expect(bloomsburg.results[0]?.programPublicKey).not.toBe(
      lockHaven.results[0]?.programPublicKey,
    );

    const storedPrograms = await store.listPrograms({
      institutionId: institution.record.id,
      sport: "football",
      publishedOnly: true,
    });
    const catalog = storedPrograms.map((program) =>
      athleticProgramToOpportunity(program, institution.record),
    );
    expect(catalog.map((row) => row.organizationName).sort()).toEqual([
      "Bloomsburg University of Pennsylvania",
      "Lock Haven University of Pennsylvania",
    ]);
  });

  it("keeps NCAA and EADA as two source records on one Ferris program", async () => {
    const store = createMemoryCollegeUniverseStore();
    await store.upsertInstitution({
      ipedsUnitid: "169910",
      officialName: "Ferris State University",
      city: "Big Rapids",
      state: "MI",
    });
    const payload = overlayPayload();
    const first = await ingestSearchableFootballUniverse(store, payload);
    expect(first.unresolvedSourceRecords).toBe(0);
    expect(first.sourceRecordsImported).toBe(2);
    expect(first.created).toBe(1);
    const programs = await store.listPrograms({ sport: "football", publishedOnly: true });
    expect(programs).toHaveLength(1);
    expect(programs[0]?.sourceProvider).toBe("ncaa");
    expect(programs[0]?.governingBody).toBe("ncaa");
    expect(programs[0]?.division).toBe("II");
    const mappings = await store.listProgramSources({ programId: programs[0]?.id });
    expect(mappings).toHaveLength(2);
    expect(mappings.map((row) => row.sourceProvider).sort()).toEqual(["eada", "ncaa"]);

    const second = await ingestSearchableFootballUniverse(store, payload);
    expect(second.created).toBe(0);
    expect(await store.listPrograms({ sport: "football", publishedOnly: true })).toHaveLength(1);
    expect(await store.listProgramSources()).toHaveLength(2);

    const search = await searchCollegesPage(
      store,
      { sport: "football", query: "Ferris State" },
      { page: 1, pageSize: 25 },
    );
    expect(search.results).toHaveLength(1);
    expect(search.results[0]?.division).toBe("II");
    const institutions = await store.listInstitutions();
    const catalog = programs.map((program) =>
      athleticProgramToOpportunity(program, institutions[0]!),
    );
    expect(catalog).toHaveLength(1);
    const detail = await getPublicInstitutionDetail(store, search.results[0]!.publicKey);
    expect(detail?.programs[0]?.sources?.map((row) => row.provider).sort()).toEqual(["eada", "ncaa"]);
    expect(detail?.programs[0]?.sources?.some((row) => row.role === "supporting" && row.provider === "eada")).toBe(true);
  });

  it("does not let EADA overwrite NCAA classification when EADA arrives first", async () => {
    const store = createMemoryCollegeUniverseStore();
    await store.upsertInstitution({
      ipedsUnitid: "133951",
      officialName: "Florida International University",
      city: "Miami",
      state: "FL",
    });
    const eadaFirst = overlayPayload({
      name: "Florida International University",
      ipeds: "133951",
      ncaaDivision: "I",
      ncaaSubdivision: "FBS",
      reverse: true,
    });
    await ingestSearchableFootballUniverse(store, eadaFirst);
    const programs = await store.listPrograms({ sport: "football" });
    expect(programs).toHaveLength(1);
    expect(programs[0]?.sourceProvider).toBe("ncaa");
    expect(programs[0]?.governingBody).toBe("ncaa");
    expect(programs[0]?.division).toBe("I");
    expect(programs[0]?.subdivision).toBe("FBS");
  });

  it("preserves Azusa Pacific dated returning correction", async () => {
    const store = createMemoryCollegeUniverseStore();
    await store.upsertInstitution({
      ipedsUnitid: "109785",
      officialName: "Azusa Pacific University",
      city: "Azusa",
      state: "CA",
    });
    const parsed = parseSearchableFootballUniverse(fixture());
    if (!parsed.ok) throw new Error(parsed.error);
    const azusa = parsed.snapshot.programs.filter(
      (row) => row.programName === "Azusa Pacific University",
    );
    await ingestSearchableFootballUniverse(store, {
      ...parsed.snapshot,
      programs: azusa,
    });
    const programs = await store.listPrograms({ sport: "football" });
    expect(programs).toHaveLength(1);
    expect(programs[0]?.programStatus).toBe("returning");
    expect(programs[0]?.sourceProvider).toBe("reviewed_official_sample");
  });

  it("retains all 899 snapshot identities without duplicating overlay programs", async () => {
    const store = createMemoryCollegeUniverseStore();
    const parsed = parseSearchableFootballUniverse(fixture());
    if (!parsed.ok) throw new Error(parsed.error);
    const canonicalNames: Record<string, string> = {
      "498562": "Commonwealth University of Pennsylvania",
      "498571": "Pennsylvania Western University",
      "231165": "Vermont State University",
    };
    const seen = new Set<string>();
    for (const row of parsed.snapshot.programs) {
      if (seen.has(row.ipedsUnitid)) continue;
      seen.add(row.ipedsUnitid);
      await store.upsertInstitution({
        ipedsUnitid: row.ipedsUnitid,
        officialName: canonicalNames[row.ipedsUnitid] ?? row.programName,
        city: "City",
        state: row.state,
      });
    }
    const first = await ingestSearchableFootballUniverse(store, parsed.snapshot);
    expect(first.unresolvedSourceRecords).toBe(0);
    expect(first.missingSourceIdentities).toBe(0);
    expect(first.sourceRecordsImported).toBe(899);
    const mappings = await store.listProgramSources();
    expect(mappings).toHaveLength(899);
    const programs = await store.listPrograms({ sport: "football", publishedOnly: true });
    expect(programs.length).toBe(first.distinctCanonicalPrograms);
    expect(programs.length).toBeLessThan(899);
    for (const name of [
      "Ferris State University",
      "Florida International University",
      "Johns Hopkins University",
      "Presbyterian College",
      "University of Wisconsin-Stout",
      "Waynesburg University",
    ]) {
      const matches = programs.filter((row) => row.programName === name);
      expect(matches).toHaveLength(1);
      expect(matches[0]?.sourceProvider).toBe("ncaa");
      expect(matches[0]?.governingBody).toBe("ncaa");
      expect(await store.listProgramSources({ programId: matches[0]!.id })).toHaveLength(2);
      const search = await searchCollegesPage(
        store,
        { sport: "football", query: name },
        { page: 1, pageSize: 25 },
      );
      expect(search.results.filter((row) => row.programName === name)).toHaveLength(1);
    }

    const commonwealth = await searchCollegesPage(
      store,
      { sport: "football", query: "Commonwealth University of Pennsylvania" },
      { page: 1, pageSize: 25 },
    );
    expect(commonwealth.results.map((row) => row.programName).sort()).toEqual([
      "Bloomsburg University of Pennsylvania",
      "Lock Haven University of Pennsylvania",
    ]);
    const pennWest = await searchCollegesPage(
      store,
      { sport: "football", query: "Pennsylvania Western University" },
      { page: 1, pageSize: 25 },
    );
    expect(pennWest.results.map((row) => row.programName).sort()).toEqual([
      "Pennsylvania Western University, California",
      "Pennsylvania Western University, Clarion",
      "Pennsylvania Western University, Edinboro",
    ]);

    const second = await ingestSearchableFootballUniverse(store, parsed.snapshot);
    expect(second.created).toBe(0);
    expect(await store.listPrograms({ sport: "football", publishedOnly: true })).toHaveLength(
      programs.length,
    );
    expect(await store.listProgramSources()).toHaveLength(899);
  });
});
