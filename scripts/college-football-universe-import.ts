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
  if (args[0] === "server-only") return {};
  return originalLoad.apply(this, args);
};

import { isDbConfigured } from "../src/lib/deployment";
import { parseSearchableFootballUniverse, ingestSearchableFootballUniverse } from "../src/lib/college-universe/searchable-football-universe";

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

async function main() {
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
      searchablePrograms: parsed.snapshot.programs.length,
      sourceCounts,
      dryRun: !process.argv.includes("--import"),
    }),
  );

  if (!process.argv.includes("--import")) return;
  if (!isDbConfigured()) throw new Error("DATABASE_URL missing");

  const { createDrizzleCollegeUniverseStore } = await import(
    "../src/lib/college-universe/store-drizzle"
  );
  const store = createDrizzleCollegeUniverseStore();
  const result = await ingestSearchableFootballUniverse(store, payload);
  if (result.unresolved > 0 || result.searchablePrograms !== result.imported) {
    throw new Error(
      `SEARCHABLE_FOOTBALL_IMPORT_INCOMPLETE imported=${result.imported} searchable=${result.searchablePrograms} unresolved=${result.unresolved}`,
    );
  }

  const stored = await store.listPrograms({ sport: "football", publishedOnly: true });
  const required = parsed.snapshot.programs.map(
    (row) => `${row.sourceProvider}|${row.sourceProgramKey}`,
  );
  const storedKeys = new Set(
    stored
      .filter((row) => row.sourceProvider && row.sourceProgramKey)
      .map((row) => `${row.sourceProvider}|${row.sourceProgramKey}`),
  );
  const missing = required.filter((key) => !storedKeys.has(key));
  if (missing.length > 0) {
    throw new Error(`SEARCHABLE_FOOTBALL_POSTCHECK_FAILED missing=${missing.length}`);
  }
  console.log(
    JSON.stringify({
      code: "SEARCHABLE_FOOTBALL_IMPORT_OK",
      ...result,
      storedFootballPrograms: stored.length,
    }),
  );
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "football_import_failed";
  console.error(JSON.stringify({ error: message.slice(0, 500) }));
  process.exit(1);
});
