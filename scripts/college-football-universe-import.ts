/**
 * Import the versioned searchable U.S. college-football program snapshot.
 *
 *   npx tsx scripts/college-football-universe-import.ts --dry-run
 *   npx tsx scripts/college-football-universe-import.ts --import
 *
 * Never prints DATABASE_URL or private identifiers.
 */
import Module from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

const moduleLoad = Module as unknown as { _load: (...args: unknown[]) => unknown };
const originalLoad = moduleLoad._load;
moduleLoad._load = function (...args: unknown[]) {
  const request = String(args[0] ?? "");
  if (request === "server-only" || request.includes("/server-only/") || request.endsWith("/server-only")) {
    return {};
  }
  return originalLoad.apply(this, args);
};

dotenv.config({ path: ".env.local" });
dotenv.config();

const SNAPSHOT_PATH = path.join(
  process.cwd(),
  "src",
  "lib",
  "college-universe",
  "fixtures",
  "college-football-programs-2026-09-03.json",
);

function assertP3QaCatalogTarget(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("REFUSE: college catalog target is not a URL");
  }
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  const refused =
    parsed.hostname.includes("ep-rough-shadow-adoal8x9") ||
    parsed.hostname.includes("-pooler") ||
    database === "neondb" ||
    parsed.hostname !== "ep-rapid-moon-b8fiiy1m.c-14.us-east-1.aws.neon.tech" ||
    database !== "athlete_houze_p3_qa" ||
    process.env.P3_QA_DATABASE_ASSERTION?.trim() !== "confirmed_p3_qa_nonproduction" ||
    process.env.P3_QA_PROJECT_ID?.trim() !== "empty-mountain-92760238" ||
    process.env.P3_QA_BRANCH_ID?.trim() !== "br-jolly-king-b85xxdhs";
  if (refused) {
    throw new Error(
      `REFUSE: football catalog import is not the isolated QA database (${parsed.hostname.split(".")[0]}/${database || "none"})`,
    );
  }
}

async function main() {
  const { isDbConfigured } = await import("../src/lib/deployment");
  const { parseSearchableFootballUniverse, ingestSearchableFootballUniverse } = await import(
    "../src/lib/college-universe/searchable-football-universe"
  );
  const {
    inventoryFootballUniverse,
    assertFootballSourceGates,
    SEARCHABLE_FOOTBALL_SNAPSHOT_SOURCE_RECORDS,
  } = await import("../src/lib/college-universe/football-import-gates");
  const payload = JSON.parse(readFileSync(SNAPSHOT_PATH, "utf8")) as unknown;
  const parsed = parseSearchableFootballUniverse(payload);
  if (!parsed.ok) throw new Error(parsed.error);

  const sourceCounts = Object.fromEntries(
    parsed.snapshot.sources.map((source) => [
      source.provider,
      parsed.snapshot.programs.filter((row) => row.sourceProvider === source.provider).length,
    ]),
  );
  console.log(
    JSON.stringify({
      releaseVersion: parsed.snapshot.releaseVersion,
      snapshotSourceRecords: parsed.snapshot.programs.length,
      sourceCounts,
      dryRun: !process.argv.includes("--import"),
    }),
  );

  if (!process.argv.includes("--import")) return;
  if (!isDbConfigured()) throw new Error("DATABASE_URL missing");
  if (process.argv.includes("--p3-qa")) {
    assertP3QaCatalogTarget(process.env.DATABASE_URL!.trim());
  }

  const { createDrizzleCollegeUniverseStore } = await import(
    "../src/lib/college-universe/store-drizzle"
  );
  const store = createDrizzleCollegeUniverseStore();
  const result = await ingestSearchableFootballUniverse(store, payload);
  if (result.unresolvedSourceRecords > 0 || result.missingSourceIdentities > 0) {
    throw new Error(
      `SEARCHABLE_FOOTBALL_IMPORT_INCOMPLETE missing=${result.missingSourceIdentities} unresolved=${result.unresolvedSourceRecords}`,
    );
  }

  const [stored, mappings, institutions] = await Promise.all([
    store.listPrograms({ sport: "football", publishedOnly: true }),
    store.listProgramSources(),
    store.listInstitutions(),
  ]);
  const inventory = inventoryFootballUniverse({
    snapshotSourceRecords: parsed.snapshot.programs.length,
    snapshotIdentities: parsed.snapshot.programs.map((row) => ({
      sourceProvider: row.sourceProvider,
      sourceProgramKey: row.sourceProgramKey,
    })),
    mappings,
    programs: stored,
    institutionsById: new Map(institutions.map((row) => [row.id, row])),
    unresolvedSourceRecords: result.unresolvedSourceRecords,
  });
  assertFootballSourceGates(inventory);
  console.log(
    JSON.stringify({
      code: "SEARCHABLE_FOOTBALL_IMPORT_OK",
      snapshotSourceRecords: SEARCHABLE_FOOTBALL_SNAPSHOT_SOURCE_RECORDS,
      sourceMappings: inventory.sourceMappings,
      distinctPublishedFootballPrograms: inventory.distinctPublishedFootballPrograms,
      recommendationEligiblePrograms: inventory.recommendationEligiblePrograms,
      multiSourceOverlayCount: inventory.multiSourceOverlayCount,
      unresolvedSourceRecords: inventory.unresolvedSourceRecords,
      missingSourceMappings: inventory.missingSourceMappings,
      sourceMappingsByProvider: inventory.sourceMappingsByProvider,
    }),
  );
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "football_import_failed";
  console.error(JSON.stringify({ error: message.slice(0, 500) }));
  process.exit(1);
});
