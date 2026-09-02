/**
 * College-universe import. Never prints DATABASE_URL or API keys.
 * Usage:
 *   npx tsx scripts/college-universe-import.ts --dry-run
 *   npx tsx scripts/college-universe-import.ts --sample
 *   npx tsx scripts/college-universe-import.ts --legacy
 */
import Module from "node:module";
import dotenv from "dotenv";

const originalLoad = (Module as unknown as { _load: (...args: unknown[]) => unknown })._load;
(Module as unknown as { _load: (...args: unknown[]) => unknown })._load = function (
  request: string,
  ...rest: unknown[]
) {
  if (request === "server-only") return {};
  return originalLoad.call(this, request, ...rest);
};
import {
  createScorecardPageFetcher,
  ingestInstitutionPages,
  ingestLegacyPublicRegistry,
  ingestReviewedOfficialSample,
} from "../src/lib/college-universe/ingest";
import { buildCollegeCoverageReport } from "../src/lib/college-universe/coverage";
import { createMemoryCollegeUniverseStore } from "../src/lib/college-universe/store-memory";
import { isDbConfigured } from "../src/lib/deployment";
import type { CollegeUniverseStore } from "../src/lib/college-universe/store.types";

dotenv.config({ path: ".env.local" });
dotenv.config();

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

async function main() {
  const dryRun = hasFlag("--dry-run");
  const sample = hasFlag("--sample") || dryRun || !hasFlag("--scorecard");
  const legacy = hasFlag("--legacy") || sample;
  const scorecard = hasFlag("--scorecard");
  const useMemory = hasFlag("--memory") || !isDbConfigured();

  const store: CollegeUniverseStore = useMemory
    ? createMemoryCollegeUniverseStore()
    : (await import("../src/lib/college-universe/store-drizzle")).createDrizzleCollegeUniverseStore();

  console.log(
    JSON.stringify({
      dryRun,
      store: useMemory ? "memory" : "db",
      sample,
      legacy,
      scorecard,
      scorecardKeyConfigured: Boolean(process.env.COLLEGE_SCORECARD_API_KEY?.trim()),
    }),
  );

  if (sample) {
    const summaries = await ingestReviewedOfficialSample(store, { dryRun });
    console.log(JSON.stringify({ reviewedOfficialSample: summaries }));
  }
  if (legacy) {
    const summary = await ingestLegacyPublicRegistry(store, { dryRun });
    console.log(JSON.stringify({ legacyPublicRegistry: summary }));
  }
  if (scorecard) {
    const apiKey = process.env.COLLEGE_SCORECARD_API_KEY?.trim();
    if (!apiKey) {
      console.log(JSON.stringify({ scorecard: "skipped_missing_api_key" }));
    } else {
      const summary = await ingestInstitutionPages({
        store,
        provider: "college_scorecard",
        sourceVersion: "college-scorecard-live",
        sourceUrl: "https://collegescorecard.ed.gov/data/api/",
        sourceTitle: "College Scorecard API",
        dryRun,
        fetchPage: createScorecardPageFetcher({ apiKey, perPage: 100 }),
      });
      console.log(JSON.stringify({ collegeScorecard: summary }));
    }
  }

  if (!dryRun) {
    const report = await buildCollegeCoverageReport(store);
    console.log(
      JSON.stringify({
        canonicalInstitutionTotal: report.canonicalInstitutionTotal,
        unresolvedExceptions: report.unresolvedExceptions,
        footballProgramsByGoverningBody: report.footballProgramsByGoverningBody,
        institutionsByStateCount: Object.keys(report.institutionsByState).length,
        reconciliationReady: report.reconciliationReady,
      }),
    );
  }
}

main().catch((error) => {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : "import_failed";
  console.error(
    JSON.stringify({
      error: message.replace(/[a-z]+:\/\/[^\s"']+/gi, "[redacted-url]").slice(0, 400),
    }),
  );
  process.exit(1);
});
