/**
 * P3 empty-database schema preparation.
 *
 * Replaces `scripts/preview-db-migrate.ts` for P3 without changing it. That
 * script drops the public schema and only accepts the frozen football-beta
 * preview host. This one never drops, truncates, or deletes: it refuses any
 * database that already has a table.
 *
 * Usage:
 *   tsx scripts/p3-empty-db-prepare.ts [--target=loopback|p3-neon-schema] [--p3-env-file=PATH] [--proof-only]
 *
 * `loopback` (default) accepts only 127.0.0.1/localhost. `p3-neon-schema`
 * additionally requires P3_NEON_ENDPOINT_ID, the direct host, and
 * P3_DATABASE_ASSERTION=confirmed_empty_p3_disposable. Run `--proof-only`
 * first on any hosted target; it opens a read-only transaction and stops.
 *
 * No env file is loaded unless named. Connection strings are never printed.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import dotenv from "dotenv";
import postgres from "postgres";
import {
  p3DatabaseTargetFailures,
  type P3DatabaseTargetMode,
} from "@/lib/deployment/p3-preview-isolation";
import { classifyMigrationTarget } from "@/lib/deployment/migration-target";

const EXPECTED_JOURNAL_HEAD = "0038_unified_operating_system";
const DEFERRED_MIGRATION_PREFIXES = ["0039_", "0040_", "0041_", "0042_"];
const MIN_CATALOG_ATTRIBUTES = 16;
const REQUIRED_TABLES = [
  "athletes",
  "users",
  "consent_records",
  "data_subject_requests",
  "athlete_user_relationships",
  "athlete_stakeholder_links",
  "athlete_stakeholder_invitations",
  "athlete_graph_attribute_definitions",
  "athlete_graph_evidence",
  "athlete_external_identities",
  "app_reports",
  "recruiting_board_sessions",
];
/** Tables that must hold zero rows after preparation: no person data is created. */
const MUST_BE_EMPTY = [
  "athletes",
  "users",
  "consent_records",
  "athlete_user_relationships",
  "athlete_external_identities",
  "app_reports",
];

function arg(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length);
}

function fail(code: "REFUSED" | "FAILED", lines: string[]): never {
  console.error(`P3_EMPTY_DB_${code}`);
  for (const line of lines) console.error(`  ${line}`);
  process.exit(code === "REFUSED" ? 2 : 1);
}

function migrationFiles(): string[] {
  return readdirSync("src/db/migrations").filter((name) => name.endsWith(".sql"));
}

function journalTags(): string[] {
  const journal = JSON.parse(readFileSync("src/db/migrations/meta/_journal.json", "utf8")) as {
    entries: { tag: string }[];
  };
  return journal.entries.map((entry) => entry.tag);
}

function preflightRepository(): void {
  const tags = journalTags();
  const problems: string[] = [];
  if (tags[tags.length - 1] !== EXPECTED_JOURNAL_HEAD) {
    problems.push(`journal head is not ${EXPECTED_JOURNAL_HEAD}`);
  }
  const deferred = migrationFiles().filter((name) =>
    DEFERRED_MIGRATION_PREFIXES.some((prefix) => name.startsWith(prefix)),
  );
  if (deferred.length > 0) problems.push(`deferred migrations present: ${deferred.join(", ")}`);
  for (const tag of tags) {
    if (!existsSync(`src/db/migrations/${tag}.sql`)) problems.push(`missing ${tag}.sql`);
  }
  if (problems.length > 0) fail("REFUSED", problems);
}

