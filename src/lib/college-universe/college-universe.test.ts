import { beforeEach, describe, expect, it } from "vitest";
import { buildPublicPreview } from "@/lib/recruiting-board/public-preview-match";
import { buildLimitedClaimBoardPackage } from "@/lib/recruiting-board/limited-claim-board";
import { PUBLIC_COLLEGE_OPPORTUNITIES } from "@/lib/athlete-houze/public-college-opportunities";
import { buildCollegeCoverageReport } from "./coverage";
import {
  detectDuplicateExternalIds,
  normalizeInstitutionName,
  resolveInstitutionIdentity,
  buildIdentityIndex,
} from "./identity";
import {
  createScorecardPageFetcher,
  ingestInstitutionPages,
  ingestLegacyPublicRegistry,
  ingestReviewedOfficialSample,
  mapScorecardRow,
  paginateScorecardResults,
  staticPageFetcher,
} from "./ingest";
import {
  buildUniverseTop25,
  resolveCollegeCandidateCatalog,
} from "./matcher-adapter";
import {
  publicPayloadHasInternalIds,
  searchColleges,
} from "./search";
import {
  createMemoryCollegeUniverseStore,
  resetMemoryCollegeUniverseStoreForTests,
} from "./store-memory";
import type { InstitutionDraft } from "./types";
import { NO_VERIFIED_FOOTBALL_COPY } from "./types";
import {
  REVIEWED_SAMPLE_INSTITUTIONS,
  reviewedSampleJurisdictionCodes,
} from "./fixtures/reviewed-official-sample";

const REQUIRED_JURISDICTIONS = [
  "AL","AK","AZ","AR","CA","CO","CT","DE","DC","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY","PR","GU","VI","AS","MP",
];

beforeEach(() => {
  resetMemoryCollegeUniverseStoreForTests();
});

describe("college universe identity", () => {
  it("normalizes punctuation and word order differences without fuzzy merge", () => {
    expect(normalizeInstitutionName("The University of Alabama")).toBe(
      normalizeInstitutionName("University Alabama"),
    );
    expect(normalizeInstitutionName("Alabama A & M University")).toBe(
      normalizeInstitutionName("Alabama A&M University"),
    );
  });

  it("resolves exact official identifiers before name matching", () => {
    const storeRecords = [
      {
        id: "1",
        publicKey: "ipeds-100751",
        ipedsUnitid: "100751",
        scorecardId: "100751",
        opeid: null,
        officialName: "The University of Alabama",
        normalizedName: normalizeInstitutionName("The University of Alabama"),
        city: "Tuscaloosa",
        state: "AL",
      },
    ];
    const index = buildIdentityIndex(storeRecords as never, []);
    const byId = resolveInstitutionIdentity({ officialName: "Other", ipedsUnitid: "100751" }, index);
    expect(byId.kind).toBe("external_id");
    const similar = resolveInstitutionIdentity(
      { officialName: "University of Alabama Birmingham", city: "Birmingham", state: "AL" },
      index,
    );
    expect(similar.kind).toBe("none");
  });

  it("detects duplicate external identifiers", () => {
    const dups = detectDuplicateExternalIds([
      { publicKey: "a", ipedsUnitid: "1", scorecardId: null, opeid: null } as never,
      { publicKey: "b", ipedsUnitid: "1", scorecardId: null, opeid: null } as never,
    ]);
    expect(dups[0]?.publicKeys).toEqual(["a", "b"]);
  });
});

