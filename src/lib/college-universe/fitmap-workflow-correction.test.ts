import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { evaluateCollegeReadiness } from "./readiness";
import { authenticatedWorkflowReadyFromEnvironment } from "./coverage";
import {
  OFFICIAL_FOOTBALL_TOTALS,
  assertOfficialCoverageDidNotCollapse,
  officialCoverageExpectation,
} from "./official-football-totals";
import { stratifiedSelectTop25 } from "./stratified-top25";
import { buildPublicPreview } from "@/lib/recruiting-board/public-preview-match";
import { parseFootballSponsorshipSnapshot, ingestFootballSponsorshipSnapshot } from "./football-sponsorship-snapshot";
import { formatDivisionLabel } from "./division-label";
import { dedupeCampuses } from "./campus-dedupe";
import { BROWSE_SEARCH_INDEXES, BROWSE_SEARCH_SQL_CONTRACT, browseSearchSqlUsesIndexes } from "./search-sql";
import { persistGpaBandValue, resolveGpaReviewDisplay } from "@/lib/progressive-profile/intake-extras";
import { operatorSourceModeForBuild, userFacingSourceCopy } from "@/lib/recruiting-board/source-mode";
import { createMemoryCollegeUniverseStore, resetMemoryCollegeUniverseStoreForTests } from "./store-memory";
import { searchCollegesPage } from "./search";
import type { FootballOpportunityPreview } from "@/lib/athlete-houze/football-opportunity-graph";

function fake(name: string, state: string, divisionLabel: string, id = name): FootballOpportunityPreview {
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
    divisionLabel,
    state,
    conference: "Test",
  };
}

