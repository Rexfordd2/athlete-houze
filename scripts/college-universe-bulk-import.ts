/**
 * Official bulk college-universe import. No College Scorecard API key required.
 * Never prints DATABASE_URL or secrets.
 *
 *   npx tsx scripts/college-universe-bulk-import.ts --dry-run
 *   npx tsx scripts/college-universe-bulk-import.ts --import
 */
import Module from "node:module";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, statSync, mkdirSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

const moduleLoad = Module as unknown as { _load: (...args: unknown[]) => unknown };
const originalLoad = moduleLoad._load;
moduleLoad._load = function (...args: unknown[]) {
  if (args[0] === "server-only") return {};
  return originalLoad.apply(this, args);
};

import {
  CCCAA_PAGE,
  EADA_FILE_DOWNLOAD_API,
  NAIA_INSTITUTIONS_PDF,
  NCAA_MEMBERSHIP_PAGE,
  NCAA_SPONSORSHIP_PAGE,
  NJCAA_MEMBERS_PAGE,
  SCORECARD_BULK_URL,
  SCORECARD_CSV_NAME,
  SCORECARD_DATA_PAGE,
  SCORECARD_RELEASE_DATE,
  discoverNewestEadaZip,
  discoverNewestIpedsHdZip,
} from "../src/lib/college-universe/official-sources";
import { analyzeScorecardCsvFile } from "../src/lib/college-universe/scorecard-bulk";
import {
  ingestEadaSheet,
  ingestIpedsHdText,
  ingestScorecardBulkFile,
  recordBlockedAssociationSources,
} from "../src/lib/college-universe/ingest-bulk";
import { reconcileLegacyFootballPrograms } from "../src/lib/college-universe/reconcile-legacy";
import { buildCollegeCoverageReport } from "../src/lib/college-universe/coverage";
import { createMemoryCollegeUniverseStore } from "../src/lib/college-universe/store-memory";
import { isDbConfigured } from "../src/lib/deployment";
import type { CollegeUniverseStore } from "../src/lib/college-universe/store.types";

dotenv.config({ path: ".env.local" });
dotenv.config();

const DOWNLOAD_DIR = path.join(process.cwd(), ".data", "college-universe-downloads");
const SCORECARD_ZIP = path.join(DOWNLOAD_DIR, "Most-Recent-Cohorts-Institution_06102026.zip");
const SCORECARD_CSV = path.join(DOWNLOAD_DIR, SCORECARD_CSV_NAME);

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

function sha256File(filePath: string): string {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex").toUpperCase();
}

function extractNamed(zipPath: string, member: string, destDir: string): string {
  mkdirSync(destDir, { recursive: true });
  execSync(`tar -xf "${zipPath}" -C "${destDir}" "${member}"`, { stdio: "ignore" });
  return path.join(destDir, member);
}

