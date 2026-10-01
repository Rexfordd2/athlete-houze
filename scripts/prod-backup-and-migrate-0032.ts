/**
 * Production backup + additive authenticated athlete-link backfill 0032.
 * Never prints DATABASE_URL. Does not rerun football import or 0028/0029.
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
const TAG = "0032_authenticated_athlete_link_backfill";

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
  const file = path.join(BACKUP_DIR, `neondb-pre-0032-${stamp}.dump`);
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
  console.log(`pending_migration=${TAG}`);

  const sql = postgres(url, { max: 1, ssl: "require", connect_timeout: 20 });
  try {
    const prereq = await sql<{ column_name: string }[]>`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'users'
        AND column_name = 'active_athlete_id'
    `;
    if (prereq.length === 0) {
      throw new Error("REFUSE: apply 0030 before 0032 (users.active_athlete_id missing)");
    }
    const setupCols = await sql<{ column_name: string }[]>`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'athletes'
        AND column_name IN ('classification', 'position_code', 'home_state')
    `;
    if (setupCols.length < 3) {
      throw new Error("REFUSE: apply 0031 before 0032 (canonical athlete columns missing)");
    }

    const body = readFileSync(path.join("src/db/migrations", `${TAG}.sql`), "utf8");
    if (/DROP TABLE/i.test(body)) throw new Error("REFUSE: 0032 contains DROP TABLE");
    if (/DELETE FROM\s+(athletes|users)/i.test(body)) {
      throw new Error("REFUSE: 0032 deletes athlete or user rows");
    }
    if (body.includes("0028") || body.includes("0029")) {
      throw new Error("REFUSE: 0032 must not rerun 0028/0029");
    }
    const hash = createHash("sha256").update(body).digest("hex");
    const stamped = await sql<{ c: number }[]>`
      select count(*)::int as c from drizzle.__drizzle_migrations where hash=${hash}
    `;
    if ((stamped[0]?.c ?? 0) > 0) {
      console.log("PROD_0032_MIGRATE_SKIPPED already_applied");
      return;
    }

    const backupFile = createBackup(url);
    console.log(`restore_point=${backupFile}`);

    const statements = body
      .split(/-->\s*statement-breakpoint/)
      .map((part) => part.trim())
      .filter(Boolean);
    console.log(`apply=${TAG} statements=${statements.length}`);
    for (const statement of statements) {
      await sql.unsafe(statement);
    }
    await sql`
      insert into drizzle.__drizzle_migrations (hash, created_at)
      values (${hash}, ${Date.now()})
    `;
    console.log(`journal_stamp=${TAG}`);
    console.log("PROD_0032_MIGRATE_OK");
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error) => {
  console.error("PROD_0032_MIGRATE_FAIL:", error instanceof Error ? error.message : error);
  process.exit(1);
});