describe("college readiness semantics", () => {
  it("blocked governing-body sources never make footballUniverseReady true", () => {
    const ready = evaluateCollegeReadiness({
      manifests: [
        {
          id: "1",
          provider: "ncaa",
          datasetName: "dir",
          releaseVersion: "blocked",
          sourceUrl: "https://www.ncaa.org/about-us/membership-directory/",
          sourceRole: "official_directory",
          checksum: null,
          importedRowCount: 0,
          canonicalMatches: 0,
          createdRecords: 0,
          updatedRecords: 0,
          unchangedRecords: 0,
          rejectedRecords: 0,
          unresolvedRecords: 0,
          startedAt: null,
          finishedAt: null,
          importerVersion: "test",
          status: "blocked",
          summary: {},
        },
        {
          id: "2",
          provider: "naia",
          datasetName: "dir",
          releaseVersion: "blocked",
          sourceUrl: "https://www.naia.org/",
          sourceRole: "official_directory",
          checksum: null,
          importedRowCount: 0,
          canonicalMatches: 0,
          createdRecords: 0,
          updatedRecords: 0,
          unchangedRecords: 0,
          rejectedRecords: 0,
          unresolvedRecords: 0,
          startedAt: null,
          finishedAt: null,
          importerVersion: "test",
          status: "blocked",
          summary: {},
        },
        {
          id: "3",
          provider: "njcaa",
          datasetName: "dir",
          releaseVersion: "blocked",
          sourceUrl: "https://www.njcaa.org/",
          sourceRole: "official_directory",
          checksum: null,
          importedRowCount: 0,
          canonicalMatches: 0,
          createdRecords: 0,
          updatedRecords: 0,
          unchangedRecords: 0,
          rejectedRecords: 0,
          unresolvedRecords: 0,
          startedAt: null,
          finishedAt: null,
          importerVersion: "test",
          status: "blocked",
          summary: {},
        },
        {
          id: "4",
          provider: "cccaa",
          datasetName: "dir",
          releaseVersion: "blocked",
          sourceUrl: "https://www.cccaasports.org/",
          sourceRole: "official_directory",
          checksum: null,
          importedRowCount: 0,
          canonicalMatches: 0,
          createdRecords: 0,
          updatedRecords: 0,
          unchangedRecords: 0,
          rejectedRecords: 0,
          unresolvedRecords: 0,
          startedAt: null,
          finishedAt: null,
          importerVersion: "test",
          status: "blocked",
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
      unresolvedProgramExceptions: 49,
    });
    expect(ready.institutionUniverseReady).toBe(true);
    expect(ready.athleticsCoverageReady).toBe(false);
    expect(ready.footballUniverseStatus).toBe("blocked");
    expect(ready.footballUniverseReady).toBe(false);
    expect(ready.reconciliationReady).toBe(false);
    expect(ready.authenticatedWorkflowReady).toBe(false);
  });

  it("treats a public unparsed association feed as incomplete ingestion", () => {
    const manifest = (
      provider: string,
      status: string,
      datasetName = "dir",
    ) => ({
      id: `${provider}-${status}`,
      provider,
      datasetName,
      releaseVersion: "v",
      sourceUrl: "https://example.edu",
      sourceRole: "official_directory" as const,
      checksum: null,
      importedRowCount: 0,
      canonicalMatches: 0,
      createdRecords: 0,
      updatedRecords: 0,
      unchangedRecords: 0,
      rejectedRecords: 0,
      unresolvedRecords: 0,
      startedAt: null,
      finishedAt: "2026-10-22T00:00:00.000Z",
      importerVersion: "test",
      status,
      summary: {},
    });
    const ready = evaluateCollegeReadiness({
      manifests: [
        manifest("ncaa", "completed", "projected-sports-sponsorship"),
        manifest("naia", "public_unparsed"),
        manifest("njcaa", "public_unparsed"),
        manifest("cccaa", "public_unparsed"),
      ],
      canonicalInstitutionTotal: 6622,
      duplicateUnitids: 0,
      sourceRowsAccounted: true,
      footballAttachedOrQueued: true,
      candidatePoolCollapsed: false,
      footballDuplicates: 0,
      sampleOnly: false,
      unresolvedProgramExceptions: 4,
    });
    expect(ready.footballUniverseStatus).toBe("partial");
    expect(ready.footballUniverseReady).toBe(false);
    expect(ready.athleticsCoverageReady).toBe(false);
  });

  it("ignores a newer membership catalog when judging football readiness", () => {
    const manifest = (
      provider: string,
      status: string,
      datasetName: string,
      finishedAt: string,
      summary: Record<string, unknown> = {},
    ) => ({
      id: `${provider}-${datasetName}`,
      provider,
      datasetName,
      releaseVersion: "v",
      sourceUrl: "https://example.edu",
      sourceRole: "official_directory" as const,
      checksum: null,
      importedRowCount: 0,
      canonicalMatches: 0,
      createdRecords: 0,
      updatedRecords: 0,
      unchangedRecords: 0,
      rejectedRecords: 0,
      unresolvedRecords: 0,
      startedAt: null,
      finishedAt,
      importerVersion: "test",
      status,
      summary,
    });
    const ready = evaluateCollegeReadiness({
      manifests: [
        manifest("ncaa", "completed", "projected-sports-sponsorship", "2026-09-03T00:00:00.000Z"),
        manifest("ncaa", "membership_parsed", "ncaa-membership", "2026-10-22T00:00:00.000Z", {
          scope: "membership",
        }),
        manifest("naia", "public_unparsed", "naia-directory", "2026-10-22T00:00:00.000Z"),
        manifest("njcaa", "public_unparsed", "njcaa-directory", "2026-10-22T00:00:00.000Z"),
        manifest("cccaa", "public_unparsed", "cccaa-directory", "2026-10-22T00:00:00.000Z"),
      ],
      canonicalInstitutionTotal: 6622,
      duplicateUnitids: 0,
      sourceRowsAccounted: true,
      footballAttachedOrQueued: true,
      candidatePoolCollapsed: false,
      footballDuplicates: 0,
      sampleOnly: false,
      unresolvedProgramExceptions: 13,
    });
    expect(ready.footballUniverseStatus).toBe("partial");
    expect(ready.footballUniverseReady).toBe(false);
  });

  it("keeps authenticated workflow readiness fail-closed until QA approval", () => {
    expect(authenticatedWorkflowReadyFromEnvironment(undefined)).toBe(false);
    expect(authenticatedWorkflowReadyFromEnvironment("false")).toBe(false);
    expect(authenticatedWorkflowReadyFromEnvironment("TRUE")).toBe(true);
    expect(authenticatedWorkflowReadyFromEnvironment(" true ")).toBe(true);
  });

  it("stores versioned official totals instead of timeless hard-coded coverage", () => {
    const expectation = officialCoverageExpectation(OFFICIAL_FOOTBALL_TOTALS);
    expect(expectation.version).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(expectation.expectedWhenKnown).toBeNull();
    expect(expectation.blockedProviders).toEqual([]);
    expect(expectation.publicUnparsedProviders).toEqual(["naia", "njcaa", "cccaa"]);
    expect(expectation.completedProviders).toEqual(["ncaa"]);
    expect(() =>
      assertOfficialCoverageDidNotCollapse({
        candidatePoolSize: 216,
        expectedWhenKnown: null,
        explainedExceptionCount: 49,
      }),
    ).not.toThrow();
    expect(() =>
      assertOfficialCoverageDidNotCollapse({
        candidatePoolSize: 30,
        expectedWhenKnown: null,
        explainedExceptionCount: 0,
      }),
    ).toThrow(/collapsed/);
  });
});

describe("Top 25 stratified selection", () => {
  const catalog = [
    ...Array.from({ length: 20 }, (_, i) => fake(`Texas ${i}`, "TX", "NCAA Division I FBS", `tx-${i}`)),
    ...Array.from({ length: 12 }, (_, i) => fake(`California D2 ${i}`, "CA", "NCAA Division II", `ca-d2-${i}`)),
    ...Array.from({ length: 8 }, (_, i) => fake(`Georgia ${i}`, "GA", "NCAA Division I FCS", `ga-${i}`)),
    fake("Pomona-Pitzer", "CA", "NCAA Division III", "pomona"),
    fake("No football research college", "TX", "Unknown", "nofb"),
  ];

  it("A. TX, CA, and GA produce 25 programs across multiple states and levels", () => {
    const result = buildPublicPreview(
      {
        desiredLevels: ["college_fbs", "college_fcs", "college_d2", "college_d3"],
        statesRegions: ["TX", "CA", "GA"],
        footballType: "tackle",
      },
      catalog.filter((row) => row.divisionLabel !== "Unknown"),
    );
    expect(result.targets).toHaveLength(25);
    const states = new Set(result.targets.map((row) => row.locationLabel.slice(0, 2)));
    expect(states.has("TX")).toBe(true);
    expect(states.has("CA")).toBe(true);
    expect(states.has("GA")).toBe(true);
    expect(result.selectionExplanation?.stratified).toBe(true);
    expect(result.sourceMode).toBe("public_matcher");
  });

  it("B. California Division III only returns verified CA D-III football programs", () => {
    const result = buildPublicPreview(
      { desiredLevels: ["college_d3"], statesRegions: ["CA"], footballType: "tackle" },
      catalog,
    );
    expect(result.targets.every((row) => row.locationLabel.startsWith("CA"))).toBe(true);
    expect(result.targets.every((row) => row.divisionLabel.includes("III"))).toBe(true);
    expect(result.targets.some((row) => row.organizationName.includes("Texas"))).toBe(false);
  });

  it("C. two different athlete profiles produce different boards", () => {
    const a = buildPublicPreview(
      { desiredLevels: ["college_fbs"], statesRegions: ["TX"] },
      catalog,
    );
    const b = buildPublicPreview(
      { desiredLevels: ["college_d3"], statesRegions: ["CA"] },
      catalog,
    );
    expect(a.targets.map((row) => row.id).join(",")).not.toBe(b.targets.map((row) => row.id).join(","));
  });

  it("D. no eligible matches returns completed_empty guidance", () => {
    const result = buildPublicPreview(
      { desiredLevels: ["college_d3"], statesRegions: ["WY"], footballType: "tackle" },
      catalog,
    );
    expect(result.mode).toBe("empty");
    expect(result.sourceMode).toBe("completed_empty");
    expect(result.emptyRecoveryAction).toMatch(/states or competition levels/i);
  });

  it("E. programs without verified football never enter Top 25", () => {
    const result = buildPublicPreview(
      { desiredLevels: ["college_fbs"], statesRegions: ["TX"] },
      catalog,
    );
    expect(result.targets.some((row) => row.id === "nofb")).toBe(false);
  });

  it("does not force empty buckets during stratification", () => {
    const selected = stratifiedSelectTop25(
      [
        {
          row: fake("A", "TX", "NCAA Division I FBS", "a"),
          score: 90,
          matchedState: true,
          matchedLevel: true,
          levelKey: "college_fbs",
          stateKey: "TX",
        },
      ],
      { statesRegions: ["TX", "CA"], desiredLevels: ["college_fbs", "college_d3"] },
    );
    expect(selected.selected).toHaveLength(1);
  });
});

describe("GPA persistence", () => {
  it("keeps every GPA band on review and in the submitted value", () => {
    for (const band of ["below_2.5", "2.5_2.9", "3.0_3.4", "3.5_plus"]) {
      const stored = persistGpaBandValue(band);
      expect(stored).not.toBe("");
      expect(
        resolveGpaReviewDisplay({ academicGpaOptional: stored, gpaBand: band, gpaSeasonSkipped: false }),
      ).not.toBe("Not added");
    }
    expect(
      resolveGpaReviewDisplay({ academicGpaOptional: "", gpaBand: "3.5_plus", gpaSeasonSkipped: false }),
    ).toBe("3.5+");
    expect(
      resolveGpaReviewDisplay({ academicGpaOptional: "", gpaBand: null, gpaSeasonSkipped: true }),
    ).toBe("Skipped");
  });

  it("makes a blocked Continue action visible and accessible", () => {
    const source = readFileSync(
      path.join(
        process.cwd(),
        "src/components/recruiting-board/RecruitingIntakeForm.tsx",
      ),
      "utf8",
    );
    expect(source).toContain("<FieldError message={fieldErrors.academicGpaOptional} />");
    expect(source).toContain('role="alert"');
    expect(source).toContain("Please fix the highlighted field before continuing.");
  });
});

describe("research save persistence", () => {
  it("creates, remains, and removes an idempotent research save", async () => {
    resetMemoryCollegeUniverseStoreForTests();
    const store = createMemoryCollegeUniverseStore();
    await store.upsertInstitution({
      officialName: "Test University",
      state: "TX",
      ipedsUnitid: "999001",
      institutionStatus: "current",
    });
    const institution = (await store.listInstitutions())[0]!;
    const first = await store.saveResearch({
      ownerSubject: "user-a",
      institutionPublicKey: institution.publicKey,
      listKind: "shortlist",
    });
    const second = await store.saveResearch({
      ownerSubject: "user-a",
      institutionPublicKey: institution.publicKey,
      listKind: "shortlist",
    });
    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect((await store.listResearch("user-a")).some((row) => row.listKind === "shortlist")).toBe(true);
    expect(
      await store.deleteResearch({
        ownerSubject: "user-a",
        institutionPublicKey: institution.publicKey,
        listKind: "shortlist",
      }),
    ).toBe(true);
    expect(await store.listResearch("user-a")).toHaveLength(0);
  });
});

describe("browse UX helpers", () => {
  it("preserves FBS/FCS and consistent association labels", () => {
    expect(formatDivisionLabel({ governingBody: "ncaa", division: "I", subdivision: "FBS" })).toBe(
      "NCAA Division I FBS",
    );
    expect(formatDivisionLabel({ governingBody: "ncaa", division: "I", subdivision: "FCS" })).toBe(
      "NCAA Division I FCS",
    );
    expect(formatDivisionLabel({ governingBody: "cccaa", division: "CCCAA" })).toBe("3C2A");
  });

  it("deduplicates the main campus row", () => {
    const rows = dedupeCampuses(
      [
        { campusName: "Main", campusKind: "main", city: "Austin", state: "TX" },
        { campusName: "Main", campusKind: "main", city: "Austin", state: "TX" },
      ],
      "University of Texas",
    );
    expect(rows).toHaveLength(1);
  });

  it("SQL search contract requires LIMIT/OFFSET and index-backed columns", () => {
    expect(BROWSE_SEARCH_SQL_CONTRACT).toContain("limit");
    expect(BROWSE_SEARCH_SQL_CONTRACT).toContain("offset");
    expect(BROWSE_SEARCH_INDEXES).toContain("college_universe_institutions_name_idx");
    expect(
      browseSearchSqlUsesIndexes(
        "Index Scan using college_universe_institutions_name_idx on college_universe_institutions",
      ),
    ).toBe(true);
  });

  it("defaults Browse away from trade schools unless included", async () => {
    resetMemoryCollegeUniverseStoreForTests();
    const store = createMemoryCollegeUniverseStore();
    await store.upsertInstitution({
      officialName: "Trade School",
      state: "TX",
      ipedsUnitid: "1",
      institutionType: "less_than_two_year",
      institutionStatus: "current",
    });
    await store.upsertInstitution({
      officialName: "State University",
      state: "TX",
      ipedsUnitid: "2",
      institutionType: "four_year",
      institutionStatus: "current",
    });
    const hidden = await searchCollegesPage(store, { includeNonDegreeGranting: false }, { page: 1, pageSize: 25 });
    expect(hidden.results.some((row) => row.officialName === "Trade School")).toBe(false);
    const shown = await searchCollegesPage(store, { includeNonDegreeGranting: true }, { page: 1, pageSize: 25 });
    expect(shown.results.some((row) => row.officialName === "Trade School")).toBe(true);
  });
});

describe("source mode and snapshots", () => {
  it("labels claim-limited builds as public_matcher, not external engine", () => {
    expect(operatorSourceModeForBuild({ ownedAthlete: false, engineUsed: false, status: "completed", targetCount: 25 })).toBe(
      "public_matcher",
    );
    expect(userFacingSourceCopy("public_matcher")).toMatch(/public-source matcher/i);
    expect(userFacingSourceCopy("public_matcher")).not.toMatch(/engine/i);
  });

  it("parses a versioned football snapshot without dropping unmatched rows from the payload", () => {
    const parsed = parseFootballSponsorshipSnapshot({
      provider: "ncaa",
      datasetName: "reviewed-snapshot",
      releaseVersion: "2026-09-02",
      sourceUrl: "https://www.ncaa.org/about-us/membership-directory/",
      retrievedAt: "2026-09-02T00:00:00.000Z",
      rows: [
        { officialName: "Example University", state: "TX", governingBody: "ncaa", division: "I", subdivision: "FBS", sourceUrl: "https://example.edu" },
      ],
    });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.snapshot.rows).toHaveLength(1);
  });

  it("retains unmatched snapshot programs as reconciliation exceptions", async () => {
    resetMemoryCollegeUniverseStoreForTests();
    const store = createMemoryCollegeUniverseStore();
    const result = await ingestFootballSponsorshipSnapshot(store, {
      provider: "ncaa",
      datasetName: "reviewed-snapshot",
      releaseVersion: "2026-09-02",
      sourceUrl: "https://www.ncaa.org/about-us/membership-directory/",
      retrievedAt: "2026-09-02T00:00:00.000Z",
      rows: [
        {
          officialName: "Unmatched Football College",
          state: "WY",
          governingBody: "ncaa",
          division: "II",
          sourceUrl: "https://example.edu/football",
        },
      ],
    });
    expect(result.imported).toBe(1);
    expect(result.unresolved).toBe(1);
    expect(result.mapped).toBe(0);
    const exceptions = await store.listExceptions();
    expect(exceptions.some((row) => row.title === "Unmatched Football College")).toBe(true);
  });
});

describe("browse URL filters and duplicate copy", () => {
  it("stores Browse filters in URL parameters for Back/Forward restore", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/components/fitmap/experience/BrowseAllCollegesClient.tsx"),
      "utf8",
    );
    expect(source).toContain('readParam(searchParams, "q")');
    expect(source).toContain('readParam(searchParams, "state")');
    expect(source).toContain('includeNonDegree") === "1"');
    expect(source).toContain("router.replace");
    expect(source).not.toMatch(/useState<string>\(""\)/);
  });

  it("does not repeat the no-football warning twice on a card", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/components/fitmap/experience/BrowseAllCollegesClient.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/sr-only[\s\S]*footballCopy/);
    expect(source.match(/footballCopy/g)?.length).toBeLessThanOrEqual(3);
  });

  it("institution profile uses browser Back so browse filters restore", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/components/fitmap/experience/CollegeInstitutionClient.tsx"),
      "utf8",
    );
    expect(source).toContain("router.back()");
  });
  it("resolves public-matcher program keys to canonical institution facts", () => {
    const source = readFileSync(
      path.join(
        process.cwd(),
        "src/app/api/recruiting-board/[sessionId]/fitmap/evaluations/route.ts",
      ),
      "utf8",
    );
    expect(source).toContain("store.getProgramByPublicKey(key)");
    expect(source).toContain("store.getInstitutionById(program.institutionId)");
  });

});