async function readOnlyIdentityProof(sql: ReturnType<typeof postgres>) {
  return sql.begin("read only", async (tx) => {
    const [identity] = await tx<{
      database: string;
      server: string | null;
      version: string;
      role: string;
      readOnly: string;
    }[]>`
      select current_database() as database,
             inet_server_addr()::text as server,
             current_setting('server_version') as version,
             current_user as role,
             current_setting('transaction_read_only') as "readOnly"
    `;
    const tables = await tx<{ schema: string; c: number }[]>`
      select table_schema as schema, count(*)::int as c
      from information_schema.tables
      where table_schema not in ('pg_catalog', 'information_schema')
        and table_schema not like 'pg_toast%'
      group by table_schema
      order by table_schema
    `;
    const [drizzleSchema] = await tx<{ exists: boolean }[]>`
      select exists(select 1 from information_schema.schemata where schema_name = 'drizzle') as exists
    `;
    const [types] = await tx<{ c: number }[]>`
      select count(*)::int as c
      from pg_type t join pg_namespace n on n.oid = t.typnamespace
      where n.nspname = 'public' and t.typtype = 'e'
    `;
    return {
      identity,
      tableCount: tables.reduce((sum, row) => sum + row.c, 0),
      tableSchemas: tables.map((row) => row.schema),
      drizzleSchemaExists: drizzleSchema.exists,
      publicEnumCount: types.c,
    };
  });
}

async function applyCatalogSeed(sql: ReturnType<typeof postgres>): Promise<number> {
  const raw = readFileSync("src/db/migrations/0015_athlete_graph_progressive.sql", "utf8");
  const inserts = raw
    .split(/-->\s*statement-breakpoint/)
    .map((statement) => statement.trim())
    .filter((statement) => /^INSERT\s+INTO/i.test(statement));
  if (inserts.length < 2) fail("FAILED", ["0015 catalog and audit INSERT statements not found"]);
  for (const statement of inserts) await sql.unsafe(statement);
  return inserts.length;
}

async function stampJournal(sql: ReturnType<typeof postgres>): Promise<string[]> {
  const tags = journalTags();
  await sql.unsafe(`CREATE SCHEMA drizzle`);
  await sql.unsafe(`
    CREATE TABLE drizzle.__drizzle_migrations (
      id SERIAL PRIMARY KEY,
      hash text NOT NULL,
      created_at bigint
    )
  `);
  for (const tag of tags) {
    const body = readFileSync(`src/db/migrations/${tag}.sql`, "utf8");
    const hash = createHash("sha256").update(body).digest("hex");
    await sql`insert into drizzle.__drizzle_migrations (hash, created_at) values (${hash}, ${Date.now()})`;
  }
  return tags;
}

async function verifyPrepared(sql: ReturnType<typeof postgres>) {
  const missing: string[] = [];
  for (const table of REQUIRED_TABLES) {
    const [row] = await sql<{ exists: boolean }[]>`
      select exists(
        select 1 from information_schema.tables where table_schema = 'public' and table_name = ${table}
      ) as exists
    `;
    if (!row.exists) missing.push(table);
  }
  if (missing.length > 0) fail("FAILED", [`missing tables: ${missing.join(", ")}`]);

  const counts: Record<string, number> = {};
  for (const table of MUST_BE_EMPTY) {
    const [row] = await sql<{ c: number }[]>`select count(*)::int as c from ${sql(table)}`;
    counts[table] = row.c;
  }
  const populated = Object.entries(counts).filter(([, c]) => c !== 0);
  if (populated.length > 0) {
    fail("FAILED", [`tables expected empty: ${populated.map(([t]) => t).join(", ")}`]);
  }

  const [catalog] = await sql<{ c: number }[]>`
    select count(*)::int as c from athlete_graph_attribute_definitions
  `;
  if (catalog.c < MIN_CATALOG_ATTRIBUTES) fail("FAILED", [`catalog attributes ${catalog.c}`]);
  const domains = await sql<{ e: string }[]>`
    select e.enumlabel as e from pg_enum e join pg_type t on t.oid = e.enumtypid
    where t.typname = 'athlete_graph_domain' order by e.enumsortorder
  `;
  if (domains.length !== 8) fail("FAILED", [`expected 8 graph domains, got ${domains.length}`]);
  const [stamped] = await sql<{ c: number }[]>`select count(*)::int as c from drizzle.__drizzle_migrations`;
  const [tables] = await sql<{ c: number }[]>`
    select count(*)::int as c from information_schema.tables where table_schema = 'public'
  `;
  return {
    publicTables: tables.c,
    emptyTableCounts: counts,
    catalogAttributes: catalog.c,
    graphDomains: domains.length,
    journalStamps: stamped.c,
  };
}

