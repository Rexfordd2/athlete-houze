/**
 * Production backup + 0028 program identity migration + official-source
 * searchable football import. Never prints DATABASE_URL or private ids.
 */
import Module from "node:module";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import postgres from "postgres";

const moduleLoad = Module as unknown as { _load: (...args: unknown[]) => unknown };
const originalLoad = moduleLoad._load;
moduleLoad._load = function (...args: unknown[]) {
  if (args[0] === "server-only") return {};
  return originalLoad.apply(this, args);
};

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
const TAG = "0028_college_football_program_identity";
const SNAPSHOT_PATH = path.join(
  "src",
  "lib",
  "college-universe",
  "fixtures",
  "college-football-programs-2026-09-03.json",
);

function classify(url: string) {
  const parsed = new URL(url);
  return {
    host: parsed.host,
    db: (parsed.pathname || "").replace(/^\//, "").split("/")[0] || "",
    fingerprint: createHash("sha256").update(parsed.host).digest("hex").slice(0, 12),
  };
}

function assertProduction(url: string) {
  const target = classify(url);
  if (
    target.host.startsWith("localhost") ||
    target.host.startsWith("127.0.0.1") ||
    !target.host.includes("neon.tech") ||
    target.fingerprint !== EXPECTED_FINGERPRINT ||
    target.db !== EXPECTED_DB
  ) {
    throw new Error("REFUSE: unexpected production database target");
  }
  return target;
}

function createBackup(url: string): string {
  mkdirSync(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = path.join(BACKUP_DIR, `neondb-pre-0028-${stamp}.dump`);
  const result = spawnSync(
    PG_DUMP,
    ["--format=custom", "--no-owner", "--no-acl", `--file=${file}`, url],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  if (result.status !== 0) {
    throw new Error(
      `BACKUP_FAIL: ${(result.stderr?.toString("utf8") ?? "pg_dump failed").slice(0, 300)}`,
    );
  }
  if (statSync(file).size < 1024) throw new Error("BACKUP_FAIL: dump file too small");
  console.log(`backup_file=${file}`);
  return file;
}

async function main() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL missing");
  const target = assertProduction(url);
  console.log(`target=PASS fingerprint=${target.fingerprint} db=${target.db}`);

  const payload = JSON.parse(readFileSync(SNAPSHOT_PATH, "utf8")) as {
    programs: Array<{ sourceProvider: string; sourceProgramKey: string }>;
  };
  const sql = postgres(url, { max: 1, ssl: "require", connect_timeout: 20 });
  try {
    const [column] = await sql<{ exists: boolean }[]>`
      select exists(
        select 1
        from information_schema.columns
        where table_schema='public'
          and table_name='college_universe_athletic_programs'
          and column_name='source_program_key'
      ) as exists
    `;
    let existingSourceRows = 0;
    if (column?.exists) {
      const [row] = await sql<{ count: number }[]>`
        select count(*)::int as count
        from college_universe_athletic_programs
        where source_provider is not null and source_program_key is not null
      `;
      existingSourceRows = row?.count ?? 0;
    }
    if (column?.exists && existingSourceRows >= payload.programs.length) {
      console.log("PROD_0028_IMPORT_ALREADY_COMPLETE");
      return;
    }

    console.log(`pending_migration=${column?.exists ? "none" : TAG}`);
    console.log(`pending_source_programs=${payload.programs.length - existingSourceRows}`);
    const backupFile = createBackup(url);
    console.log(`restore_point=${backupFile}`);

    if (!column?.exists) {
      const body = readFileSync(path.join("src/db/migrations", `${TAG}.sql`), "utf8");
      if (/DROP TABLE/i.test(body)) throw new Error("REFUSE: 0028 contains DROP TABLE");
      const statements = body
        .split(/-->\s*statement-breakpoint/)
        .map((part) => part.trim())
        .filter(Boolean);
      for (const statement of statements) await sql.unsafe(statement);
      const hash = createHash("sha256").update(body).digest("hex");
      const stamped = await sql<{ count: number }[]>`
        select count(*)::int as count from drizzle.__drizzle_migrations where hash=${hash}
      `;
      if ((stamped[0]?.count ?? 0) === 0) {
        await sql`
          insert into drizzle.__drizzle_migrations (hash, created_at)
          values (${hash}, ${Date.now()})
        `;
      }
      console.log("migration=0028 PASS");
    }
  } finally {
    await sql.end({ timeout: 5 });
  }

  const { createDrizzleCollegeUniverseStore } = await import(
    "../src/lib/college-universe/store-drizzle"
  );
  const { ingestSearchableFootballUniverse } = await import(
    "../src/lib/college-universe/searchable-football-universe"
  );
  const store = createDrizzleCollegeUniverseStore();
  const result = await ingestSearchableFootballUniverse(store, payload);
  if (result.unresolved > 0 || result.searchablePrograms !== result.imported) {
    throw new Error(
      `IMPORT_INCOMPLETE imported=${result.imported} searchable=${result.searchablePrograms} unresolved=${result.unresolved}`,
    );
  }
  const programs = await store.listPrograms({ sport: "football", publishedOnly: true });
  const storedKeys = new Set(
    programs
      .filter((row) => row.sourceProvider && row.sourceProgramKey)
      .map((row) => `${row.sourceProvider}|${row.sourceProgramKey}`),
  );
  const missing = payload.programs.filter(
    (row) => !storedKeys.has(`${row.sourceProvider}|${row.sourceProgramKey}`),
  );
  if (missing.length > 0) {
    throw new Error(`POSTCHECK_FAIL missing_source_programs=${missing.length}`);
  }
  console.log(
    JSON.stringify({
      code: "PROD_0028_MIGRATE_AND_IMPORT_OK",
      imported: result.imported,
      searchable: result.searchablePrograms,
      storedFootballPrograms: programs.length,
    }),
  );
}

main().catch((error) => {
  console.error(
    "PROD_0028_FAIL:",
    error instanceof Error ? error.message.slice(0, 500) : "unknown error",
  );
  process.exit(1);
});
