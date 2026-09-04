/**
 * Import a reviewed official football-sponsorship snapshot JSON file.
 * Unmatched programs are retained as reconciliation exceptions.
 *
 * Usage:
 *   npx tsx scripts/college-universe-football-snapshot-import.ts path/to/snapshot.json
 */
import Module from "node:module";
const moduleLoad = Module as unknown as { _load: (...args: unknown[]) => unknown };
const originalLoad = moduleLoad._load;
moduleLoad._load = function (...args: unknown[]) {
  if (args[0] === "server-only") return {};
  return originalLoad.apply(this, args);
};
import { readFileSync } from "node:fs";
import dotenv from "dotenv";
import { ingestFootballSponsorshipSnapshot } from "../src/lib/college-universe/football-sponsorship-snapshot";
import { getCollegeUniverseStore } from "../src/lib/college-universe/get-store";

dotenv.config({ path: ".env.local" });
dotenv.config();

async function main() {
  const file = process.argv[2];
  if (!file) {
    throw new Error("Provide a snapshot JSON path.");
  }
  const payload = JSON.parse(readFileSync(file, "utf8")) as unknown;
  const result = await ingestFootballSponsorshipSnapshot(getCollegeUniverseStore(), payload);
  console.log(
    JSON.stringify(
      {
        provider: result.provider,
        releaseVersion: result.releaseVersion,
        imported: result.imported,
        mapped: result.mapped,
        unresolved: result.unresolved,
        duplicates: result.duplicates,
        rejected: result.rejected,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message.slice(0, 500) : error);
  process.exit(1);
});
