import { beforeEach, describe, expect, it } from "vitest";
import { normalizeInstitutionName } from "./identity";
import { evaluateCollegeReadiness } from "./readiness";
import { recordBlockedAssociationSources } from "./ingest-bulk";
import type { CollegeInstitutionRecord } from "./types";
import {
  createMemoryCollegeUniverseStore,
  resetMemoryCollegeUniverseStoreForTests,
} from "./store-memory";
import {
  ingestPublicMembershipDirectory,
  matchPublicMembershipInstitution,
  njcaaDirectoryIsUnparsedShell,
  parseCccaaDirectoryText,
  parseNaiaInstitutionDirectory,
  parseNcaaMemberList,
  reorderDirectoryName,
  stripTrailingStateDisambiguator,
  type PublicMembershipRow,
} from "./public-membership";

function currentInstitution(officialName: string, state: string): CollegeInstitutionRecord {
  return {
    id: `${officialName}-${state}`,
    publicKey: `${officialName}-${state}`,
    ipedsUnitid: null,
    scorecardId: null,
    opeid: null,
    federalSchoolCode: null,
    officialName,
    normalizedName: normalizeInstitutionName(officialName),
    institutionType: null,
    ownershipControl: null,
    degreeLevels: [],
    accreditationStatus: null,
    city: null,
    state,
    zipCode: null,
    country: "US",
    latitude: null,
    longitude: null,
    officialWebsite: null,
    admissionsUrl: null,
    financialAidUrl: null,
    academicProgramUrl: null,
    institutionStatus: "current",
    studentPopulation: null,
    campusEnvironment: null,
    predominantDegree: null,
    avgNetPrice: null,
    completionRate: null,
    retentionRate: null,
    intendedMajors: [],
    legacySchoolId: null,
    isPublished: true,
    lastVerifiedAt: null,
  };
}

function membershipRow(officialName: string, state: string): PublicMembershipRow {
  return {
    officialName,
    state,
    city: "Directory City",
    governingBody: "ncaa",
    division: "II",
    subdivision: null,
    conference: null,
    membershipStatus: "active",
    provisionalOrReclassifying: false,
    source: "ncaa",
  };
}

