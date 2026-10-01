/**
 * Production backup + additive FitMap migrations 0021–0024.
 * Never prints DATABASE_URL. Does not set LEGAL_* or change guardian gates.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import postgres from "postgres";

dotenv.config({ path: ".env.local" });
dotenv.config();

const EXPECTED_FINGERPRINT = "b4854b7d4dcf";
const EXPECTED_DB = "neondb";
const EXPECTED_JOURNAL_BEFORE = 21;
const PG_DUMP = "C:\\Program Files\\PostgreSQL\\18\\bin\\pg_dump.exe";
const BACKUP_DIR = path.join(
  process.env.USERPROFILE ?? process.cwd(),
  "Desktop",
  "athlete-houze-backups",
);

const TAGS = [
  "0021_recruiting_fitmap",
  "0022_recruiting_fitmap_foundation",
  "0023_recruiting_fitmap_research",
  "0024_recruiting_fitmap_family",
] as const;

const EXPECTED_TABLES = [
  "recruiting_fitmap_decisions",
  "recruiting_fitmap_program_profiles",
  "recruiting_fitmap_program_seasons",
  "recruiting_fitmap_staff_tenures",
  "recruiting_fitmap_system_evidence",
  "recruiting_fitmap_preference_sets",
  "recruiting_fitmap_shortlist_entries",
  "recruiting_fitmap_evaluation_snapshots",
  "recruiting_fitmap_research_sources",
  "recruiting_fitmap_research_facts",
  "recruiting_fitmap_staff_change_events",
  "recruiting_fitmap_verification_queue",
  "recruiting_fitmap_family_workspaces",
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
  const file = path.join(BACKUP_DIR, `neondb-pre-0021-${stamp}.dump`);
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

async function applyTag(sql: ReturnType<typeof postgres>, tag: (typeof TAGS)[number]) {
  const body = readFileSync(path.join("src/db/migrations", `${tag}.sql`), "utf8");
  if (/"fit_score"/i.test(body)) {
    throw new Error(`${tag} contains a fit_score column`);
  }
  const statements = body
    .split(/-->\s*statement-breakpoint/)
    .map((part) => part.trim())
    .filter(Boolean);
  console.log(`apply=${tag} statements=${statements.length}`);
  for (const statement of statements) {
    await sql.unsafe(statement);
  }
  const hash = createHash("sha256").update(body).digest("hex");
  const existing = await sql<{ c: number }[]>`
    select count(*)::int as c from drizzle.__drizzle_migrations where hash=${hash}
  `;
  if ((existing[0]?.c ?? 0) === 0) {
    await sql`
      insert into drizzle.__drizzle_migrations (hash, created_at)
      values (${hash}, ${Date.now()})
    `;
    console.log(`journal_stamp=${tag}`);
  } else {
    console.log(`journal_stamp_existing=${tag}`);
  }
}

async function main() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL missing");
  const target = assertProduction(url);
  console.log("target_class=PASS");
  console.log(`host_fingerprint=${target.fingerprint}`);
  console.log(`db_name=${target.db}`);
  console.log(`legal_docs_configured=${Boolean(
    process.env.LEGAL_PRIVACY_VERSION &&
      process.env.LEGAL_TERMS_VERSION &&
      process.env.LEGAL_APPROVED_AT &&
      process.env.LEGAL_APPROVED_BY,
  )}`);
  console.log("legal_note=FitMap tables are additive. LEGAL_* remain unset; private onboarding stays fail-closed.");

  const sql = postgres(url, { max: 1, ssl: "require", connect_timeout: 20 });
  try {
    const journal = await sql<{ c: number }[]>`
      SELECT count(*)::int AS c FROM drizzle.__drizzle_migrations
    `;
    const count = journal[0]?.c ?? 0;
    console.log(`journal_before=${count}`);
    if (count !== EXPECTED_JOURNAL_BEFORE) {
      throw new Error(`REFUSE: expected journal ${EXPECTED_JOURNAL_BEFORE}, found ${count}`);
    }
    const existingFitmap = await sql<{ table_name: string }[]>`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name LIKE 'recruiting_fitmap%'
    `;
    if (existingFitmap.length > 0) {
      throw new Error(
        `REFUSE: FitMap tables already present: ${existingFitmap.map((row) => row.table_name).join(",")}`,
      );
    }

    const backupFile = createBackup(url);
    console.log(`restore_point=${backupFile}`);

    for (const tag of TAGS) {
      await applyTag(sql, tag);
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

    const after = await sql<{ c: number }[]>`
      SELECT count(*)::int AS c FROM drizzle.__drizzle_migrations
    `;
    console.log(`journal_after=${after[0]?.c ?? 0}`);
    if ((after[0]?.c ?? 0) !== EXPECTED_JOURNAL_BEFORE + TAGS.length) {
      throw new Error("journal count after migrate is unexpected");
    }
    console.log("PROD_0021_0024_MIGRATE_OK");
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error) => {
  console.error(
    "PROD_0021_0024_MIGRATE_FAIL:",
    error instanceof Error ? error.message : error,
  );
  process.exit(1);
});
