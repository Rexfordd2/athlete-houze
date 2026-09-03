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
import { searchCollegesPage } from "./search";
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
});
