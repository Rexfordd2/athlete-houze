/**
 * Preview DB schema prepare (empty-DB safe path).
 * Uses ONLY .env.preview.local. Never prints DATABASE_URL.
 *
 * Path:
 * 1) Prove disposable preview target
 * 2) Wipe partial/empty public schema on this disposable DB only
 * 3) drizzle-kit push (full schema through 0017 types) — avoids historical empty migrate cast failure
 * 4) Apply 0015 catalog seed INSERTs
 * 5) Stamp drizzle.__drizzle_migrations hashes through journal head
 */
import dotenv from "dotenv";
import { PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT } from "@/lib/deployment/preview-environment";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";

dotenv.config({ path: ".env.preview.local", override: true });

const PROD_HOST =
  process.env.PRODUCTION_DATABASE_HOST_FINGERPRINT?.trim().toLowerCase() ??
  PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT;
const EXPECTED_DB = "athlete_houze_football_beta_preview";
const EXPECTED_HOST_FRAGMENT = "ep-spring-base-atxgcqmq";
const EXPECTED_PROJECT = "broad-smoke-50912630";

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

async function applyCatalogSeedOnly(sql: ReturnType<typeof postgres>) {
  const raw = readFileSync(
    "src/db/migrations/0015_athlete_graph_progressive.sql",
    "utf8",
  );
  const inserts = raw
    .split(/-->\s*statement-breakpoint/)
    .map((s) => s.trim())
    .filter((s) => /^INSERT\s+INTO/i.test(s));
  if (inserts.length < 2) {
    throw new Error("Expected catalog + audit INSERT statements in 0015");
  }
  for (const stmt of inserts) {
    await sql.unsafe(stmt);
  }
  console.log(`Applied ${inserts.length} INSERT statements from 0015 seed`);
}

async function stampJournal(sql: ReturnType<typeof postgres>) {
  const journal = JSON.parse(
    readFileSync("src/db/migrations/meta/_journal.json", "utf8"),
  ) as { entries: { tag: string }[] };

  await sql.unsafe(`CREATE SCHEMA IF NOT EXISTS drizzle`);
  await sql.unsafe(`
    CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (
      id SERIAL PRIMARY KEY,
      hash text NOT NULL,
      created_at bigint
    );
  `);
  await sql`delete from drizzle.__drizzle_migrations`;

  for (const entry of journal.entries) {
    const file = `src/db/migrations/${entry.tag}.sql`;
    const body = readFileSync(file, "utf8");
    const hash = createHash("sha256").update(body).digest("hex");
    await sql`
      insert into drizzle.__drizzle_migrations (hash, created_at)
      values (${hash}, ${Date.now()})
    `;
    console.log(`stamped ${entry.tag}`);
  }
  return journal.entries.map((e) => e.tag);
}

