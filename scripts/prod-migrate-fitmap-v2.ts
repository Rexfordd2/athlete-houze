#!/usr/bin/env tsx
/**
 * FitMap v2 production migrator — 0033–0037 only.
 *
 * Never runs 0020 or 0028–0032. Never uses drizzle-kit migrate.
 * Never prints DATABASE_URL. Default is dry-run (zero writes).
 *
 * Production dry-run:
 *   DATABASE_URL="<direct neondb url>" npx tsx scripts/prod-migrate-fitmap-v2.ts
 *
 * Production apply (future change window only):
 *   FITMAP_V2_PRODUCTION_CHANGE_APPROVED=true \
 *   FITMAP_V2_RESTORE_POINT="<neon snapshot or branch id>" \
 *   DATABASE_URL="<direct neondb url>" \
 *   npx tsx scripts/prod-migrate-fitmap-v2.ts --apply
 *
 * Rehearsal apply (temporary branch copied from production; never production host):
 *   FITMAP_V2_REHEARSAL_PROJECT_ID=spring-king-25884763 \
 *   FITMAP_V2_REHEARSAL_PARENT_BRANCH_ID=br-wispy-mud-adomcgko \
 *   FITMAP_V2_REHEARSAL_BRANCH_ID=<temp> \
 *   FITMAP_V2_REHEARSAL_HOST=<temp direct host> \
 *   DATABASE_URL="<rehearsal direct url>" \
 *   npx tsx scripts/prod-migrate-fitmap-v2.ts --rehearsal --apply
 */
import postgres from "postgres";
import {
  FITMAP_V2_MIGRATION_TAGS,
  MigratorRefuseError,
  applyFitmapV2Plan,
  assertNoSecretLeak,
  assertProductionAuthorization,
  assertProductionDirectTarget,
  assertRehearsalDirectTarget,
  loadMigrationFile,
  parseMigratorArgs,
  redactSecrets,
  runFitmapV2Plan,
  safeTargetLog,
  type MigratorDb,
  type SchemaSnapshot,
} from "@/lib/ops/fitmap-v2-production-migrator";

function envFlag(name: string): boolean {
  const raw = process.env[name]?.trim().toLowerCase();
  return raw === "true" || raw === "1" || raw === "yes";
}

async function readSnapshot(sql: ReturnType<typeof postgres>): Promise<SchemaSnapshot> {
  const tables = await sql<{ table_name: string }[]>`
    select table_name from information_schema.tables where table_schema = 'public'
  `;
  const columns = await sql<{ table_name: string; column_name: string }[]>`
    select table_name, column_name
    from information_schema.columns
    where table_schema = 'public'
  `;
  const checks = await sql<{ conname: string }[]>`
    select conname from pg_constraint where contype = 'c'
  `;
  const hashes = await sql<{ hash: string }[]>`
    select hash from drizzle.__drizzle_migrations
  `;
  return {
    tables: new Set(tables.map((row) => row.table_name)),
    columns: new Set(columns.map((row) => `${row.table_name}.${row.column_name}`)),
    checks: new Set(checks.map((row) => row.conname)),
    journalHashes: new Set(hashes.map((row) => row.hash.toLowerCase())),
  };
}

function createDb(sql: ReturnType<typeof postgres>): MigratorDb {
  return {
    readSnapshot: () => readSnapshot(sql),
    async applyMigration(file) {
      await sql.begin(async (tx) => {
        for (const statement of file.statements) {
          await tx.unsafe(statement);
        }
        await tx`
          insert into drizzle.__drizzle_migrations (hash, created_at)
          values (${file.hash}, ${Date.now()})
        `;
      });
    },
  };
}

async function main() {
  const args = parseMigratorArgs(process.argv.slice(2));
  const url = process.env.DATABASE_URL?.trim() ?? "";
  const mode = args.rehearsal ? "rehearsal" : "production";
  const target = args.rehearsal
    ? assertRehearsalDirectTarget(url, {
        projectId: process.env.FITMAP_V2_REHEARSAL_PROJECT_ID?.trim() ?? "",
        parentBranchId: process.env.FITMAP_V2_REHEARSAL_PARENT_BRANCH_ID?.trim() ?? "",
        branchId: process.env.FITMAP_V2_REHEARSAL_BRANCH_ID?.trim() ?? "",
        host: process.env.FITMAP_V2_REHEARSAL_HOST?.trim() ?? "",
      })
    : assertProductionDirectTarget(url);

  if (args.rehearsal && envFlag("FITMAP_V2_PRODUCTION_CHANGE_APPROVED")) {
    throw new MigratorRefuseError("REFUSE: production approval cannot be set in rehearsal mode");
  }
  if (!args.rehearsal) {
    assertProductionAuthorization(
      {
        approved: envFlag("FITMAP_V2_PRODUCTION_CHANGE_APPROVED"),
        restorePoint: process.env.FITMAP_V2_RESTORE_POINT?.trim() ?? "",
      },
      args.apply,
    );
  }

  const files = FITMAP_V2_MIGRATION_TAGS.map((tag) => loadMigrationFile(tag));
  for (const line of safeTargetLog(target, mode)) {
    assertNoSecretLeak(line, url);
    console.log(line);
  }
  console.log(`dry_run=${args.dryRun}`);
  console.log(`apply=${args.apply}`);
  if (!args.rehearsal && args.apply) {
    console.log(`restore_point_present=true`);
  }

  const sql = postgres(url, { max: 1, ssl: "require", connect_timeout: 30 });
  try {
    const ident = await sql<{ db: string }[]>`select current_database() as db`;
    if (ident[0]?.db !== target.database) {
      throw new MigratorRefuseError("REFUSE: connected database name mismatch");
    }
    const db = createDb(sql);
    const snapshot = await db.readSnapshot();
    console.log(`journal_count=${snapshot.journalHashes.size}`);
    const plans = await runFitmapV2Plan(files, snapshot);
    for (const plan of plans) {
      console.log(`${plan.tag} hash=${plan.hash.slice(0, 12)} action=${plan.action}`);
    }
    const pending = plans.filter((plan) => plan.action === "apply").map((plan) => plan.tag);
    const failed = plans.filter((plan) => plan.action === "fail");
    if (failed.length > 0) {
      throw new MigratorRefuseError(`FAIL ${failed[0].tag}: ${failed[0].reason}`);
    }
    console.log(`pending=${pending.join(",") || "none"}`);
    if (args.dryRun) {
      console.log("DRY_RUN_OK writes=0");
      return;
    }
    const result = await applyFitmapV2Plan(plans, files, db);
    const after = await db.readSnapshot();
    console.log(`applied=${result.applied.join(",") || "none"}`);
    console.log(`skipped=${result.skipped.join(",") || "none"}`);
    console.log(`journal_count_after=${after.journalHashes.size}`);
    for (const tag of result.applied) {
      const file = files.find((entry) => entry.tag === tag);
      if (!file || !after.journalHashes.has(file.hash)) {
        throw new MigratorRefuseError(`FAIL ${tag}: journal hash missing after apply`);
      }
    }
    console.log("FITMAP_V2_MIGRATE_OK");
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error) => {
  const message = redactSecrets(
    error instanceof Error ? error.message : "migrator failed",
    process.env.DATABASE_URL,
  );
  try {
    assertNoSecretLeak(message);
  } catch {
    console.error("FITMAP_V2_MIGRATE_FAIL: redacted error");
    process.exit(1);
  }
  console.error(`FITMAP_V2_MIGRATE_FAIL: ${message}`);
  process.exit(1);
});