async function main() {
  const envFile = arg("p3-env-file");
  if (envFile) {
    if (/\.env(\.preview)?\.local$/.test(envFile) || envFile.endsWith(".env.production.release.local")) {
      fail("REFUSED", ["env file holds production or frozen preview settings; use a P3-only file"]);
    }
    dotenv.config({ path: envFile, override: true, quiet: true });
  }
  const mode = (arg("target") ?? "loopback") as P3DatabaseTargetMode;
  if (mode !== "loopback" && mode !== "p3-neon-schema") {
    fail("REFUSED", ["--target must be loopback or p3-neon-schema"]);
  }
  const url = process.env.DATABASE_URL?.trim();
  const failures = p3DatabaseTargetFailures(url, process.env, mode);
  if (failures.length > 0) fail("REFUSED", failures);
  preflightRepository();

  const target = classifyMigrationTarget(url!);
  console.log(`target mode: ${mode}`);
  console.log(`target classification: ${target?.classification ?? "unknown"}`);
  console.log(`target host fingerprint: ${target?.hostFingerprint ?? "(none)"}`);
  console.log(`target database: ${target?.database || "(none)"}`);

  const sql = postgres(url!, {
    max: 1,
    ssl: mode === "loopback" ? false : "require",
    onnotice: () => {},
    connect_timeout: 15,
  });
  try {
    const proof = await readOnlyIdentityProof(sql);
    console.log("read-only identity proof:");
    console.log(`  database: ${proof.identity.database}`);
    console.log(`  server address: ${proof.identity.server ?? "(socket)"}`);
    console.log(`  server version: ${proof.identity.version}`);
    console.log(`  transaction_read_only: ${proof.identity.readOnly}`);
    console.log(`  user tables: ${proof.tableCount}`);
    console.log(`  public enums: ${proof.publicEnumCount}`);
    console.log(`  drizzle schema present: ${proof.drizzleSchemaExists}`);
    if (proof.identity.readOnly !== "on") fail("FAILED", ["identity proof did not run read-only"]);
    if (proof.tableCount > 0 || proof.drizzleSchemaExists || proof.publicEnumCount > 0) {
      fail("REFUSED", [
        "database is not empty; P3 never wipes, resets, or reuses a populated database",
        `schemas with tables: ${proof.tableSchemas.join(", ") || "(none)"}`,
      ]);
    }
    console.log("emptiness: PASS");
    if (process.argv.includes("--proof-only")) {
      console.log("P3_EMPTY_DB_PROOF_ONLY_OK");
      return;
    }

    execFileSync("npx", ["drizzle-kit", "push", "--config=drizzle.p3.config.ts"], {
      stdio: ["ignore", "inherit", "inherit"],
      env: { ...process.env, DATABASE_URL: url, P3_DB_TARGET_MODE: mode },
    });
    console.log("schema push: PASS");
    console.log(`0015 catalog seed statements: ${await applyCatalogSeed(sql)}`);
    const tags = await stampJournal(sql);
    console.log(`journal stamped through: ${tags[tags.length - 1]} (${tags.length} entries)`);
    const verified = await verifyPrepared(sql);
    console.log(`verification: ${JSON.stringify(verified)}`);
    console.log("P3_EMPTY_DB_PREPARE_OK");
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  const url = process.env.DATABASE_URL?.trim();
  fail("FAILED", [url ? message.split(url).join("[redacted DATABASE_URL]") : message]);
});