async function main() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL missing in .env.preview.local");
  const { host, db } = assertPreviewOnly(url);
  console.log("Target classification: PASS");
  console.log(`  project_id_expected: ${EXPECTED_PROJECT}`);
  console.log(`  host: ${host}`);
  console.log(`  db: ${db}`);

  const sql = postgres(url, { max: 1, ssl: "require" });
  try {
    await sql`select 1`;

    // Prove disposable empty/partial: no production-scale athlete volume
    const hasAthletes = await sql<{ exists: boolean }[]>`
      select exists(
        select 1 from information_schema.tables
        where table_schema='public' and table_name='athletes'
      ) as exists
    `;
    if (hasAthletes[0]?.exists) {
      const count = await sql<{ c: number }[]>`select count(*)::int as c from athletes`;
      console.log(`athletes before wipe: ${count[0]?.c ?? 0}`);
      if ((count[0]?.c ?? 0) > 5) {
        throw new Error("REFUSE wipe: unexpected athlete volume on preview DB");
      }
    }

    console.log("\n--- Disposable wipe (preview project only) ---");
    await sql.unsafe(`
      DROP SCHEMA IF EXISTS public CASCADE;
      CREATE SCHEMA public;
      GRANT ALL ON SCHEMA public TO public;
      DROP SCHEMA IF EXISTS drizzle CASCADE;
    `);
    console.log("Wipe: PASS");

    console.log("\n--- drizzle-kit push (preview config) ---");
    execSync("npx drizzle-kit push --force --config=drizzle.preview.config.ts", {
      stdio: "inherit",
      env: { ...process.env },
      shell: process.platform === "win32" ? "cmd.exe" : "/bin/sh",
    });
    console.log("Push: PASS");

    console.log("\n--- 0015 catalog seed ---");
    await applyCatalogSeedOnly(sql);

    console.log("\n--- Stamp migration journal hashes ---");
    const tags = await stampJournal(sql);
    console.log(`Latest journal tag: ${tags[tags.length - 1]}`);

    const requiredTables = [
      "athletes",
      "recruiting_board_sessions",
      "athlete_graph_attribute_definitions",
      "athlete_observations",
      "athlete_domain_barriers",
      "athlete_graph_evidence",
      "athlete_stakeholder_links",
      "athlete_stakeholder_invitations",
      "consent_records",
      "data_subject_requests",
      "athlete_graph_audit_events",
    ];
    for (const t of requiredTables) {
      const r = await sql<{ exists: boolean }[]>`
        select exists(
          select 1 from information_schema.tables
          where table_schema='public' and table_name=${t}
        ) as exists
      `;
      if (!r[0]?.exists) throw new Error(`Missing table: ${t}`);
      console.log(`table ${t}: PASS`);
    }

    const catalog = await sql<{ c: number }[]>`
      select count(*)::int as c from athlete_graph_attribute_definitions
    `;
    if ((catalog[0]?.c ?? 0) < 16) {
      throw new Error(`Catalog seed incomplete: ${catalog[0]?.c}`);
    }
    console.log(`catalog attributes: ${catalog[0]?.c}`);

    const domains = await sql<{ e: string }[]>`
      select e.enumlabel as e
      from pg_enum e
      join pg_type t on t.oid = e.enumtypid
      where t.typname = 'athlete_graph_domain'
      order by e.enumsortorder
    `;
    if (domains.length !== 8) throw new Error(`Expected 8 domains, got ${domains.length}`);
    console.log(`domains: ${domains.map((d) => d.e).join(", ")}`);

    const athletes = await sql<{ c: number }[]>`select count(*)::int as c from athletes`;
    if ((athletes[0]?.c ?? 0) !== 0) {
      throw new Error("Unexpected athlete rows after prepare");
    }
    console.log("athletes count: 0 (no production/fictional auto-seed)");

    for (const tag of [
      "0015_athlete_graph_progressive",
      "0016_support_team_collaboration",
      "0017_privacy_consent_and_dsar",
    ]) {
      const body = readFileSync(`src/db/migrations/${tag}.sql`, "utf8");
      const hash = createHash("sha256").update(body).digest("hex");
      const hit = await sql<{ c: number }[]>`
        select count(*)::int as c from drizzle.__drizzle_migrations where hash=${hash}
      `;
      if ((hit[0]?.c ?? 0) !== 1) throw new Error(`Missing journal stamp for ${tag}`);
      console.log(`journal ${tag}: PASS`);
    }

    // Re-verify 0016/0017 objects that push should have created
    const inviteCols = await sql<{ c: number }[]>`
      select count(*)::int as c from information_schema.columns
      where table_name='athlete_stakeholder_links' and column_name='authorized_domains'
    `;
    if ((inviteCols[0]?.c ?? 0) !== 1) {
      throw new Error("Missing authorized_domains from 0016");
    }
    console.log("0016 authorized_domains: PASS");

    const consent = await sql<{ c: number }[]>`
      select count(*)::int as c from information_schema.tables
      where table_name='consent_records'
    `;
    if ((consent[0]?.c ?? 0) !== 1) throw new Error("Missing consent_records");
    console.log("0017 consent_records: PASS");

    console.log("\nPREVIEW_MIGRATE_OK");
    console.log(`method=push+0015_seed+journal_stamp`);
    console.log(`latest=${tags[tags.length - 1]}`);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error("PREVIEW_MIGRATE_FAIL:", err instanceof Error ? err.message : err);
  process.exit(1);
});
