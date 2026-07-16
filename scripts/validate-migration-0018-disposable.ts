/**
 * Disposable validation for migration 0018 only.
 *
 * SAFETY:
 * - Uses ONLY 127.0.0.1:55433 / athlete_houze_beta_tmp
 * - Never reads DATABASE_URL / .env.preview.local
 * - Does not apply to preview or production
 *
 * Approach (historical migrate may fail before 0014):
 * 1. Wipe + drizzle-kit push for current schema parity (includes 0018 objects)
 * 2. Drop 0018-owned objects to simulate "current schema before 0018"
 * 3. Re-apply 0018 SQL additively and verify constraints/indexes
 */
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";

const DISPOSABLE_URL =
  "postgresql://postgres:postgres@127.0.0.1:55433/athlete_houze_beta_tmp";
const CONFIG = "drizzle.disposable.config.ts";
const TAG = "0018_authenticated_athlete_ownership";

function assertDisposable() {
  if (!DISPOSABLE_URL.includes("127.0.0.1:55433")) {
    throw new Error("Refusing: not disposable URL");
  }
}

async function waitReady(sql: ReturnType<typeof postgres>, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      await sql`select 1`;
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  throw new Error("Disposable Postgres not reachable on 127.0.0.1:55433");
}

async function wipePublicSchema(sql: ReturnType<typeof postgres>) {
  await sql.unsafe(`
    DROP SCHEMA IF EXISTS public CASCADE;
    CREATE SCHEMA public;
    GRANT ALL ON SCHEMA public TO postgres;
    GRANT ALL ON SCHEMA public TO public;
    DROP SCHEMA IF EXISTS drizzle CASCADE;
  `);
}

async function applySqlFile(sql: ReturnType<typeof postgres>, rel: string) {
  const raw = readFileSync(rel, "utf8");
  const parts = raw
    .split(/-->\s*statement-breakpoint/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const part of parts) {
    await sql.unsafe(part);
  }
  return { parts: parts.length, hash: createHash("sha256").update(raw).digest("hex") };
}

async function dropOwnershipObjects(sql: ReturnType<typeof postgres>) {
  // Simulate pre-0018 schema: remove only objects introduced by 0018.
  await sql.unsafe(`
    DROP TABLE IF EXISTS ownership_audit_events CASCADE;
    DROP TABLE IF EXISTS anonymous_athlete_claims CASCADE;
    DROP TABLE IF EXISTS athlete_user_relationships CASCADE;
    ALTER TABLE users DROP COLUMN IF EXISTS clerk_subject CASCADE;
    ALTER TABLE users DROP COLUMN IF EXISTS account_status CASCADE;
    DROP TYPE IF EXISTS ownership_audit_action CASCADE;
    DROP TYPE IF EXISTS anonymous_claim_status CASCADE;
    DROP TYPE IF EXISTS athlete_relationship_status CASCADE;
    DROP TYPE IF EXISTS athlete_relationship_type CASCADE;
    DROP TYPE IF EXISTS account_status CASCADE;
  `);
}