describe("public membership parsers", () => {
  it("keeps active NCAA members and skips inactive rows", () => {
    const parsed = parseNcaaMemberList([
      {
        nameOfficial: "Abilene Christian University",
        deactive: "N",
        divisionRoman: "I",
        conferenceName: "United Athletic Conference ",
        provisionalMember: false,
        academicYear: 2027,
        memberOrgAddress: { state: "TX", city: null },
      },
      {
        nameOfficial: "Closed Example",
        deactive: "Y",
        divisionRoman: "II",
        memberOrgAddress: { state: "TX" },
      },
      {
        nameOfficial: "Provisional College",
        deactive: "N",
        divisionRoman: "III",
        provisionalMember: true,
        reclassYear: 2027,
        memberOrgAddress: { state: "OH" },
      },
    ]);
    expect(parsed.releaseVersion).toBe("2027");
    expect(parsed.rejected).toBe(1);
    expect(parsed.rows.map((row) => row.officialName)).toEqual([
      "Abilene Christian University",
      "Provisional College",
    ]);
    expect(parsed.rows[1]).toMatchObject({
      membershipStatus: "provisional",
      provisionalOrReclassifying: true,
      subdivision: null,
      division: "III",
    });
  });

  it("parses NAIA directory lines, including inverted names", () => {
    const parsed = parseNaiaInstitutionDirectory(`
NATIONAL ASSOCIATION OF INTERCOLLEGIATE ATHLETICS  2026-2027 MEMBER INSTITUTIONS
Total Schools (233)
Abraham Baldwin Agricultural College – GA SSAC
Idaho, The College of – ID  Cascade
Texas A&M University - San Antonio – TX  Red River
Victoria, University of - BC CAC
`);
    expect(parsed.rows).toHaveLength(4);
    expect(parsed.rows[0]).toMatchObject({
      officialName: "Abraham Baldwin Agricultural College",
      state: "GA",
      conference: "SSAC",
      governingBody: "naia",
    });
    expect(reorderDirectoryName(parsed.rows[1]!.officialName)).toBe("The College of Idaho");
    expect(parsed.rows[2]).toMatchObject({
      officialName: "Texas A&M University - San Antonio",
      state: "TX",
      conference: "Red River",
    });
    expect(reorderDirectoryName("Canyons, College of the")).toBe("College of the Canyons");
  });

  it("reads 3C2A college names from the directory contents and skips conferences", () => {
    const parsed = parseCccaaDirectoryText(`
Overview  . . . . . . 3
Northern California Football Conference (NCFC)  . . . . . . 19
Wrestling Alliance  . . . . . . 25
Allan Hancock  . . . . . . 26
American River  . . . . . . 27
Columbia  . . . . . . 42
`);
    expect(parsed.rows.map((row) => row.officialName)).toEqual([
      "Allan Hancock",
      "American River",
      "Columbia",
    ]);
    expect(parsed.rows.every((row) => row.state === "CA" && row.governingBody === "cccaa")).toBe(
      true,
    );
  });

  it("matches a trailing state disambiguator only to that state's exact institution", () => {
    expect(stripTrailingStateDisambiguator("Albany State University (Georgia)", "GA")).toBe(
      "Albany State University",
    );
    expect(stripTrailingStateDisambiguator("Columbia College (Chicago)", "IL")).toBeNull();
    const institutions = [
      currentInstitution("Anderson University", "IN"),
      currentInstitution("Anderson University", "SC"),
      currentInstitution("University of Akron Main Campus", "OH"),
      currentInstitution("University of Akron Wayne College", "OH"),
    ];
    expect(
      matchPublicMembershipInstitution(
        membershipRow("Anderson University (Indiana)", "IN"),
        institutions,
        [],
      ),
    ).toMatchObject({ method: "state_disambiguator", institution: { state: "IN" } });
    expect(
      matchPublicMembershipInstitution(
        membershipRow("Anderson University (South Carolina)", "SC"),
        institutions,
        [],
      )?.institution.state,
    ).toBe("SC");
    expect(
      matchPublicMembershipInstitution(membershipRow("University of Akron", "OH"), institutions, []),
    ).toBeNull();
    const duplicate = [
      currentInstitution("Anderson University", "IN"),
      { ...currentInstitution("Anderson University", "IN"), id: "anderson-in-2", publicKey: "anderson-in-2" },
    ];
    expect(
      matchPublicMembershipInstitution(
        membershipRow("Anderson University (Indiana)", "IN"),
        duplicate,
        [],
      ),
    ).toBeNull();
  });

  it("treats the NJCAA directory shell as unparsed", () => {
    expect(
      njcaaDirectoryIsUnparsedShell(
        '<html><body><div id="root"></div><script src="/assets/index.js"></script></body></html>',
      ),
    ).toBe(true);
    expect(
      njcaaDirectoryIsUnparsedShell(
        "<table><tr><td>Member college</td></tr><tr></tr><tr></tr><tr></tr><tr></tr><tr></tr></table>",
      ),
    ).toBe(false);
  });
});

