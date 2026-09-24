/**
 * Guarded runner for migration 0038 against production or a Neon clone.
 *
 * Deliberately does NOT shell out to drizzle-kit. Production's drizzle journal
 * was stamped by this script family rather than by drizzle-kit, so a replay
 * would re-execute already-applied migrations. This applies only 0038 and
 * stamps only 0038, both inside one transaction.
 *
 * Modes (exactly one):
 *   PRODUCTION_0038_CONFIRMATION=confirmed_production_0038   live production
 *   PRODUCTION_0038_REHEARSAL=confirmed_clone_rehearsal      Neon branch clone
 *
 * Rehearsal additionally requires PRODUCTION_0038_REHEARSAL_ENDPOINT_ID to
 * name the exact clone endpoint, so "any non-production Neon endpoint" is not
 * enough to run.
 *
 * Exactly one operation flag is required and there is no default:
 *
 *   npm run prod:migrate:0038:check    static + target validation, no connection
 *   npm run prod:migrate:0038:apply    the only mutating entry point
 *
 * Both scripts carry their own flag. Never document or rely on the forwarded
 * form, where the bare script is followed by a separator and the flag: npm.ps1
 * eats the separator under PowerShell, and before this runner failed closed
 * that silently turned the read-only gate into a migration. Invoked with no
 * operation, the runner now refuses before it touches the network.
 *
 * Never prints DATABASE_URL, passwords, or query parameters. pg_dump receives
 * its credentials through the child environment, never through argv.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import postgres from "postgres";
import {
  BASELINE_COUNT_TABLES,
  CHECK_ONLY_REFUSED_MARKER,
  MIGRATION_0038_APPLY_COMMAND,
  MIGRATION_0038_CHECK_COMMAND,
  MIGRATION_0038_FILE,
  MIGRATION_0038_FOREIGN_KEYS,
  MIGRATION_0038_INDEXES,
  MIGRATION_0038_PREREQUISITE_COLUMNS,
  MIGRATION_0038_PREREQUISITE_TABLES,
  MIGRATION_0038_TABLES,
  MIGRATION_0038_TAG,
  REFUSE_NO_OPERATION_MARKER,
  buildPgDumpChildEnv,
  buildPgDumpInvocation,
  canonicalizeMigrationBody,
  classifyMigrationState,
  compareCounts,
  evaluateCheckOnly,
  inspectMigrationSql,
  migrationBodySha256,
  resolveMigrationMode,
  resolveMigrationOperation,
  resolvePgDumpBinary,
  sanitizePgDumpError,
  splitMigrationStatements,
  validateJournalStampCount,
  verifyMigrationContent,
  type CountRow,
} from "@/lib/deployment/migration-0038";
import { formatMigrationTarget } from "@/lib/deployment/migration-target";

dotenv.config({ path: ".env.local" });
dotenv.config();

/**
 * Resolved at module scope, before anything that could connect or mutate is
 * even defined, so an argv-damaged invocation cannot reach a database.
 */
const OPERATION = resolveMigrationOperation(process.argv.slice(2));
if (!OPERATION.valid) {
  console.error(`\n=== ${MIGRATION_0038_TAG} runner ===`);
  console.error("operation: REFUSED");
  for (const reason of OPERATION.reasons) console.error(`  - ${reason}`);
  console.error(`\n  check:  ${MIGRATION_0038_CHECK_COMMAND}`);
  console.error(`  apply:  ${MIGRATION_0038_APPLY_COMMAND}`);
  console.error(`\n${REFUSE_NO_OPERATION_MARKER} (no connection opened, no changes made)`);
  process.exit(2);
}

const CHECK_ONLY = OPERATION.operation === "check";

const BACKUP_DIR = path.join(
  process.env.PROD_MIGRATION_BACKUP_DIR?.trim() ||
    path.join(process.env.USERPROFILE ?? process.env.HOME ?? process.cwd(), "Desktop"),
  "athlete-houze-backups",
);

function fail(message: string, reasons: readonly string[] = []): never {
  console.error(`\nPROD_0038_MIGRATE_FAIL: ${message}`);
  for (const reason of reasons) console.error(`  - ${reason}`);
  process.exit(1);
}

function refuseCheckOnly(reasons: readonly string[]): never {
  console.error("\ntarget check: REFUSE");
  for (const reason of reasons) console.error(`  - ${reason}`);
  console.error(`\n${CHECK_ONLY_REFUSED_MARKER} (no connection opened, no changes made)`);
  process.exit(1);
}

