/**
 * Apply ONLY migration 0018 to the isolated preview database (additive).
 * Does not wipe schema. Does not touch production.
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

async function main() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL missing in .env.preview.local");
  const { host, db } = assertPreviewOnly(url);
  console.log("Target classification: PASS");
  console.log(`  host: ${host}`);
  console.log(`  db: ${db}`);

  const sql = postgres(url, { max: 1, ssl: "require" });
  try {
    const tag = "0018_authenticated_athlete_ownership";
    const body = readFileSync(`src/db/migrations/${tag}.sql`, "utf8");
    const statements = body
      .split(/-->\s*statement-breakpoint/)
      .map((s) => s.trim())
      .filter(Boolean);

    console.log(`\n--- Applying ${tag} (${statements.length} statements) ---`);
    for (const stmt of statements) {
      await sql.unsafe(stmt);
    }
    console.log("Apply SQL: PASS");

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

    for (const table of [
      "athlete_user_relationships",
      "anonymous_athlete_claims",
      "ownership_audit_events",
    ]) {
      const r = await sql<{ exists: boolean }[]>`
        select exists(
          select 1 from information_schema.tables
          where table_schema='public' and table_name=${table}
        ) as exists
      `;
      if (!r[0]?.exists) throw new Error(`Missing table: ${table}`);
      console.log(`table ${table}: PASS`);
    }

    const cols = await sql<{ c: number }[]>`
      select count(*)::int as c from information_schema.columns
      where table_name='users' and column_name in ('clerk_subject','account_status')
    `;
    if ((cols[0]?.c ?? 0) < 2) {
      throw new Error("Missing users.clerk_subject / account_status");
    }
    console.log("users ownership columns: PASS");

    console.log("\nPREVIEW_0018_MIGRATE_OK");
    console.log("method=additive_sql_only");
    console.log(`latest=${tag}`);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error(
    "PREVIEW_0018_MIGRATE_FAIL:",
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
});
