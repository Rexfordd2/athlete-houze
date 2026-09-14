import { beforeEach, describe, expect, it } from "vitest";
import { getPublicInstitutionDetail, searchCollegesPage } from "./search";
import {
  createMemoryCollegeUniverseStore,
  resetMemoryCollegeUniverseStoreForTests,
} from "./store-memory";

beforeEach(() => {
  resetMemoryCollegeUniverseStoreForTests();
});

async function seedProgram(options?: {
  verificationStatus?: string;
  rosterPageUrl?: string | null;
  staffPageUrl?: string | null;
  schedulePageUrl?: string | null;
}) {
  const store = createMemoryCollegeUniverseStore();
  const institution = await store.upsertInstitution({
    officialName: "Example State University",
    city: "Example",
    state: "TX",
    officialWebsite: "https://example.edu",
    admissionsUrl: "https://example.edu/admissions",
    financialAidUrl: "javascript:void(0)",
    academicProgramUrl: "https://example.edu/academics",
  });
  await store.upsertProgram({
    institutionId: institution.record.id,
    officialName: "Example State University",
    programName: "Example State Football",
    sport: "football",
    governingBody: "ncaa",
    division: "I",
    subdivision: "FBS",
    conference: "Example",
    programStatus: "active",
    verificationStatus: options?.verificationStatus ?? "verified",
    lastVerifiedAt: "2026-07-01T00:00:00.000Z",
    officialAthleticsUrl: "https://athletics.example.edu",
    sportPageUrl: "https://athletics.example.edu/sports/football",
    staffPageUrl: options?.staffPageUrl === undefined
      ? "https://athletics.example.edu/sports/football/coaches"
      : options.staffPageUrl,
    rosterPageUrl:
      options?.rosterPageUrl === undefined
        ? "https://athletics.example.edu/sports/football/roster"
        : options.rosterPageUrl,
    schedulePageUrl:
      options?.schedulePageUrl === undefined
        ? "https://athletics.example.edu/sports/football/schedule"
        : options.schedulePageUrl,
    recruitingQuestionnaireUrl: "https://athletics.example.edu/questionnaire",
  });
  return { store, publicKey: institution.record.publicKey };
}

describe("search and detail program link payloads", () => {
  it("carries sanitized program URLs on search cards", async () => {
    const { store } = await seedProgram();
    const page = await searchCollegesPage(store, { sport: "football" });
    const card = page.results[0];
    expect(card?.programLinks.map((row) => row.key)).toEqual([
      "school",
      "athletics",
      "football",
      "roster",
      "coaches",
      "schedule",
      "questionnaire",
    ]);
    expect(card?.programLinks.every((row) => row.href.startsWith("https://"))).toBe(true);
    expect(card?.programLinks.every((row) => row.verificationState === "verified")).toBe(
      true,
    );
  });

  it("carries stored URLs on institution detail and omits unsafe or missing ones", async () => {
    const { store, publicKey } = await seedProgram({
      staffPageUrl: null,
      schedulePageUrl: "javascript:alert(1)",
    });
    const detail = await getPublicInstitutionDetail(store, publicKey);
    expect(detail).not.toBeNull();
    const football = detail?.programs.find((row) => row.sport === "football");
    expect(football?.links.map((row) => row.key)).toEqual([
      "school",
      "athletics",
      "football",
      "roster",
      "questionnaire",
      "admissions",
      "academic_program",
    ]);
    expect(football?.staffPageUrl).toBeNull();
    expect(football?.schedulePageUrl).toBeNull();
    expect(detail?.financialAidUrl).toBeNull();
    expect(football?.links.some((row) => row.key === "coaches")).toBe(false);
    expect(football?.links.some((row) => row.href.startsWith("javascript:"))).toBe(false);
  });

  it("keeps an unverified stored URL clickable", async () => {
    const { store } = await seedProgram({ verificationStatus: "unverified" });
    const page = await searchCollegesPage(store, { sport: "football" });
    const roster = page.results[0]?.programLinks.find((row) => row.key === "roster");
    expect(roster?.href).toContain("/roster");
    expect(roster?.verificationState).toBe("unverified");
  });

  it("does not invent guessed roster or coaches paths", async () => {
    const store = createMemoryCollegeUniverseStore();
    const institution = await store.upsertInstitution({
      officialName: "Guessless College",
      city: "Test",
      state: "OH",
      officialWebsite: "https://guessless.edu",
    });
    await store.upsertProgram({
      institutionId: institution.record.id,
      officialName: "Guessless College",
      sport: "football",
      governingBody: "ncaa",
      division: "III",
      programStatus: "active",
      verificationStatus: "verified",
      officialAthleticsUrl: "https://athletics.guessless.edu",
    });
    const page = await searchCollegesPage(store, { sport: "football" });
    const keys = page.results[0]?.programLinks.map((row) => row.key) ?? [];
    expect(keys).toEqual(["school", "athletics"]);
    expect(
      page.results[0]?.programLinks.some((row) => /\/roster|\/coaches/i.test(row.href)),
    ).toBe(false);
  });
});