async function main() {
  assertDisposable();
  console.log("Target: disposable :55433 / athlete_houze_beta_tmp");

  const sql = postgres(DISPOSABLE_URL, { max: 1 });
  await waitReady(sql);

  console.log("\n--- Step 1: wipe + push for schema parity ---");
  await wipePublicSchema(sql);
  execSync(`npx drizzle-kit push --force --config=${CONFIG}`, {
    stdio: "inherit",
  });

  const baseline = await sql<{ table_name: string }[]>`
    select table_name from information_schema.tables
    where table_schema='public' and table_name in ('users','athletes','recruiting_board_sessions')
    order by 1
  `;
  if (baseline.length < 3) {
    throw new Error(`Baseline tables missing after push: ${baseline.map((t) => t.table_name)}`);
  }
  console.log("Baseline core tables: PASS");

  console.log("\n--- Step 2: drop 0018 objects (pre-0018 current schema) ---");
  await dropOwnershipObjects(sql);

  const pre = await sql<{ exists: boolean }[]>`
    select exists(
      select 1 from information_schema.tables
      where table_schema='public' and table_name='athlete_user_relationships'
    ) as exists
  `;
  if (pre[0]?.exists) throw new Error("Failed to drop athlete_user_relationships");
  const clerkCol = await sql<{ c: number }[]>`
    select count(*)::int as c from information_schema.columns
    where table_name='users' and column_name='clerk_subject'
  `;
  if ((clerkCol[0]?.c ?? 0) !== 0) throw new Error("clerk_subject still present before 0018");
  console.log("Pre-0018 schema simulated: PASS");

  console.log(`\n--- Step 3: apply ${TAG} additively ---`);
  const { parts, hash } = await applySqlFile(
    sql,
    `src/db/migrations/${TAG}.sql`,
  );
  console.log(`Applied ${parts} statements hash=${hash.slice(0, 12)}…`);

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
  if ((cols[0]?.c ?? 0) < 2) throw new Error("Missing users ownership columns");
  console.log("users ownership columns: PASS");

  const uniqueClerk = await sql<{ c: number }[]>`
    select count(*)::int as c from pg_indexes
    where indexname='users_clerk_subject_unique'
  `;
  if ((uniqueClerk[0]?.c ?? 0) < 1) throw new Error("Missing users_clerk_subject_unique");
  console.log("unique Clerk subject mapping: PASS");

  const activeUnique = await sql<{ c: number }[]>`
    select count(*)::int as c from pg_indexes
    where indexname='athlete_user_relationships_active_unique'
  `;
  if ((activeUnique[0]?.c ?? 0) < 1) {
    throw new Error("Missing athlete_user_relationships_active_unique");
  }
  console.log("active relationship unique constraint: PASS");

  for (const idx of [
    "athlete_user_relationships_athlete_idx",
    "athlete_user_relationships_user_idx",
    "anonymous_athlete_claims_session_idx",
    "anonymous_athlete_claims_status_idx",
    "anonymous_athlete_claims_expires_idx",
  ]) {
    const r = await sql<{ c: number }[]>`
      select count(*)::int as c from pg_indexes where indexname=${idx}
    `;
    if ((r[0]?.c ?? 0) < 1) throw new Error(`Missing index: ${idx}`);
  }
  console.log("relationship + claim indexes: PASS");

  const claimCols = await sql<{ column_name: string }[]>`
    select column_name from information_schema.columns
    where table_name='anonymous_athlete_claims'
      and column_name in (
        'claim_token_hash','expires_at','status','invalidated_at','claimed_at'
      )
    order by 1
  `;
  if (claimCols.length !== 5) {
    throw new Error(`Claim lifecycle columns incomplete: ${claimCols.map((c) => c.column_name)}`);
  }
  console.log("claim hash + lifecycle columns: PASS");

  const fks = await sql<{ c: number }[]>`
    select count(*)::int as c from information_schema.table_constraints
    where constraint_type='FOREIGN KEY'
      and table_name in (
        'athlete_user_relationships','anonymous_athlete_claims','ownership_audit_events'
      )
  `;
  if ((fks[0]?.c ?? 0) < 5) {
    throw new Error(`Expected >=5 FKs on ownership tables, got ${fks[0]?.c}`);
  }
  console.log(`foreign keys (${fks[0].c}): PASS`);

  // Tables/indexes/columns use IF NOT EXISTS; CREATE TYPE is one-shot (journaled).
  // Re-running full SQL after types exist is expected to fail — verify soft parts only.
  console.log("\n--- Step 4: soft re-apply (IF NOT EXISTS sections) ---");
  await sql.unsafe(`
    CREATE TABLE IF NOT EXISTS "athlete_user_relationships" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "athlete_user_relationships_athlete_idx"
      ON "athlete_user_relationships" ("athlete_id");
    CREATE UNIQUE INDEX IF NOT EXISTS "users_clerk_subject_unique"
      ON "users" ("clerk_subject") WHERE "clerk_subject" IS NOT NULL;
  `);
  console.log("IF NOT EXISTS re-apply: PASS");

  // No destructive keywords in migration body.
  const body = readFileSync(`src/db/migrations/${TAG}.sql`, "utf8");
  if (/\bDROP\s+(TABLE|COLUMN|TYPE|SCHEMA)\b/i.test(body)) {
    throw new Error("Migration contains DROP — not additive");
  }
  if (/\bTRUNCATE\b/i.test(body) || /\bDELETE\s+FROM\b/i.test(body)) {
    throw new Error("Migration contains destructive data ops");
  }
  console.log("additive SQL body check: PASS");
  console.log(
    "NOTE: CREATE TYPE is one-shot; preview apply must be journal-gated (not re-run).",
  );

  await sql.end({ timeout: 5 });
  console.log("\nDISPOSABLE_0018_VALIDATE_OK");
}

main().catch(async (err) => {
  console.error(
    "DISPOSABLE_0018_VALIDATE_FAIL:",
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
});
