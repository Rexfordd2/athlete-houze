import { beforeEach, describe, expect, it } from "vitest";
import { getPublicInstitutionDetail, searchCollegesPage } from "./search";
import {
  createMemoryCollegeUniverseStore,
  resetMemoryCollegeUniverseStoreForTests,
} from "./store-memory";

beforeEach(() => {
  resetMemoryCollegeUniverseStoreForTests();
});

const DIRECTORY_FIXTURES = [
  {
    name: "FBS Example",
    division: "I",
    subdivision: "FBS",
    governingBody: "ncaa" as const,
    officialWebsite: "https://fbs.example.edu",
    rosterPageUrl: "https://fbs.example.edu/football/roster",
  },
  {
    name: "FCS Example",
    division: "I",
    subdivision: "FCS",
    governingBody: "ncaa" as const,
    officialWebsite: "https://fcs.example.edu",
    rosterPageUrl: null,
  },
  {
    name: "DII Example",
    division: "II",
    subdivision: null,
    governingBody: "ncaa" as const,
    officialWebsite: "https://d2.example.edu",
    rosterPageUrl: "https://d2.example.edu/sports/football/roster",
  },
  {
    name: "DIII Example",
    division: "III",
    subdivision: null,
    governingBody: "ncaa" as const,
    officialWebsite: "https://d3.example.edu",
    rosterPageUrl: null,
  },
  {
    name: "NAIA Example",
    division: null,
    subdivision: null,
    governingBody: "naia" as const,
    officialWebsite: "https://naia.example.edu",
    rosterPageUrl: "https://naia.example.edu/football/roster",
  },
  {
    name: "NJCAA Example",
    division: null,
    subdivision: null,
    governingBody: "njcaa" as const,
    officialWebsite: "https://njcaa.example.edu",
    rosterPageUrl: null,
  },
  {
    name: "3C2A Example",
    division: null,
    subdivision: null,
    governingBody: "cccaa" as const,
    officialWebsite: "https://ccc.example.edu",
    rosterPageUrl: "https://ccc.example.edu/sports/football/roster",
  },
] as const;

describe("directory stored-link acceptance", () => {
  it("exposes only stored URLs across representative football jurisdictions", async () => {
    const store = createMemoryCollegeUniverseStore();
    for (const fixture of DIRECTORY_FIXTURES) {
      const institution = await store.upsertInstitution({
        officialName: fixture.name,
        city: "Sample",
        state: "TX",
        officialWebsite: fixture.officialWebsite,
      });
      await store.upsertProgram({
        institutionId: institution.record.id,
        officialName: fixture.name,
        sport: "football",
        governingBody: fixture.governingBody,
        division: fixture.division,
        subdivision: fixture.subdivision,
        programStatus: "active",
        verificationStatus: "verified",
        rosterPageUrl: fixture.rosterPageUrl,
      });
    }

    const page = await searchCollegesPage(store, { sport: "football" }, { pageSize: 50 });
    expect(page.results).toHaveLength(DIRECTORY_FIXTURES.length);

    for (const fixture of DIRECTORY_FIXTURES) {
      const card = page.results.find((row) => row.officialName === fixture.name);
      expect(card).toBeDefined();
      const school = card?.programLinks.find((row) => row.key === "school");
      expect(school?.href).toBe(fixture.officialWebsite + "/");
      const roster = card?.programLinks.find((row) => row.key === "roster");
      if (fixture.rosterPageUrl) {
        expect(roster?.href).toBe(fixture.rosterPageUrl);
      } else {
        expect(roster).toBeUndefined();
        expect(card?.programLinks.some((row) => row.href.includes("/roster"))).toBe(false);
      }
      const detail = await getPublicInstitutionDetail(store, card!.publicKey);
      const football = detail?.programs.find((row) => row.sport === "football");
      expect(football?.division ?? null).toBe(fixture.division);
      expect(football?.governingBody).toBe(fixture.governingBody);
    }
  });
});