describe("college universe ingest", () => {
  it("imports a paginated institution source and is idempotent on rerun", async () => {
    const store = createMemoryCollegeUniverseStore();
    const first = await ingestReviewedOfficialSample(store);
    const second = await ingestReviewedOfficialSample(store);
    expect(first[0]?.pagesProcessed).toBeGreaterThan(1);
    expect(second[0]?.institutionsCreated).toBe(0);
    expect((await store.listInstitutions()).length).toBe(REVIEWED_SAMPLE_INSTITUTIONS.length);
  });

  it("resumes after a provider page failure", async () => {
    const store = createMemoryCollegeUniverseStore();
    const pages = [
      { officialName: "Page One College", city: "A", state: "AL" },
      { officialName: "Page Two College", city: "B", state: "AK" },
      { officialName: "Page Three College", city: "C", state: "AZ" },
    ] satisfies InstitutionDraft[];
    const failed = await ingestInstitutionPages({
      store,
      provider: "college_scorecard",
      sourceVersion: "test-pages",
      sourceUrl: "https://collegescorecard.ed.gov/data/api/",
      sourceTitle: "test",
      failOnPageToken: "1",
      fetchPage: staticPageFetcher(pages, 1),
    });
    expect(failed.failedAtPage).toBe("1");
    expect((await store.listInstitutions()).map((row) => row.officialName)).toEqual([
      "Page One College",
    ]);
    const jobs = await store.createJob({
      provider: "college_scorecard",
      sourceVersion: "test-pages",
      dryRun: false,
    });
    await store.updateJob(jobs.id, { cursor: { pageToken: "1" }, status: "failed" });
    const resumed = await ingestInstitutionPages({
      store,
      provider: "college_scorecard",
      sourceVersion: "test-pages",
      sourceUrl: "https://collegescorecard.ed.gov/data/api/",
      sourceTitle: "test",
      resumeJobId: jobs.id,
      fetchPage: staticPageFetcher(pages, 1),
    });
    expect(resumed.resumedFromPage).toBe("1");
    expect((await store.listInstitutions()).length).toBe(3);
  });

  it("does not overwrite a reviewed correction without an exception", async () => {
    const store = createMemoryCollegeUniverseStore();
    await ingestReviewedOfficialSample(store);
    const facts = await store.listFacts();
    const fact = facts.find((row) => row.factKey === "official_name");
    expect(fact).toBeTruthy();
    await store.markFactReviewedCorrection(fact!.id, "2026-09-02T00:00:00.000Z");
    await ingestReviewedOfficialSample(store);
    const exceptions = await store.listExceptions("open");
    expect(
      exceptions.some((row) => row.exceptionKind === "provider_conflicts_reviewed_correction"),
    ).toBe(true);
  });

  it("queues unmatched athletics, branches, mergers, closures, and provisional programs", async () => {
    const store = createMemoryCollegeUniverseStore();
    await ingestReviewedOfficialSample(store);
    const exceptions = await store.listExceptions("open");
    const kinds = new Set(exceptions.map((row) => row.exceptionKind));
    expect(kinds.has("unmatched_athletics_program")).toBe(true);
    expect(kinds.has("closed_institution")).toBe(true);
    expect(kinds.has("merged_institution")).toBe(true);
    expect(kinds.has("provisional_membership")).toBe(true);
    const campuses = await store.listCampuses();
    expect(campuses.some((row) => row.campusKind === "branch")).toBe(true);
  });

  it("covers NCAA FBS/FCS/D-II/D-III, NAIA, NJCAA, and 3C2A football statuses", async () => {
    const store = createMemoryCollegeUniverseStore();
    await ingestReviewedOfficialSample(store);
    const programs = await store.listPrograms({ sport: "football" });
    const bodies = new Set(programs.map((row) => row.governingBody));
    expect(bodies.has("ncaa")).toBe(true);
    expect(bodies.has("naia")).toBe(true);
    expect(bodies.has("njcaa")).toBe(true);
    expect(bodies.has("cccaa")).toBe(true);
    expect(programs.some((row) => row.subdivision === "FBS")).toBe(true);
    expect(programs.some((row) => row.subdivision === "FCS")).toBe(true);
    expect(programs.some((row) => row.division === "II")).toBe(true);
    expect(programs.some((row) => row.division === "III")).toBe(true);
    expect(programs.some((row) => row.programStatus === "discontinued")).toBe(true);
    expect(programs.some((row) => row.programStatus === "returning")).toBe(true);
    expect(programs.some((row) => row.programStatus === "provisional")).toBe(true);
  });

  it("keeps institutions without athletics and athletics without football", async () => {
    const store = createMemoryCollegeUniverseStore();
    await ingestReviewedOfficialSample(store);
    const results = await searchColleges(store, { footballStatus: "none" });
    expect(results.some((row) => row.officialName.includes("Harvard"))).toBe(true);
    expect(results.some((row) => row.officialName.includes("Barnard"))).toBe(true);
    expect(results.every((row) => row.footballCopy === NO_VERIFIED_FOOTBALL_COPY)).toBe(true);
  });

  it("represents every state and territory present in the reviewed sample source", async () => {
    const store = createMemoryCollegeUniverseStore();
    await ingestReviewedOfficialSample(store);
    const states = new Set(
      (await store.listInstitutions()).map((row) => row.state).filter(Boolean),
    );
    for (const code of REQUIRED_JURISDICTIONS) {
      expect(reviewedSampleJurisdictionCodes()).toContain(code);
      expect(states.has(code)).toBe(true);
    }
  });

  it("imports a mocked paginated Scorecard feed", async () => {
    const store = createMemoryCollegeUniverseStore();
    const rows = Array.from({ length: 8 }, (_, index) =>
      mapScorecardRow({
        id: 900000 + index,
        "school.name": `Scorecard College ${index}`,
        "school.city": "Testville",
        "school.state": index % 2 === 0 ? "TX" : "CA",
        "school.ownership": 1,
        "school.operating": 1,
      }),
    );
    const summary = await ingestInstitutionPages({
      store,
      provider: "college_scorecard",
      sourceVersion: "scorecard-fixture",
      sourceUrl: "https://collegescorecard.ed.gov/data/api/",
      sourceTitle: "College Scorecard fixture",
      fetchPage: async (token) => paginateScorecardResults(rows, token ? Number(token) : 0, 3),
    });
    expect(summary.pagesProcessed).toBe(3);
    expect((await store.listInstitutions()).length).toBe(8);
  });

  it("creates a rate-limit-aware Scorecard fetcher that never logs the API key", async () => {
    const calls: string[] = [];
    const fetcher = createScorecardPageFetcher({
      apiKey: "secret-test-key",
      perPage: 1,
      fetchImpl: async (input) => {
        calls.push(String(input));
        return new Response(
          JSON.stringify({
            results: [{ id: 1, "school.name": "Keyed College", "school.state": "TX" }],
            metadata: { total: 1, page: 0, per_page: 1 },
          }),
          { status: 200 },
        );
      },
    });
    const page = await fetcher(null);
    expect(page.items[0]?.officialName).toBe("Keyed College");
    expect(JSON.stringify(page)).not.toContain("secret-test-key");
    expect(calls[0]).toContain("api_key=");
  });
});