describe("public membership ingestion", () => {
  beforeEach(() => {
    resetMemoryCollegeUniverseStoreForTests();
  });

  it("stores memberships on existing institutions and does not create football programs", async () => {
    const store = createMemoryCollegeUniverseStore();
    const programWrites: string[] = [];
    const original = store.upsertProgram.bind(store);
    store.upsertProgram = async (input) => {
      programWrites.push(input.programName ?? input.sport ?? "program");
      return original(input);
    };
    await store.upsertInstitution({ officialName: "Abilene Christian University", state: "TX" });
    await store.upsertInstitution({ officialName: "The College of Idaho", state: "ID" });
    await store.upsertInstitution({ officialName: "Allan Hancock College", state: "CA" });
    await store.upsertInstitution({ officialName: "Columbia College", state: "CA" });
    await store.upsertInstitution({ officialName: "Columbia University", state: "CA" });
    await store.upsertProgram({
      institutionId: (await store.listInstitutions())[0]!.id,
      sport: "football",
      programName: "Football",
      governingBody: "ncaa",
      verificationStatus: "source_reported",
    });
    await store.insertException({
      exceptionKind: "governing_body_source_blocked",
      title: "ncaa membership directory was not parsed",
      provider: "ncaa",
    });
    await store.insertException({
      exceptionKind: "governing_body_source_blocked",
      title: "njcaa membership directory was not parsed",
      provider: "njcaa",
    });

    const ncaa = parseNcaaMemberList([
      {
        nameOfficial: "Abilene Christian University",
        deactive: "N",
        divisionRoman: "I",
        conferenceName: "United Athletic Conference",
        academicYear: 2027,
        memberOrgAddress: { state: "TX" },
      },
    ]);
    const naia = parseNaiaInstitutionDirectory("Idaho, The College of – ID Cascade");
    const cccaa = parseCccaaDirectoryText(
      "Allan Hancock  . . . . 26\nColumbia  . . . . 42\n",
    );
    const applied = await ingestPublicMembershipDirectory(store, {
      provider: "ncaa",
      releaseVersion: ncaa.releaseVersion ?? "2027",
      sourceUrl: "https://web3.ncaa.org/directory/api/directory/memberList?type=12",
      rows: ncaa.rows,
      now: "2026-10-22T06:30:00.000Z",
    });
    expect(applied).toMatchObject({
      matched: 1,
      created: 1,
      unresolved: 0,
      footballProgramsCreated: 0,
      exceptionsResolved: 1,
      programsBefore: 1,
      programsAfter: 1,
    });
    const naiaResult = await ingestPublicMembershipDirectory(store, {
      provider: "naia",
      releaseVersion: "2026-2027",
      sourceUrl: "https://www.naia.org/wp-content/uploads/2026/07/2026-2027_NAIA_Institutions.pdf",
      rows: naia.rows,
    });
    expect(naiaResult.matched).toBe(1);
    expect(
      matchPublicMembershipInstitution(
        naia.rows[0]!,
        await store.listInstitutions(),
        await store.listAliases(),
      )?.method,
    ).toBe("reordered_name");
    const cccaaResult = await ingestPublicMembershipDirectory(store, {
      provider: "cccaa",
      releaseVersion: "2026-27",
      sourceUrl: "https://3c2asports.org/about/directory",
      rows: cccaa.rows,
    });
    expect(cccaaResult.matched).toBe(1);
    expect(cccaaResult.unresolvedSample[0]).toMatch(/Columbia/);
    expect(programWrites).toEqual(["Football"]);
    expect(await store.listPrograms()).toHaveLength(1);
    expect(await store.listMemberships()).toHaveLength(3);
    const exceptions = await store.listExceptions();
    expect(exceptions.find((row) => row.provider === "ncaa")?.status).toBe("resolved");
    expect(exceptions.find((row) => row.provider === "njcaa")?.status).toBe("open");
    const manifests = await store.listCoverageManifests();
    expect(manifests.find((row) => row.datasetName === "ncaa-membership")?.summary).toMatchObject({
      scope: "membership",
      footballProgramsCreated: 0,
    });

    const ready = evaluateCollegeReadiness({
      manifests: [
        ...manifests,
        {
          id: "sponsor",
          provider: "ncaa",
          datasetName: "projected-sports-sponsorship",
          releaseVersion: "2025-26",
          sourceUrl: "https://example.edu/sponsorship",
          sourceRole: "official_bulk",
          checksum: null,
          importedRowCount: 665,
          canonicalMatches: 665,
          createdRecords: 665,
          updatedRecords: 0,
          unchangedRecords: 0,
          rejectedRecords: 0,
          unresolvedRecords: 0,
          startedAt: null,
          finishedAt: "2026-09-03T00:00:00.000Z",
          importerVersion: "test",
          status: "completed",
          summary: {},
        },
        {
          id: "njcaa",
          provider: "njcaa",
          datasetName: "njcaa-directory",
          releaseVersion: "public-unparsed",
          sourceUrl: "https://www.njcaa.org/member_colleges/directory/members",
          sourceRole: "official_directory",
          checksum: null,
          importedRowCount: 0,
          canonicalMatches: 0,
          createdRecords: 0,
          updatedRecords: 0,
          unchangedRecords: 0,
          rejectedRecords: 0,
          unresolvedRecords: 1,
          startedAt: null,
          finishedAt: "2026-10-22T00:00:00.000Z",
          importerVersion: "test",
          status: "public_unparsed",
          summary: {},
        },
      ],
      canonicalInstitutionTotal: 6622,
      duplicateUnitids: 0,
      sourceRowsAccounted: true,
      footballAttachedOrQueued: true,
      candidatePoolCollapsed: false,
      footballDuplicates: 0,
      sampleOnly: false,
      unresolvedProgramExceptions: 1,
    });
    expect(ready.footballUniverseReady).toBe(false);
  });

  it("does not insert a second governing-body exception for the same provider", async () => {
    const store = createMemoryCollegeUniverseStore();
    const sources = [
      {
        provider: "njcaa",
        sourceUrl: "https://www.njcaa.org/member_colleges/directory/members",
        reason: "The directory is a JavaScript shell.",
      },
    ];
    await recordBlockedAssociationSources(store, sources);
    await recordBlockedAssociationSources(store, sources);
    const rows = await store.listExceptions();
    expect(rows.filter((row) => row.exceptionKind === "governing_body_source_blocked")).toHaveLength(
      1,
    );
  });
});