function readMigrationBody(): string {
  if (!existsSync(MIGRATION_0038_FILE)) {
    const reason = `migration file missing: ${MIGRATION_0038_FILE}`;
    if (CHECK_ONLY) refuseCheckOnly([reason]);
    fail(reason);
  }
  return readFileSync(MIGRATION_0038_FILE, "utf8");
}

function createBackup(connectionUrl: string, label: string): string {
  const resolution = resolvePgDumpBinary({
    explicit: process.env.PG_DUMP_BIN,
    pathHasPgDump:
      spawnSync("pg_dump", ["--version"], { shell: true }).status === 0,
    fileExists: existsSync,
    platform: process.platform,
  });
  if (!resolution.binary) fail(resolution.detail);
  console.log(`pg_dump source: ${resolution.source}`);

  mkdirSync(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = path.join(BACKUP_DIR, `${label}-pre-0038-${stamp}.dump`);

  const built = buildPgDumpInvocation({
    binary: resolution.binary,
    connectionUrl,
    outputFile: file,
  });
  if (!built.invocation) fail(`pg_dump connection parameters unusable: ${built.error}`);
  const invocation = built.invocation;
  const { PGHOST, PGPORT, PGDATABASE, PGSSLMODE } = invocation.credentialEnv;
  console.log(`pg_dump target: ${PGHOST}:${PGPORT}/${PGDATABASE} sslmode=${PGSSLMODE}`);
  console.log("pg_dump credentials: child environment (libpq), not argv");

  const result = spawnSync(invocation.binary, invocation.args, {
    stdio: ["ignore", "pipe", "pipe"],
    env: buildPgDumpChildEnv(process.env, invocation.credentialEnv),
  });
  if (result.error) {
    fail("pg_dump could not be executed", [
      sanitizePgDumpError(result.error.message, { secrets: invocation.secrets }),
    ]);
  }
  if (result.status !== 0) {
    const status =
      result.status === null ? `signal ${result.signal ?? "unknown"}` : String(result.status);
    fail(`pg_dump exited with status ${status}`, [
      `stderr (sanitized): ${sanitizePgDumpError(result.stderr?.toString("utf8"), {
        secrets: invocation.secrets,
      })}`,
    ]);
  }
  if (!existsSync(file)) fail("backup file was not created");
  const bytes = statSync(file).size;
  if (bytes < 4096) fail(`backup looks truncated (${bytes} bytes)`);

  console.log(`backup_file: ${file}`);
  console.log(`backup_bytes: ${bytes}`);
  return file;
}

async function main() {
  console.log(`=== ${MIGRATION_0038_TAG} runner ===`);
  console.log(`operation: ${OPERATION.operation === "check" ? "CHECK (no connection)" : "APPLY"}`);

  // --- 1. Static SQL safety, before any target or network work. ------------
  const body = canonicalizeMigrationBody(readMigrationBody());
  const inspection = inspectMigrationSql(body);
  console.log(`\n--- static SQL validation ---`);
  console.log(`statements: ${inspection.statementCount}`);
  const tally = inspection.classes.reduce<Record<string, number>>((acc, cls) => {
    acc[cls] = (acc[cls] ?? 0) + 1;
    return acc;
  }, {});
  for (const [cls, count] of Object.entries(tally)) console.log(`  ${cls}: ${count}`);
  // Check-only reports every reason at once, so it defers the exit to the gate.
  if (!inspection.safe && !CHECK_ONLY) {
    fail("migration body failed additive safety validation", inspection.violations);
  }
  console.log(`additive safety: ${inspection.safe ? "PASS" : "FAIL"}`);

  // --- 1b. The body must be the one that was rehearsed. --------------------
  const hash = migrationBodySha256(body);
  const content = verifyMigrationContent(body);
  console.log(`migration sha256: ${hash.slice(0, 16)}...`);
  console.log(`rehearsed content match: ${content.matches ? "PASS" : "FAIL"}`);
  if (!content.matches && !CHECK_ONLY) fail(content.reason);

  // --- 2. Target classification. -------------------------------------------
  const resolution = resolveMigrationMode({
    databaseUrl: process.env.DATABASE_URL,
    productionConfirmation: process.env.PRODUCTION_0038_CONFIRMATION,
    rehearsalConfirmation: process.env.PRODUCTION_0038_REHEARSAL,
    rehearsalEndpointId: process.env.PRODUCTION_0038_REHEARSAL_ENDPOINT_ID,
    productionHostFingerprint: process.env.PRODUCTION_DATABASE_HOST_FINGERPRINT,
  });

  console.log(`\n--- target ---`);
  console.log(`mode: ${resolution.mode ?? "(unresolved)"}`);
  if (resolution.target) {
    for (const line of formatMigrationTarget(resolution.target)) console.log(`  ${line}`);
  }

  if (CHECK_ONLY) {
    const outcome = evaluateCheckOnly({ inspection, resolution, content });
    if (!outcome.passed) refuseCheckOnly(outcome.reasons);
    console.log("\ntarget check: PASS");
    console.log(`\n${outcome.marker} (no connection opened, no changes made)`);
    return;
  }

  if (!resolution.allowed) fail("target refused", resolution.reasons);
  const mode = resolution.mode!;
  if (mode === "rehearsal") {
    console.log("\n*** REHEARSAL MODE — Neon clone, not live production ***");
  } else {
    console.log("\n*** PRODUCTION MODE ***");
  }

  const url = process.env.DATABASE_URL!.trim();
  const sql = postgres(url, { max: 1, ssl: "require", connect_timeout: 20 });

  try {
    // --- 3. Read-only prerequisites. ---------------------------------------
    console.log(`\n--- prerequisites ---`);
    for (const { table, column } of MIGRATION_0038_PREREQUISITE_COLUMNS) {
      const rows = await sql<{ n: number }[]>`
        select count(*)::int as n from information_schema.columns
        where table_schema='public' and table_name=${table} and column_name=${column}
      `;
      if ((rows[0]?.n ?? 0) === 0) fail(`missing FK prerequisite ${table}.${column}`);
      console.log(`  ${table}.${column}: present`);
    }
    for (const table of MIGRATION_0038_PREREQUISITE_TABLES) {
      const rows = await sql<{ n: number }[]>`
        select count(*)::int as n from information_schema.tables
        where table_schema='public' and table_name=${table}
      `;
      if ((rows[0]?.n ?? 0) === 0) {
        fail(`missing prerequisite table ${table} — apply migrations 0033–0037 first`);
      }
      console.log(`  ${table}: present`);
    }
    const journal = await sql<{ n: number }[]>`
      select count(*)::int as n from information_schema.tables
      where table_schema='drizzle' and table_name='__drizzle_migrations'
    `;
    if ((journal[0]?.n ?? 0) === 0) fail("drizzle.__drizzle_migrations is missing");
    console.log("  drizzle.__drizzle_migrations: present");

    // --- 4. Migration state. ------------------------------------------------
    const stamped = await sql<{ n: number }[]>`
      select count(*)::int as n from drizzle.__drizzle_migrations where hash=${hash}
    `;
    const journalStampCount = stamped[0]?.n ?? 0;
    const existing = await sql<{ table_name: string }[]>`
      select table_name from information_schema.tables
      where table_schema='public' and table_name in ${sql(MIGRATION_0038_TABLES as unknown as string[])}
    `;
    const state = classifyMigrationState({
      journalStampCount,
      existingTables: existing.map((r) => r.table_name),
    });

    console.log(`\n--- migration state ---`);
    console.log(`journal entries for this hash: ${journalStampCount} (exactly 1 required)`);
    console.log(`state: ${state.state}`);
    console.log(`detail: ${state.detail}`);

    if (state.state === "PARTIAL_OR_SUSPICIOUS") {
      fail("refusing to continue from an unexplained journal or schema state", [
        state.detail,
        state.presentTables.length > 0
          ? `already present: ${state.presentTables.join(", ")}`
          : "no 0038 tables present",
        "inspect the database manually; this runner never auto-repairs",
      ]);
    }

    if (state.state === "ALREADY_APPLIED") {
      const missing = await missingSchemaObjects(sql);
      if (missing.length > 0) {
        fail("hash is stamped but expected objects are missing", missing);
      }
      console.log(`journal: ${state.journalStamp.reason}`);
      console.log("schema verification: PASS");
      console.log("\nno backup taken, no DDL executed, no journal entry added");
      console.log(`PROD_0038_MIGRATE_ALREADY_APPLIED mode=${mode}`);
      return;
    }

    // --- 5. Baseline counts, then backup, then the transaction. -------------
    console.log(`\n--- baseline counts ---`);
    const before = await tableCounts(sql);
    for (const row of before) {
      console.log(`  ${row.table}: ${row.count === null ? "(absent)" : row.count}`);
    }

    console.log(`\n--- backup ---`);
    createBackup(url, mode === "production" ? "neondb" : "clone");

    const statements = splitMigrationStatements(body);
    console.log(`\n--- applying ${MIGRATION_0038_TAG} (${statements.length} statements, single transaction) ---`);
    await sql.begin(async (tx) => {
      for (const statement of statements) {
        await tx.unsafe(statement);
      }
      await tx`
        insert into drizzle.__drizzle_migrations (hash, created_at)
        values (${hash}, ${Date.now()})
      `;
    });
    console.log("commit: PASS (schema + journal stamp committed together)");

    // --- 6. Post-migration verification. ------------------------------------
    console.log(`\n--- schema verification ---`);
    const missing = await missingSchemaObjects(sql);
    if (missing.length > 0) fail("post-migration verification failed", missing);
    console.log(`tables: ${MIGRATION_0038_TABLES.length}/${MIGRATION_0038_TABLES.length} present`);
    console.log(`indexes: ${MIGRATION_0038_INDEXES.length}/${MIGRATION_0038_INDEXES.length} present`);
    console.log(`foreign keys: ${MIGRATION_0038_FOREIGN_KEYS.length}/${MIGRATION_0038_FOREIGN_KEYS.length} present`);

    const stampCount = await sql<{ n: number }[]>`
      select count(*)::int as n from drizzle.__drizzle_migrations where hash=${hash}
    `;
    const stampCheck = validateJournalStampCount(stampCount[0]?.n ?? 0);
    if (!stampCheck.valid) fail(stampCheck.reason);
    console.log(`journal: ${stampCheck.reason}`);

    console.log(`\n--- data preservation ---`);
    const after = await tableCounts(sql);
    const rows: CountRow[] = before.map((b) => ({
      table: b.table,
      before: b.count,
      after: after.find((a) => a.table === b.table)?.count ?? null,
    }));
    const comparison = compareCounts(rows);
    for (const row of comparison.rows) {
      console.log(
        `  ${row.table}: before=${row.before ?? "-"} after=${row.after ?? "-"} delta=${row.delta ?? "-"} ${row.result}`,
      );
    }
    if (!comparison.preserved) {
      fail("row counts changed during an additive migration", comparison.drifted);
    }
    console.log("data preservation: PASS");

    console.log(`\nPROD_0038_MIGRATE_OK mode=${mode}`);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

type Sql = ReturnType<typeof postgres>;

async function missingSchemaObjects(sql: Sql): Promise<string[]> {
  const missing: string[] = [];

  const tables = await sql<{ table_name: string }[]>`
    select table_name from information_schema.tables
    where table_schema='public' and table_name in ${sql(MIGRATION_0038_TABLES as unknown as string[])}
  `;
  const haveTables = new Set(tables.map((r) => r.table_name));
  for (const t of MIGRATION_0038_TABLES) if (!haveTables.has(t)) missing.push(`missing table ${t}`);

  const indexes = await sql<{ indexname: string }[]>`
    select indexname from pg_indexes
    where schemaname='public' and indexname in ${sql(MIGRATION_0038_INDEXES as unknown as string[])}
  `;
  const haveIndexes = new Set(indexes.map((r) => r.indexname));
  for (const i of MIGRATION_0038_INDEXES) if (!haveIndexes.has(i)) missing.push(`missing index ${i}`);

  const fks = await sql<{ conname: string }[]>`
    select conname from pg_constraint
    where contype='f' and conname in ${sql(MIGRATION_0038_FOREIGN_KEYS as unknown as string[])}
  `;
  const haveFks = new Set(fks.map((r) => r.conname));
  for (const f of MIGRATION_0038_FOREIGN_KEYS) if (!haveFks.has(f)) missing.push(`missing foreign key ${f}`);

  return missing;
}

async function tableCounts(sql: Sql): Promise<Array<{ table: string; count: number | null }>> {
  const out: Array<{ table: string; count: number | null }> = [];
  for (const table of BASELINE_COUNT_TABLES) {
    const exists = await sql<{ n: number }[]>`
      select count(*)::int as n from information_schema.tables
      where table_schema='public' and table_name=${table}
    `;
    if ((exists[0]?.n ?? 0) === 0) {
      out.push({ table, count: null });
      continue;
    }
    const rows = await sql.unsafe<{ c: number }[]>(
      `select count(*)::int as c from public."${table}"`,
    );
    out.push({ table, count: rows[0]?.c ?? null });
  }
  return out;
}

main().catch((error) => {
  console.error(
    "\nPROD_0038_MIGRATE_FAIL:",
    error instanceof Error ? error.message : String(error),
  );
  process.exit(1);
});
