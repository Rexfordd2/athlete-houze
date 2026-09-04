/**
 * Production backup + 0029 program-source mapping migration + corrected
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
const TAG = "0029_college_football_program_sources";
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
  const file = path.join(BACKUP_DIR, `neondb-pre-0029-${stamp}.dump`);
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

  const payload = JSON.parse(readFileSync(SNAPSHOT_PATH, "utf8")) as unknown;
  const sql = postgres(url, { max: 1, ssl: "require", connect_timeout: 20 });
  try {
    const [table] = await sql<{ exists: boolean }[]>`
      select exists(
        select 1
        from information_schema.tables
        where table_schema='public'
          and table_name='college_universe_athletic_program_sources'
      ) as exists
    `;
    let existingMappings = 0;
    if (table?.exists) {
      const [mappingCount] = await sql<{ count: number }[]>`
        select count(*)::int as count from college_universe_athletic_program_sources
      `;
      existingMappings = mappingCount?.count ?? 0;
    }
    console.log(`pending_migration=${table?.exists ? "none" : TAG}`);
    console.log(`existing_source_mappings=${existingMappings}`);
    const backupFile = createBackup(url);
    console.log(`restore_point=${backupFile}`);

    if (!table?.exists) {
      const body = readFileSync(path.join("src/db/migrations", `${TAG}.sql`), "utf8");
      if (/DROP TABLE/i.test(body)) throw new Error("REFUSE: 0029 contains DROP TABLE");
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
      console.log("migration=0029 PASS");
    } else {
      console.log("migration=0029 already_applied");
    }
  } finally {
    await sql.end({ timeout: 5 });
  }

  const { createDrizzleCollegeUniverseStore } = await import(
    "../src/lib/college-universe/store-drizzle"
  );
  const { ingestSearchableFootballUniverse, parseSearchableFootballUniverse } = await import(
    "../src/lib/college-universe/searchable-football-universe"
  );
  const {
    inventoryFootballUniverse,
    assertFootballSourceGates,
    assertPublishedFootballCount,
    SEARCHABLE_FOOTBALL_SNAPSHOT_SOURCE_RECORDS,
  } = await import("../src/lib/college-universe/football-import-gates");

  const parsed = parseSearchableFootballUniverse(payload);
  if (!parsed.ok) throw new Error(parsed.error);
  const store = createDrizzleCollegeUniverseStore();
  const result = await ingestSearchableFootballUniverse(store, payload);
  if (result.unresolvedSourceRecords > 0 || result.missingSourceIdentities > 0) {
    throw new Error(
      `IMPORT_INCOMPLETE mappings_missing=${result.missingSourceIdentities} unresolved=${result.unresolvedSourceRecords}`,
    );
  }

  const [programs, mappings, institutions] = await Promise.all([
    store.listPrograms({ sport: "football", publishedOnly: true }),
    store.listProgramSources(),
    store.listInstitutions(),
  ]);
  const inventory = inventoryFootballUniverse({
    snapshotSourceRecords: parsed.snapshot.programs.length,
    snapshotIdentities: parsed.snapshot.programs.map((row) => ({
      sourceProvider: row.sourceProvider,
      sourceProgramKey: row.sourceProgramKey,
    })),
    mappings,
    programs,
    institutionsById: new Map(institutions.map((row) => [row.id, row])),
    unresolvedSourceRecords: result.unresolvedSourceRecords,
  });
  assertFootballSourceGates(inventory);
  assertPublishedFootballCount(inventory);

  console.log(
    JSON.stringify({
      code: "PROD_0029_MIGRATE_AND_IMPORT_OK",
      snapshotSourceRecords: SEARCHABLE_FOOTBALL_SNAPSHOT_SOURCE_RECORDS,
      sourceMappings: inventory.sourceMappings,
      missingSourceMappings: inventory.missingSourceMappings,
      unresolvedSourceRecords: inventory.unresolvedSourceRecords,
      distinctPublishedFootballPrograms: inventory.distinctPublishedFootballPrograms,
      recommendationEligiblePrograms: inventory.recommendationEligiblePrograms,
      multiSourceOverlayCount: inventory.multiSourceOverlayCount,
      transitionalReviewPendingCount: inventory.transitionalReviewPendingCount,
      sourceMappingsByProvider: inventory.sourceMappingsByProvider,
      overlayResults: inventory.overlayResults,
      imported: result.sourceRecordsImported,
      created: result.created,
      updated: result.updated,
    }),
  );
}

main().catch((error) => {
  console.error(
    "PROD_0029_FAIL:",
    error instanceof Error ? error.message.slice(0, 500) : "unknown error",
  );
  process.exit(1);
});