async function main() {
  const dryRun = hasFlag("--dry-run") || !hasFlag("--import");
  const useMemory = hasFlag("--memory") || !isDbConfigured();
  const store: CollegeUniverseStore = useMemory
    ? createMemoryCollegeUniverseStore()
    : (await import("../src/lib/college-universe/store-drizzle")).createDrizzleCollegeUniverseStore();

  if (!existsSync(SCORECARD_ZIP)) {
    throw new Error("Scorecard zip is missing from .data/college-universe-downloads");
  }
  if (!existsSync(SCORECARD_CSV)) {
    extractNamed(SCORECARD_ZIP, SCORECARD_CSV_NAME, DOWNLOAD_DIR);
  }
  const scorecardBytes = statSync(SCORECARD_ZIP).size;
  const scorecardSha = sha256File(SCORECARD_ZIP);
  const dry = await analyzeScorecardCsvFile(SCORECARD_CSV);
  const headers = dry.headers;
  const scorecardReport = {
    sourceUrl: SCORECARD_BULK_URL,
    dataPage: SCORECARD_DATA_PAGE,
    releaseDate: SCORECARD_RELEASE_DATE,
    bytes: scorecardBytes,
    sha256: scorecardSha,
    headerValidation: headers,
    stats: dry.stats,
  };
  writeFileSync(
    path.join(DOWNLOAD_DIR, "scorecard-dry-run.json"),
    JSON.stringify(scorecardReport, null, 2),
  );
  console.log(JSON.stringify({ scorecardDryRun: scorecardReport, store: useMemory ? "memory" : "db", dryRun }));

  if (!headers.ok) {
    throw new Error(`Scorecard header contract failed: ${headers.missingRequired.join(",")}`);
  }

  if (!dryRun) {
    const imported = await ingestScorecardBulkFile(store, SCORECARD_CSV, {
      sourceUrl: SCORECARD_BULK_URL,
      releaseVersion: SCORECARD_RELEASE_DATE,
      checksum: scorecardSha,
    });
    console.log(JSON.stringify({ scorecardImport: { created: imported.created, updated: imported.updated, rejected: imported.rejected } }));
  }

  const ipeds = await discoverNewestIpedsHdZip();
  const ipedsZip = path.join(DOWNLOAD_DIR, `HD${ipeds.year}.zip`);
  if (!existsSync(ipedsZip)) {
    throw new Error(`IPEDS HD${ipeds.year}.zip missing after discovery`);
  }
  const ipedsMember = `HD${ipeds.year}.csv`;
  const ipedsCsv = path.join(DOWNLOAD_DIR, ipedsMember);
  if (!existsSync(ipedsCsv)) extractNamed(ipedsZip, ipedsMember, DOWNLOAD_DIR);
  const ipedsSha = sha256File(ipedsZip);
  const ipedsText = readFileSync(ipedsCsv, "utf8");
  console.log(
    JSON.stringify({
      ipedsDiscovery: { year: ipeds.year, url: ipeds.url, bytes: ipeds.bytes, lastModified: ipeds.lastModified, sha256: ipedsSha },
    }),
  );
  if (!dryRun) {
    const imported = await ingestIpedsHdText(store, ipedsText, {
      sourceUrl: ipeds.url,
      releaseVersion: `HD${ipeds.year}`,
      checksum: ipedsSha,
    });
    console.log(JSON.stringify({ ipedsImport: imported }));
  }

  const eada = await discoverNewestEadaZip();
  const eadaZip = path.join(DOWNLOAD_DIR, eada.FileName);
  console.log(JSON.stringify({ eadaDiscovery: { ...eada, download: EADA_FILE_DOWNLOAD_API(eada.FileName) } }));
  if (!dryRun && existsSync(eadaZip)) {
    const xlsxDir = path.join(DOWNLOAD_DIR, "eada-xlsx");
    if (!existsSync(path.join(xlsxDir, "xl/worksheets/sheet1.xml"))) {
      extractNamed(eadaZip, "instLevel.xlsx", DOWNLOAD_DIR);
      execSync(`tar -xf "${path.join(DOWNLOAD_DIR, "instLevel.xlsx")}" -C "${xlsxDir}" xl/sharedStrings.xml xl/worksheets/sheet1.xml`, {
        stdio: "ignore",
      });
    }
    const shared = readFileSync(path.join(xlsxDir, "xl/sharedStrings.xml"), "utf8");
    const sheet = readFileSync(path.join(xlsxDir, "xl/worksheets/sheet1.xml"), "utf8");
    const imported = await ingestEadaSheet(store, shared, sheet, {
      sourceUrl: EADA_FILE_DOWNLOAD_API(eada.FileName),
      releaseVersion: String(eada.Year),
      checksum: sha256File(eadaZip),
    });
    console.log(JSON.stringify({ eadaImport: imported }));
  }

  if (!dryRun) {
    await recordBlockedAssociationSources(store, [
      {
        provider: "ncaa",
        sourceUrl: NCAA_MEMBERSHIP_PAGE,
        reason: "NCAA membership directory is HTML-only; no official bulk machine-readable file was imported. Sport sponsorship page: " + NCAA_SPONSORSHIP_PAGE,
      },
      {
        provider: "naia",
        sourceUrl: NAIA_INSTITUTIONS_PDF,
        reason: "NAIA published a PDF directory; PDF text extraction is not imported automatically.",
      },
      {
        provider: "njcaa",
        sourceUrl: NJCAA_MEMBERS_PAGE,
        reason: "NJCAA member directory is HTML-only; no official bulk file was imported.",
      },
      {
        provider: "cccaa",
        sourceUrl: CCCAA_PAGE,
        reason: "3C2A/CCCAA site has no official bulk membership file; membership was not scraped.",
      },
    ]);
    const legacy = await reconcileLegacyFootballPrograms(store);
    console.log(JSON.stringify({ legacyReconcile: legacy }));
    const report = await buildCollegeCoverageReport(store);
    console.log(
      JSON.stringify({
        canonicalInstitutionTotal: report.canonicalInstitutionTotal,
        institutionsByStateCount: Object.keys(report.institutionsByState).length,
        footballProgramsByGoverningBody: report.footballProgramsByGoverningBody,
        normalizedFootballPrograms: report.normalizedFootballPrograms,
        transitionalLegacyProgramsRetained: report.transitionalLegacyProgramsRetained,
        unresolvedExceptions: report.unresolvedExceptions,
        institutionUniverseReady: report.institutionUniverseReady,
        footballUniverseReady: report.footballUniverseReady,
        readinessBlockers: report.readinessBlockers,
      }),
    );
  }
}

main().catch((error) => {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : "import_failed";
  console.error(JSON.stringify({ error: message.replace(/[a-z]+:\/\/[^\s"']+/gi, "[redacted-url]").slice(0, 500) }));
  process.exit(1);
});
