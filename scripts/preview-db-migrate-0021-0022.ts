/**
 * Apply ONLY FitMap migrations 0021 + 0022 to the isolated preview DB.
 * Additive CREATE TABLE IF NOT EXISTS. Does not wipe schema. Does not touch production.
 * Uses .env.preview.local exclusively.
 */
import dotenv from "dotenv";
import { PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT } from "@/lib/deployment/preview-environment";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";

dotenv.config({ path: ".env.preview.local", override: true });

const PROD_HOST =
  process.env.PRODUCTION_DATABASE_HOST_FINGERPRINT?.trim().toLowerCase() ??
  PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT;
const EXPECTED_DB = "athlete_houze_football_beta_preview";
const EXPECTED_HOST_FRAGMENT = "ep-spring-base-atxgcqmq";

const TAGS = ["0021_recruiting_fitmap", "0022_recruiting_fitmap_foundation"] as const;

const EXPECTED_TABLES = [
  "recruiting_fitmap_decisions",
  "recruiting_fitmap_program_profiles",
  "recruiting_fitmap_program_seasons",
  "recruiting_fitmap_staff_tenures",
  "recruiting_fitmap_system_evidence",
  "recruiting_fitmap_preference_sets",
  "recruiting_fitmap_shortlist_entries",
  "recruiting_fitmap_evaluation_snapshots",
];

function classifyUrl(url: string) {
  const u = new URL(url.replace(/^postgresql:/i, "http:"));
  const host = u.hostname.toLowerCase();
  const db = (u.pathname || "").replace(/^\//, "").split("/")[0] || "";
  return { host, db };
}

function assertPreviewOnly(url: string) {
  const { host, db } = classifyUrl(url);
  if (db !== EXPECTED_DB) throw new Error(`REFUSE: unexpected db name`);
  if (!host.includes(EXPECTED_HOST_FRAGMENT)) {
    throw new Error("REFUSE: host is not football-beta preview project");
  }
  if (host === PROD_HOST || host.includes("ep-rough-shadow-adoal8x9")) {
    throw new Error("REFUSE: classified as production");
  }
  if (process.env.PREVIEW_DATABASE_ASSERTION !== "confirmed_non_production") {
    throw new Error("REFUSE: missing PREVIEW_DATABASE_ASSERTION");
  }
  if (process.env.APP_ENV !== "preview") {
    throw new Error("REFUSE: APP_ENV must be preview");
  }
  return { host, db };
}

async function applyTag(
  sql: ReturnType<typeof postgres>,
  tag: (typeof TAGS)[number],
) {
  const body = readFileSync(`src/db/migrations/${tag}.sql`, "utf8");
  if (/"fit_score"/i.test(body)) {
    throw new Error(`${tag} contains a fit_score column`);
  }
  const statements = body
    .split(/-->\s*statement-breakpoint/)
    .map((s) => s.trim())
    .filter(Boolean);

  console.log(`\n--- Applying ${tag} (${statements.length} statements) ---`);
  for (const stmt of statements) {
    await sql.unsafe(stmt);
  }

  const hash = createHash("sha256").update(body).digest("hex");
  await sql.unsafe(`CREATE SCHEMA IF NOT EXISTS drizzle`);
  await sql.unsafe(`
    CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (
      id SERIAL PRIMARY KEY,
      hash text NOT NULL,
      created_at bigint
    );
  `);
  const existing = await sql<{ c: number }[]>`
    select count(*)::int as c from drizzle.__drizzle_migrations where hash=${hash}
  `;
  if ((existing[0]?.c ?? 0) === 0) {
    await sql`
      insert into drizzle.__drizzle_migrations (hash, created_at)
      values (${hash}, ${Date.now()})
    `;
    console.log(`journal stamp ${tag}: PASS`);
  } else {
    console.log(`journal stamp ${tag}: already present`);
  }
}

async function main() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL missing in .env.preview.local");
  const { host, db } = assertPreviewOnly(url);
  console.log("Target classification: PASS");
  console.log(`  host: ${host}`);
  console.log(`  db: ${db}`);

  const sql = postgres(url, { max: 1, ssl: "require" });
  try {
    for (const tag of TAGS) {
      await applyTag(sql, tag);
    }

    for (const table of EXPECTED_TABLES) {
      const r = await sql<{ exists: boolean }[]>`
        select exists(
          select 1 from information_schema.tables
          where table_schema='public' and table_name=${table}
        ) as exists
      `;
      if (!r[0]?.exists) throw new Error(`Missing table: ${table}`);
      console.log(`table ${table}: PASS`);
    }

    console.log("\nPREVIEW_0021_0022_MIGRATE_OK");
    console.log("method=additive_sql_only");
    console.log("latest=0022_recruiting_fitmap_foundation");
    console.log(
      "rollback=DROP TABLE recruiting_fitmap_evaluation_snapshots, recruiting_fitmap_shortlist_entries, recruiting_fitmap_preference_sets, recruiting_fitmap_system_evidence, recruiting_fitmap_staff_tenures, recruiting_fitmap_program_seasons, recruiting_fitmap_program_profiles, recruiting_fitmap_decisions",
    );
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error(
    "PREVIEW_0021_0022_MIGRATE_FAIL:",
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
});
