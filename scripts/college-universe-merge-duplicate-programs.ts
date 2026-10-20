/**
 * Merge duplicate athletic programs (same institution, sport, gender and
 * designation). Dry run by default; `--apply` writes. Refuses any database not
 * asserted non-production. Never prints DATABASE_URL.
 *
 *   PREVIEW_DATABASE_ASSERTION=confirmed_non_production \
 *     npx tsx scripts/college-universe-merge-duplicate-programs.ts [--apply]
 */
import Module from "node:module";
import {
  PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT,
  isClassifiedProductionDatabase,
  previewDatabaseAssertionAccepted,
} from "../src/lib/deployment/preview-environment";

const moduleLoad = Module as unknown as { _load: (...args: unknown[]) => unknown };
const originalLoad = moduleLoad._load;
moduleLoad._load = function (...args: unknown[]) {
  if (args[0] === "server-only") return {};
  return originalLoad.apply(this, args);
};

async function main() {
  const url = process.env.DATABASE_URL?.trim() ?? "";
  if (!url) throw new Error("DATABASE_URL is not set");
  if (!previewDatabaseAssertionAccepted(process.env.PREVIEW_DATABASE_ASSERTION)) {
    throw new Error("Refused: PREVIEW_DATABASE_ASSERTION must confirm a non-production database");
  }
  if (
    isClassifiedProductionDatabase(
      url,
      process.env.PRODUCTION_DATABASE_HOST_FINGERPRINT ??
        PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT,
    )
  ) {
    throw new Error("Refused: DATABASE_URL is classified as production");
  }

  const { getDb } = await import("../src/db/client");
  const { applyDuplicateProgramMerge, planDuplicateProgramMerge } = await import(
    "../src/lib/college-universe/merge-duplicate-programs"
  );
  const db = getDb();
  const report = await planDuplicateProgramMerge(db);
  const apply = process.argv.includes("--apply");
  const result = apply ? await applyDuplicateProgramMerge(db, report) : null;
  console.log(
    JSON.stringify(
      {
        mode: apply ? "apply" : "dry-run",
        groupsToMerge: report.merge.length,
        duplicateRows: report.merge.reduce((n, group) => n + group.duplicateIds.length, 0),
        skipped: report.skipped,
        result,
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "merge failed");
  process.exit(1);
});
