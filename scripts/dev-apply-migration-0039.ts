/**
 * Development-only application of migration 0039.
 *
 * Reads DEV_MIGRATION_0039_DATABASE_URL only. It does not load .env.local and
 * it does not honor a production migration confirmation. A journal row is not
 * the success condition.
 */
import {
  DEV_MIGRATION_0039_CONFIRMATION,
  evaluateDevMigration0039,
  formatSafeTarget,
} from "../src/lib/deployment/migration-0039";
import { applyMigration0039, openDevSql } from "../src/lib/recruiting-transfer/dev-database";

function fail(reasons: readonly string[]): never {
  console.error("\n0039 development apply: REFUSED");
  for (const reason of reasons) console.error(`  - ${reason}`);
  console.error("no production confirmation can authorize this script");
  process.exit(1);
}

async function main(): Promise<void> {
  const decision = evaluateDevMigration0039({
    databaseUrl: process.env.DEV_MIGRATION_0039_DATABASE_URL,
    confirmation: process.env.DEV_MIGRATION_0039_CONFIRMATION,
  });

  if (!decision.allowed || !decision.target) fail(decision.reasons);

  console.error("0039 development apply: target accepted");
  for (const line of formatSafeTarget(decision.target)) {
    console.error(`  ${line}`);
  }
  console.error(`confirmation: ${DEV_MIGRATION_0039_CONFIRMATION}`);

  const sql = openDevSql(process.env.DEV_MIGRATION_0039_DATABASE_URL!.trim());
  try {
    const proof = await applyMigration0039(sql);
    console.log(
      JSON.stringify({
        ok: true,
        journalUsedAsProof: proof.journalUsedAsProof,
        tables: proof.tables,
        writeProbeRolledBack: proof.writeProbeRolledBack,
        journalTagsSeen: proof.journalTagsSeen.length,
      }),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "apply failed";
    console.error(`0039 development apply: FAIL ${message}`);
    process.exit(1);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "apply failed";
  console.error(`0039 development apply: FAIL ${message}`);
  process.exit(1);
});
