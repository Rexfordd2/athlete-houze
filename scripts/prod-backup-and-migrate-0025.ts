/**
 * Production backup + additive college-universe migration 0025.
 * Never prints DATABASE_URL. Does not set LEGAL_* or change guardian gates.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync } from "node:fs";
import path from "path";
import dotenv from "dotenv";
import postgres from "postgres";

dotenv.config({ path: ".env.local" });
dotenv.config();

const EXPECTED_FINGERPRINT = "b4854b7d4dcf";
const EXPECTED_DB = "neondb";
const PG_DUMP = "C:\\Program Files\\PostgreSQL\\18\\bin\\pg_dump.exe";
const BACKUP_DIR = path.join(
  process.env.USERPROFILE ?? process.cwd(),
  "Desktop",
  "athlete-houze-backups",
);
const TAG = "0025_college_universe";
const EXPECTED_TABLES = [
  "college_universe_institutions",
  "college_universe_campuses",
  "college_universe_aliases",
  "college_universe_memberships",
  "college_universe_athletic_programs",
  "college_universe_program_seasons",
  "college_universe_source_facts",
  "college_universe_reconciliation_exceptions",
  "college_universe_import_jobs",
  "college_universe_import_snapshots",
  "college_universe_research_saves",
  "college_universe_verification_requests",
];

function classify(url: string) {
  const parsed = new URL(url);
  return {
    host: parsed.host,
    db: (parsed.pathname || "").replace(/^\//, "").split("/")[0] || "",
    fingerprint: createHash("sha256").update(parsed.host).digest("hex").slice(0, 12),
  };
}

function assertProduction(url: string) {
  const { host, db, fingerprint } = classify(url);
  if (host.startsWith("localhost") || host.startsWith("127.0.0.1")) {
    throw new Error("REFUSE: loopback is not production");
  }
  if (!host.includes("neon.tech")) {
    throw new Error("REFUSE: host is not Neon production class");
  }
  if (fingerprint !== EXPECTED_FINGERPRINT) {
    throw new Error(`REFUSE: host fingerprint ${fingerprint} != ${EXPECTED_FINGERPRINT}`);
  }
  if (db !== EXPECTED_DB) {
    throw new Error("REFUSE: unexpected database name");
  }
  return { host, db, fingerprint };
}

function createBackup(url: string): string {
  mkdirSync(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = path.join(BACKUP_DIR, `neondb-pre-0025-${stamp}.dump`);
  const result = spawnSync(
    PG_DUMP,
    ["--format=custom", "--no-owner", "--no-acl", `--file=${file}`, url],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  if (result.status !== 0) {
    const err = result.stderr?.toString("utf8") ?? "pg_dump failed";
    throw new Error(`BACKUP_FAIL: ${err.slice(0, 300)}`);
  }
  const bytes = statSync(file).size;
  if (bytes < 1024) throw new Error("BACKUP_FAIL: dump file too small");
  console.log(`backup_file=${file}`);
  console.log(`backup_bytes=${bytes}`);
  return file;
}

async function main() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL missing");
  const target = assertProduction(url);
  console.log("target_class=PASS");
  console.log(`host_fingerprint=${target.fingerprint}`);
  console.log(`db_name=${target.db}`);
  console.log("pending_migration=0025_college_universe");

  const sql = postgres(url, { max: 1, ssl: "require", connect_timeout: 20 });
  try {
    const existing = await sql<{ table_name: string }[]>`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = 'college_universe_institutions'
    `;
    if (existing.length > 0) {
      console.log("table_college_universe_institutions=already_present");
      console.log("PROD_0025_MIGRATE_SKIPPED");
      return;
    }

    const backupFile = createBackup(url);
    console.log(`restore_point=${backupFile}`);

    const body = readFileSync(path.join("src/db/migrations", `${TAG}.sql`), "utf8");
    if (/DROP TABLE/i.test(body)) throw new Error("REFUSE: 0025 contains DROP TABLE");
    const statements = body
      .split(/-->\s*statement-breakpoint/)
      .map((part) => part.trim())
      .filter(Boolean);
    console.log(`apply=${TAG} statements=${statements.length}`);
    for (const statement of statements) {
      await sql.unsafe(statement);
    }
    const hash = createHash("sha256").update(body).digest("hex");
    const stamped = await sql<{ c: number }[]>`
      select count(*)::int as c from drizzle.__drizzle_migrations where hash=${hash}
    `;
    if ((stamped[0]?.c ?? 0) === 0) {
      await sql`
        insert into drizzle.__drizzle_migrations (hash, created_at)
        values (${hash}, ${Date.now()})
      `;
      console.log(`journal_stamp=${TAG}`);
    }

    for (const table of EXPECTED_TABLES) {
      const row = await sql<{ exists: boolean }[]>`
        select exists(
          select 1 from information_schema.tables
          where table_schema='public' and table_name=${table}
        ) as exists
      `;
      if (!row[0]?.exists) throw new Error(`Missing table: ${table}`);
      console.log(`table=${table} PASS`);
    }
    console.log("PROD_0025_MIGRATE_OK");
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error) => {
  console.error("PROD_0025_MIGRATE_FAIL:", error instanceof Error ? error.message : error);
  process.exit(1);
});
