/**
 * Apply ONLY Athlete Houze core migration 0038 to the isolated preview DB.
 * Additive CREATE TABLE / INDEX IF NOT EXISTS. Does not wipe schema.
 * Does not touch production. Does not belong in the FitMap 0033–0037 migrator.
 * Uses .env.preview.local exclusively.
 *
 * Schema changes MUST use DATABASE_URL_UNPOOLED (direct Neon host).
 * The runtime app continues to use pooled DATABASE_URL.
 */
import dotenv from "dotenv";
import { PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT } from "@/lib/deployment/preview-environment";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";

dotenv.config({ path: ".env.preview.local", override: true });

const EXPECTED_DB = "athlete_houze_football_beta_preview";
const EXPECTED_HOST_FRAGMENT = "ep-spring-base-atxgcqmq";
const EXPECTED_DIRECT_HOST =
  "ep-spring-base-atxgcqmq.c-9.us-east-1.aws.neon.tech";

function productionFingerprint(): string {
  const configured = process.env.PRODUCTION_DATABASE_HOST_FINGERPRINT?.trim().toLowerCase();
  // An inverted fingerprint that names the preview host must not classify
  // the preview database as production.
  if (configured && !configured.includes(EXPECTED_HOST_FRAGMENT)) {
    return configured;
  }
  return PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT;
}

const PROD_HOST = productionFingerprint();

const TAG = "0038_unified_operating_system";

const EXPECTED_TABLES = [
  "athlete_signals",
  "access_plans",
  "access_plan_entitlements",
  "access_grants",
  "billing_subscription_states",
  "campus_organizations",
  "campus_memberships",
  "campus_athlete_authorizations",
] as const;

const FORBIDDEN = [
  /DROP\s+TABLE/i,
  /TRUNCATE\s+/i,
  /DELETE\s+FROM/i,
  /fitmap_/i,
  /recruiting_fitmap/i,
];

function classifyUrl(url: string) {
  const u = new URL(url.replace(/^postgresql:/i, "http:"));
  const host = u.hostname.toLowerCase();
  const db = (u.pathname || "").replace(/^\//, "").split("/")[0] || "";
  return { host, db };
}

function assertPreviewDirectMigrationUrl(url: string) {
  const { host, db } = classifyUrl(url);
  if (db === "neondb") throw new Error("REFUSE: neondb is not the preview database");
  if (db !== EXPECTED_DB) throw new Error("REFUSE: unexpected db name");
  if (!host.includes(EXPECTED_HOST_FRAGMENT)) {
    throw new Error("REFUSE: host is not football-beta preview project");
  }
  if (host.includes("-pooler")) {
    throw new Error("REFUSE: migration requires the direct/non-pooler preview host");
  }
  if (host !== EXPECTED_DIRECT_HOST) {
    throw new Error("REFUSE: host is not the preview direct compute");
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

async function main() {
  const url = process.env.DATABASE_URL_UNPOOLED?.trim();
  if (!url) {
    throw new Error("DATABASE_URL_UNPOOLED missing in .env.preview.local");
  }
  const { host, db } = assertPreviewDirectMigrationUrl(url);
  console.log("Target classification: PASS");
  console.log("  purpose: direct_unpooled_migration");
  console.log(`  host: ${host}`);
  console.log(`  db: ${db}`);

  const body = readFileSync(`src/db/migrations/${TAG}.sql`, "utf8");
  for (const pattern of FORBIDDEN) {
    if (pattern.test(body)) {
      throw new Error(`${TAG} failed additive/ownership guard: ${pattern}`);
    }
  }
  const statements = body
    .split(/-->\s*statement-breakpoint/)
    .map((s) => s.trim())
    .filter(Boolean);

  const sql = postgres(url, { max: 1, ssl: "require" });
  try {
    const fitmapBefore = await sql<{ c: number }[]>`
      select count(*)::int as c
      from information_schema.tables
      where table_schema = 'public'
        and table_name like 'recruiting_fitmap%'
    `;

    console.log(`\n--- Applying ${TAG} (${statements.length} statements) ---`);
    for (const stmt of statements) {
      await sql.unsafe(stmt);
    }
    console.log(`first apply: PASS`);

    console.log(`--- Re-applying ${TAG} (idempotency) ---`);
    for (const stmt of statements) {
      await sql.unsafe(stmt);
    }
    console.log(`second apply: PASS`);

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
      console.log(`journal stamp ${TAG}: PASS`);
    } else {
      console.log(`journal stamp ${TAG}: already present`);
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

    const fks = await sql<{ table_name: string; foreign_table_name: string }[]>`
      select tc.table_name, ccu.table_name as foreign_table_name
      from information_schema.table_constraints tc
      join information_schema.constraint_column_usage ccu
        on tc.constraint_name = ccu.constraint_name
      where tc.constraint_type = 'FOREIGN KEY'
        and tc.table_schema = 'public'
        and tc.table_name in ${sql(EXPECTED_TABLES)}
    `;
    const fitmapFk = fks.find((row) => /fitmap/i.test(row.foreign_table_name));
    if (fitmapFk) {
      throw new Error(
        `Core table ${fitmapFk.table_name} is FK-coupled to ${fitmapFk.foreign_table_name}`,
      );
    }
    console.log("no FitMap FK coupling: PASS");

    const fitmapAfter = await sql<{ c: number }[]>`
      select count(*)::int as c
      from information_schema.tables
      where table_schema = 'public'
        and table_name like 'recruiting_fitmap%'
    `;
    if ((fitmapAfter[0]?.c ?? 0) !== (fitmapBefore[0]?.c ?? 0)) {
      throw new Error("FitMap table count changed while applying 0038");
    }
    console.log(`FitMap table count unchanged: ${fitmapAfter[0]?.c ?? 0}`);

    console.log("\nPREVIEW_0038_MIGRATE_OK");
    console.log("method=additive_sql_only");
    console.log(`latest=${TAG}`);
    console.log("production_touched=NO");
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error(
    "PREVIEW_0038_MIGRATE_FAIL:",
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
});