describe("Browse All Colleges search", () => {
  it("finds aliases, filters, and keeps programs outside Top 25 searchable", async () => {
    const store = createMemoryCollegeUniverseStore();
    await ingestReviewedOfficialSample(store);
    const aliasHits = await searchColleges(store, { query: "UCLA" });
    expect(aliasHits.some((row) => row.officialName.includes("Los Angeles"))).toBe(true);
    const publicFour = await searchColleges(store, {
      ownershipControl: "public",
      institutionType: "four_year",
    });
    expect(publicFour.length).toBeGreaterThan(10);
    const noFootball = await searchColleges(store, { footballStatus: "none" });
    expect(noFootball.length).toBeGreaterThan(0);
    const { preview } = buildUniverseTop25(
      { desiredLevels: ["college_fbs"] },
      (await resolveCollegeCandidateCatalog(store)).catalog,
    );
    const top25Names = new Set(preview.targets.map((row) => row.organizationName));
    const all = await searchColleges(store);
    expect(all.some((row) => !top25Names.has(row.officialName))).toBe(true);
    expect(publicPayloadHasInternalIds(all)).toBe(false);
  });

  it("filters by distance when coordinates exist", async () => {
    const store = createMemoryCollegeUniverseStore();
    await ingestReviewedOfficialSample(store);
    const nearby = await searchColleges(store, {
      originLat: 33.21,
      originLon: -87.54,
      maxDistanceMiles: 50,
    });
    expect(nearby.some((row) => row.officialName.includes("Alabama"))).toBe(true);
    expect(nearby.some((row) => row.officialName.includes("Ohio State"))).toBe(false);
  });

  it("saves research lists with owner isolation", async () => {
    const store = createMemoryCollegeUniverseStore();
    await ingestReviewedOfficialSample(store);
    const alabama = (await store.listInstitutions()).find((row) =>
      row.officialName.includes("Alabama"),
    )!;
    await store.saveResearch({
      ownerSubject: "owner-a",
      institutionPublicKey: alabama.publicKey,
    });
    await store.saveResearch({
      ownerSubject: "owner-b",
      institutionPublicKey: alabama.publicKey,
    });
    const a = await store.listResearch("owner-a");
    const b = await store.listResearch("owner-b");
    expect(a).toHaveLength(1);
    expect(b).toHaveLength(1);
    expect(a[0]?.institutionPublicKey).toBe(alabama.publicKey);
  });
});

