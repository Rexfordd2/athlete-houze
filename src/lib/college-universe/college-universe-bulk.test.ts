import { describe, expect, it } from "vitest";
import {
  createMemoryCollegeUniverseStore,
  resetMemoryCollegeUniverseStoreForTests,
} from "./store-memory";
import { analyzeScorecardCsv, validateScorecardHeaders } from "./scorecard-bulk";
import { ingestScorecardBulkText } from "./ingest-bulk";
import { generateInstitutionUniverseFixture } from "./generated-fixtures";
import { searchCollegesPage } from "./search";
import { buildCollegeCoverageReport, evaluateReadiness } from "./coverage";
import { classifyEadaFootball } from "./eada";
import { PUBLIC_COLLEGE_OPPORTUNITIES } from "@/lib/athlete-houze/public-college-opportunities";

const MINI_SCORECARD = `UNITID,OPEID,INSTNM,CITY,STABBR,ZIP,MAIN,PREDDEG,HIGHDEG,CONTROL,LATITUDE,LONGITUDE,CURROPER
100001,00100100,Large Public University,Austin,TX,78712,1,3,4,1,30.28,-97.73,1
100002,00100200,Small Private College,Claremont,CA,91711,1,3,4,2,34.10,-117.71,1
100003,00100300,Community College,Houston,TX,77002,1,2,2,1,29.76,-95.36,1
100001,00100100,Duplicate Unitid Row,Austin,TX,78712,1,3,4,1,30.28,-97.73,1
,00100400,Missing Unitid College,Dallas,TX,75201,1,3,4,1,32.77,-96.79,1
`;

describe("Scorecard bulk importer contract", () => {
  it("validates required headers and does not require an API key", () => {
    const headers = MINI_SCORECARD.split("\n")[0]!.split(",");
    const validation = validateScorecardHeaders(headers);
    expect(validation.ok).toBe(true);
    expect(MINI_SCORECARD).not.toContain("api_key");
  });

  it("counts valid, rejected, duplicate, and operating rows from a real-shaped CSV", () => {
    const analyzed = analyzeScorecardCsv(MINI_SCORECARD);
    expect(analyzed.stats.totalSourceRows).toBe(5);
    expect(analyzed.stats.validRows).toBe(4);
    expect(analyzed.stats.rejectedRows).toBe(1);
    expect(analyzed.stats.duplicateUnitids).toBe(1);
    expect(analyzed.stats.operatingInstitutions).toBe(4);
    expect(analyzed.stats.states.TX).toBe(3);
    expect(analyzed.stats.states.CA).toBe(1);
  });

  it("imports all applicable institutions, not only athletics", async () => {
    resetMemoryCollegeUniverseStoreForTests();
    const store = createMemoryCollegeUniverseStore();
    const result = await ingestScorecardBulkText(store, MINI_SCORECARD, {
      sourceUrl: "https://collegescorecard.ed.gov/data/",
      releaseVersion: "fixture",
      checksum: "TEST",
    });
    expect(result.created).toBe(3);
    expect(result.rejected).toBe(1);
    const names = (await store.listInstitutions()).map((row) => row.officialName);
    expect(names).toContain("Community College");
    expect(names).not.toContain("Missing Unitid College");
    const report = await buildCollegeCoverageReport(store);
    expect(report.institutionUniverseReady).toBe(false);
    expect(report.sourceRoles.college_scorecard).toBe("official_bulk");
  });
});

describe("pagination and batching beyond the 83-row sample", () => {
  it("pages a 2500-institution generated universe without loading the full page into one result", async () => {
    resetMemoryCollegeUniverseStoreForTests();
    const store = createMemoryCollegeUniverseStore();
    const drafts = generateInstitutionUniverseFixture(2500);
    for (const chunk of [drafts.slice(0, 1000), drafts.slice(1000, 2000), drafts.slice(2000)]) {
      for (const draft of chunk) {
        await store.upsertInstitution(draft);
      }
    }
    expect((await store.listInstitutions()).length).toBe(2500);
    const page1 = await searchCollegesPage(store, {}, { page: 1, pageSize: 25 });
    const page2 = await searchCollegesPage(store, {}, { page: 2, pageSize: 25 });
    const last = await searchCollegesPage(store, {}, { page: 100, pageSize: 25 });
    expect(page1.total).toBe(2500);
    expect(page1.results).toHaveLength(25);
    expect(page2.results).toHaveLength(25);
    expect(page1.results[0]?.publicKey).not.toBe(page2.results[0]?.publicKey);
    expect(last.results).toHaveLength(25);
    const keys = new Set([
      ...page1.results.map((row) => row.publicKey),
      ...page2.results.map((row) => row.publicKey),
    ]);
    expect(keys.size).toBe(50);
    const texas = await searchCollegesPage(store, { state: "TX" }, { page: 1, pageSize: 25 });
    expect(texas.total).toBeGreaterThan(0);
    expect(texas.results.every((row) => row.state === "TX")).toBe(true);
  });
});

describe("coverage authority", () => {
  it("does not let a reviewed sample set institutionUniverseReady", () => {
    const ready = evaluateReadiness({
      manifests: [
        {
          id: "m1",
          provider: "reviewed_official_sample",
          datasetName: "sample",
          releaseVersion: "sample",
          sourceUrl: "fixture",
          sourceRole: "reviewed_correction",
          checksum: null,
          importedRowCount: 83,
          canonicalMatches: 83,
          createdRecords: 83,
          updatedRecords: 0,
          unchangedRecords: 0,
          rejectedRecords: 0,
          unresolvedRecords: 0,
          startedAt: null,
          finishedAt: null,
          importerVersion: "test",
          status: "completed",
          summary: {},
        },
      ],
      canonicalInstitutionTotal: 83,
      duplicateUnitids: 0,
      sourceRowsAccounted: false,
      footballAttachedOrQueued: true,
      associationBodiesResolved: false,
      candidatePoolCollapsed: false,
      footballDuplicates: 0,
      sampleOnly: true,
    });
    expect(ready.institutionUniverseReady).toBe(false);
    expect(ready.footballUniverseReady).toBe(false);
    expect(ready.blockers.join(" ")).toMatch(/sample|complete official release/i);
  });

  it("fails coverage when a partial import would collapse football candidates", () => {
    const ready = evaluateReadiness({
      manifests: [],
      canonicalInstitutionTotal: 6000,
      duplicateUnitids: 0,
      sourceRowsAccounted: true,
      footballAttachedOrQueued: true,
      associationBodiesResolved: true,
      candidatePoolCollapsed: true,
      footballDuplicates: 0,
      sampleOnly: false,
    });
    expect(ready.footballUniverseReady).toBe(false);
    expect(ready.blockers.join(" ")).toMatch(/collapsed/i);
    expect(PUBLIC_COLLEGE_OPPORTUNITIES).toHaveLength(170);
  });
});

describe("EADA classification is not treated as division authority alone", () => {
  it("reads football sponsorship from official classification text", () => {
    const withFb = classifyEadaFootball("NCAA Division I FBS with football");
    expect(withFb.footballSponsorship).toBe("yes");
    expect(withFb.inferredBody).toBe("ncaa");
    const without = classifyEadaFootball("NCAA Division III without football");
    expect(without.footballSponsorship).toBe("no");
    const naia = classifyEadaFootball("NAIA");
    expect(naia.footballSponsorship).toBe("unknown");
    expect(naia.inferredBody).toBe("naia");
  });
});