describe("Top 25 candidate generation from college universe", () => {
  it("uses athletic-program tables and does not pad to 25", async () => {
    const store = createMemoryCollegeUniverseStore();
    await ingestReviewedOfficialSample(store);
    const resolved = await resolveCollegeCandidateCatalog(store);
    expect(resolved.source).toBe("union");
    expect(resolved.adapterActive).toBe(true);
    expect(resolved.catalog.length).toBeGreaterThan(PUBLIC_COLLEGE_OPPORTUNITIES.length - 5);
    expect(resolved.legacyRetainedCount).toBeGreaterThan(0);
    const { preview, cards } = buildUniverseTop25(
      { desiredLevels: ["college_fbs", "college_fcs"], statesRegions: ["AL"] },
      resolved.catalog,
    );
    expect(preview.totalMatches).toBeLessThanOrEqual(resolved.catalog.length);
    expect(preview.targets.length).toBeLessThanOrEqual(25);
    expect(preview.targets.length).toBe(Math.min(25, preview.totalMatches));
    expect(cards[0]?.satisfiedInputs.length).toBeGreaterThan(0);
    expect(cards[0]?.unevaluableInputs.join(" ")).toMatch(/GPA|position|lifestyle/i);
    expect(cards[0]?.whyTop25).toBeTruthy();
    expect(cards.some((card) => card.matchedOnState)).toBe(true);
    expect(cards[0]?.whyTop25.toLowerCase()).toMatch(/alabama|level|selected/);
  });

  it("excludes inactive and discontinued programs unless historical research is enabled", async () => {
    const store = createMemoryCollegeUniverseStore();
    await ingestReviewedOfficialSample(store);
    const current = await resolveCollegeCandidateCatalog(store);
    expect(current.catalog.some((row) => row.organizationName.includes("Alaska Fairbanks"))).toBe(
      false,
    );
    const historical = await resolveCollegeCandidateCatalog(store, { includeHistorical: true });
    expect(historical.catalog.length).toBeGreaterThanOrEqual(current.catalog.length);
  });

  it("falls back to the legacy registry only when the universe pool is empty", async () => {
    const store = createMemoryCollegeUniverseStore();
    const resolved = await resolveCollegeCandidateCatalog(store);
    expect(resolved.source).toBe("legacy_public_registry");
    expect(resolved.catalog).toHaveLength(PUBLIC_COLLEGE_OPPORTUNITIES.length);
    const limited = buildLimitedClaimBoardPackage({
      athleteId: "web-athlete-test",
      position: "WR",
      gradYear: "2027",
      currentLevel: "high_school",
      desiredLevels: ["college_fbs"],
      statesRegions: ["AL"],
      countryPreference: "US",
      footballType: "tackle",
      urgency: "medium",
      notes: "",
    });
    expect(limited.ok).toBe(true);
  });

  it("keeps public preview working against an explicit universe catalog", async () => {
    const store = createMemoryCollegeUniverseStore();
    await ingestReviewedOfficialSample(store);
    const resolved = await resolveCollegeCandidateCatalog(store);
    const preview = buildPublicPreview({ desiredLevels: ["naia"] }, resolved.catalog);
    expect(preview.targets.every((row) => row.divisionLabel === "NAIA")).toBe(true);
  });
});

describe("coverage report", () => {
  it("distinguishes missing football, unverified athletics, and exceptions", async () => {
    const store = createMemoryCollegeUniverseStore();
    await ingestReviewedOfficialSample(store);
    const report = await buildCollegeCoverageReport(store);
    expect(report.canonicalInstitutionTotal).toBe(REVIEWED_SAMPLE_INSTITUTIONS.length);
    expect(report.classifications.collegeExistsNoFootball).toBeGreaterThan(0);
    expect(report.unresolvedExceptions).toBeGreaterThan(0);
    expect(report.footballProgramsByGoverningBody.ncaa).toBeGreaterThan(0);
    expect(report.institutionsByState.PR).toBeGreaterThan(0);
    expect(report.institutionsByState.GU).toBeGreaterThan(0);
    expect(report.institutionUniverseReady).toBe(false);
    expect(report.footballUniverseReady).toBe(false);
    expect(report.reconciliationReady).toBe(false);
    expect(report.institutionsBySource.reviewedOfficialSample).toBeGreaterThan(0);
  });
});

describe("legacy registry compatibility adapter", () => {
  it("imports the public catalog as athletic programs without deleting it", async () => {
    const store = createMemoryCollegeUniverseStore();
    await ingestReviewedOfficialSample(store);
    const summary = await ingestLegacyPublicRegistry(store);
    expect(summary.sourceRecordsSeen).toBe(PUBLIC_COLLEGE_OPPORTUNITIES.length);
    expect(summary.programsCreated + summary.exceptionsCreated).toBeGreaterThan(0);
    expect(PUBLIC_COLLEGE_OPPORTUNITIES.length).toBe(170);
  });
});
