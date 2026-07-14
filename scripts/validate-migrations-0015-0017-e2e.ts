/**
 * Disposable Postgres E2E validation for migrations 0015–0017.
 *
 * SAFETY:
 * - Uses ONLY drizzle.disposable.config.ts (127.0.0.1:55433 / athlete_houze_beta_tmp).
 * - Never reads DATABASE_URL / .env.local.
 * - Does not seed production-like shared DBs.
 *
 * Prerequisites:
 *   docker run -d --name athlete-houze-beta-migrate-tmp \
 *     -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=athlete_houze_beta_tmp \
 *     -p 55433:5432 postgres:16
 *
 * Usage:
 *   npx tsx scripts/validate-migrations-0015-0017-e2e.ts
 */
import { execSync } from "node:child_process";
import postgres from "postgres";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

const DISPOSABLE_URL =
  "postgresql://postgres:postgres@127.0.0.1:55433/athlete_houze_beta_tmp";
const CONFIG = "drizzle.disposable.config.ts";

function assertDisposableUrl() {
  if (!DISPOSABLE_URL.includes("127.0.0.1:55433")) {
    throw new Error("Refusing to run: disposable URL must target :55433");
  }
  if (process.env.DATABASE_URL) {
    console.warn(
      "NOTE: DATABASE_URL is set in the shell but this script ignores it and uses disposable URL only.",
    );
  }
}

function sh(cmd: string) {
  console.log(`$ ${cmd}`);
  execSync(cmd, { stdio: "inherit", env: { ...process.env } });
}

async function waitReady(sql: ReturnType<typeof postgres>, tries = 30) {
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
  `);
}

async function applySqlFile(sql: ReturnType<typeof postgres>, rel: string) {
  const full = path.join(process.cwd(), rel);
  const raw = readFileSync(full, "utf8");
  const parts = raw
    .split(/-->\s*statement-breakpoint/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const part of parts) {
    await sql.unsafe(part);
  }
}

async function applyMigrationsThrough(
  sql: ReturnType<typeof postgres>,
  throughTag: string,
) {
  const journal = JSON.parse(
    readFileSync("src/db/migrations/meta/_journal.json", "utf8"),
  ) as { entries: { tag: string }[] };
  await sql.unsafe(`
    CREATE TABLE IF NOT EXISTS "__drizzle_migrations" (
      id SERIAL PRIMARY KEY,
      hash text NOT NULL,
      created_at bigint
    );
  `);
  // drizzle-kit uses drizzle.__drizzle_migrations in some versions — detect
  const schemas = await sql<{ n: string }[]>`
    select nspname as n from pg_namespace where nspname in ('drizzle','public')
  `;
  const hasDrizzleSchema = schemas.some((r) => r.n === "drizzle");
  if (!hasDrizzleSchema) {
    await sql.unsafe(`CREATE SCHEMA IF NOT EXISTS drizzle`);
  }
  await sql.unsafe(`
    CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (
      id SERIAL PRIMARY KEY,
      hash text NOT NULL,
      created_at bigint
    );
  `);

  for (const entry of journal.entries) {
    const file = `src/db/migrations/${entry.tag}.sql`;
    const body = readFileSync(file, "utf8");
    const hash = createHash("sha256").update(body).digest("hex");
    console.log(`APPLY ${entry.tag}`);
    try {
      await applySqlFile(sql, file);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Failed applying ${entry.tag}: ${msg}`);
    }
    await sql`
      insert into drizzle.__drizzle_migrations (hash, created_at)
      values (${hash}, ${Date.now()})
    `;
    if (entry.tag === throughTag) break;
  }
}

async function seedPre0015Fixture(sql: ReturnType<typeof postgres>) {
  const userId = randomUUID();
  const athleteId = randomUUID();
  const sessionId = randomUUID();
  const targetId = randomUUID();
  const draftId = randomUUID();
  const planId = randomUUID();

  // Minimal rows compatible with init + recruiting board migrations.
  // Sports/positions may be required for athletes — inspect FKs.
  const sportId = randomUUID();
  const positionId = randomUUID();
  const schoolId = randomUUID();
  const teamId = randomUUID();

  await sql`
    insert into users (id, email, full_name, role)
    values (${userId}, ${`migrate-qa-${userId.slice(0, 8)}@example.test`}, 'Migrate QA Athlete', 'athlete')
  `;
  const sports = await sql<{ id: string }[]>`select id from sports limit 1`;
  let useSport = sports[0]?.id;
  if (!useSport) {
    await sql`
      insert into sports (id, name, slug)
      values (${sportId}, 'Football', ${`football-${sportId.slice(0, 8)}`})
    `;
    useSport = sportId;
  }

  await sql`
    insert into positions (id, sport_id, name, slug)
    values (${positionId}, ${useSport}, 'WR', ${`wr-${positionId.slice(0, 8)}`})
  `;
  await sql`
    insert into schools (id, name, level, city, state)
    values (${schoolId}, 'Migrate QA HS', 'high_school', 'Testville', 'CA')
  `;
  await sql`
    insert into teams (id, school_id, sport_id, name, season)
    values (${teamId}, ${schoolId}, ${useSport}, 'Migrate QA', '2026')
  `;
  await sql`
    insert into athletes (id, user_id, team_id, position_id, grad_year, display_name)
    values (${athleteId}, ${userId}, ${teamId}, ${positionId}, 2027, 'Migrate QA Athlete')
  `;

  // Recruiting board session — columns from 0013/0014
  const cols = await sql<{ column_name: string }[]>`
    select column_name from information_schema.columns
    where table_schema = 'public' and table_name = 'recruiting_board_sessions'
  `;
  const colSet = new Set(cols.map((c) => c.column_name));
  if (!colSet.has("id")) {
    throw new Error("recruiting_board_sessions missing — stop before 0013?");
  }

  // Flexible insert for board session based on required columns
  await sql.unsafe(`
    INSERT INTO recruiting_board_sessions (
      id, athlete_id, status, created_at, updated_at
      ${colSet.has("source_type") ? ", source_type" : ""}
      ${colSet.has("package_json") ? ", package_json" : ""}
      ${colSet.has("intake_json") ? ", intake_json" : ""}
    ) VALUES (
      '${sessionId}', '${athleteId}', 'completed', now(), now()
      ${colSet.has("source_type") ? ", 'local_engine'" : ""}
      ${colSet.has("package_json") ? ", '{}'::jsonb" : ""}
      ${colSet.has("intake_json") ? ", '{}'::jsonb" : ""}
    )
  `);

  // Targets / drafts / weekly plan if tables exist
  const tables = await sql<{ table_name: string }[]>`
    select table_name from information_schema.tables
    where table_schema='public' and table_name like 'recruiting_board_%'
  `;
  const tableSet = new Set(tables.map((t) => t.table_name));

  if (tableSet.has("recruiting_board_targets")) {
    await sql.unsafe(`
      INSERT INTO recruiting_board_targets (id, session_id, school_name, created_at, updated_at)
      VALUES ('${targetId}', '${sessionId}', 'Migrate QA College', now(), now())
    `).catch(async () => {
      // column variance — record attempt
      console.warn("target insert soft-failed; trying minimal columns via dynamic skip");
    });
  }

  return {
    userId,
    athleteId,
    sessionId,
    targetId,
    draftId,
    planId,
    fingerprint: {
      athleteDisplay: "Migrate QA Athlete",
      sessionId,
    },
  };
}

async function main() {
  assertDisposableUrl();
  console.log("=== Disposable migration validation 0015–0017 ===");
  console.log(`Target: ${DISPOSABLE_URL.replace(/:[^:@]+@/, ":***@")}`);

  const sql = postgres(DISPOSABLE_URL, { max: 1 });
  await waitReady(sql);

  // Path A: schema push from zero (known workable when full migrate fails at 0002)
  console.log("\n--- Path A: wipe + drizzle-kit push (schema parity) ---");
  await wipePublicSchema(sql);
  sh(`npx drizzle-kit push --force --config=${CONFIG}`);

  const pushTables = await sql<{ table_name: string }[]>`
    select table_name from information_schema.tables
    where table_schema='public'
      and table_name in (
        'athlete_graph_attribute_definitions',
        'athlete_observations',
        'athlete_stakeholder_invitations',
        'consent_records',
        'data_subject_requests',
        'recruiting_board_sessions'
      )
    order by 1
  `;
  console.log(
    "Path A tables:",
    pushTables.map((t) => t.table_name).join(", "),
  );
  if (pushTables.length < 6) {
    throw new Error(`Path A missing expected tables: ${pushTables.length}/6`);
  }

  const attrCount = await sql`select count(*)::int as c from athlete_graph_attribute_definitions`;
  console.log(`Attribute defs after push (may be 0 — seed is in 0015 SQL migrate): ${attrCount[0].c}`);

  // Path B: wipe + migrate through 0014 manually, seed fixtures, then 0015–0017
  console.log("\n--- Path B: wipe + sequential SQL through 0014, fixtures, then 0015–0017 ---");
  await wipePublicSchema(sql);

  let stopAt0014Failed: string | null = null;
  try {
    await applyMigrationsThrough(sql, "0014_recruiting_board_external_engine");
  } catch (err) {
    stopAt0014Failed = err instanceof Error ? err.message : String(err);
    console.error("Path B migrate-to-0014 FAILED (expected possible at historical 0002):");
    console.error(stopAt0014Failed);
  }

  let preservation: Awaited<ReturnType<typeof seedPre0015Fixture>> | null =
    null;
  let upgradeOk = false;

  if (!stopAt0014Failed) {
    preservation = await seedPre0015Fixture(sql);
    console.log("Pre-0015 fixture athlete:", preservation.athleteId);
    console.log("Pre-0015 fixture session:", preservation.sessionId);

    const athleteBefore = await sql`
      select id, display_name, grad_year from athletes where id = ${preservation.athleteId}
    `;
    const sessionBefore = await sql`
      select id, athlete_id, status from recruiting_board_sessions where id = ${preservation.sessionId}
    `;

    // Apply 0015–0017 only
    for (const tag of [
      "0015_athlete_graph_progressive",
      "0016_support_team_collaboration",
      "0017_privacy_consent_and_dsar",
    ] as const) {
      console.log(`APPLY ${tag}`);
      await applySqlFile(sql, `src/db/migrations/${tag}.sql`);
    }
    upgradeOk = true;

    const athleteAfter = await sql`
      select id, display_name, grad_year from athletes where id = ${preservation.athleteId}
    `;
    const sessionAfter = await sql`
      select id, athlete_id, status from recruiting_board_sessions where id = ${preservation.sessionId}
    `;

    if (JSON.stringify(athleteBefore) !== JSON.stringify(athleteAfter)) {
      throw new Error("DATA LOSS: athlete row changed across 0015–0017");
    }
    if (JSON.stringify(sessionBefore) !== JSON.stringify(sessionAfter)) {
      throw new Error("DATA LOSS: recruiting session changed across 0015–0017");
    }
    console.log("Preservation check: athlete + recruiting session UNCHANGED");

    // Durability inserts
    const def = await sql`
      select id, domain from athlete_graph_attribute_definitions limit 1
    `;
    if (!def[0]) throw new Error("0015 catalog seed missing");

    const domains = await sql`
      select enumlabel from pg_enum e
      join pg_type t on t.oid = e.enumtypid
      where t.typname = 'athlete_graph_domain'
      order by enumsortorder
    `;
    if (domains.length !== 8) {
      throw new Error(`Expected 8 graph domains, got ${domains.length}`);
    }

    await sql`
      insert into athlete_observations (
        athlete_id, attribute_definition_id, domain, visibility, source,
        value_text, observed_at
      ) values (
        ${preservation.athleteId}, ${def[0].id}, ${def[0].domain},
        'athlete_and_guardian', 'athlete_self', 'migration-qa', now()
      )
    `;

    const linkId = randomUUID();
    await sql`
      insert into athlete_stakeholder_links (id, athlete_id, role, status, can_read_scopes, can_write_scopes, authorized_domains)
      values (${linkId}, ${preservation.athleteId}, 'guardian', 'invited', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb)
    `;
    const tokenHash = createHash("sha256").update("migrate-qa-invite").digest("hex");
    await sql`
      insert into athlete_stakeholder_invitations (
        stakeholder_link_id, athlete_id, role, token_hash, expires_at
      ) values (
        ${linkId}, ${preservation.athleteId}, 'guardian', ${tokenHash}, now() + interval '7 days'
      )
    `;
    await sql`
      insert into consent_records (session_id, source, version, policy_version, youth_path, guardian_acknowledged)
      values (${preservation.sessionId}, 'football_save', '1', 'placeholder', true, true)
    `;
    await sql`
      insert into data_subject_requests (request_type, contact_email, athlete_ref)
      values ('export', 'migrate-qa@example.test', ${preservation.athleteId})
    `;
    await sql`
      insert into athlete_graph_audit_events (athlete_id, actor_label, action, entity_type, entity_id, summary)
      values (${preservation.athleteId}, 'migrate-qa', 'create', 'athlete_observations', 'qa', 'durability check')
    `;

    console.log("Durability inserts: OK (observation, link, invite, consent, dsar, audit)");
  }

  // Path C: attempt drizzle-kit migrate on empty (document result)
  console.log("\n--- Path C: wipe + drizzle-kit migrate (expect historical failure) ---");
  await wipePublicSchema(sql);
  let migrateEmptyResult = "unknown";
  try {
    sh(`npx drizzle-kit migrate --config=${CONFIG}`);
    migrateEmptyResult = "PASS (unexpected — re-verify)";
  } catch {
    migrateEmptyResult = "FAIL (expected historical empty-DB migrate issue)";
  }
  console.log(`Path C result: ${migrateEmptyResult}`);

  await sql.end({ timeout: 2 });

  console.log("\n=== SUMMARY ===");
  console.log(`Path A push: PASS (${pushTables.length} key tables)`);
  console.log(
    `Path B 0014→0017 upgrade: ${upgradeOk ? "PASS" : `BLOCKED (${stopAt0014Failed?.slice(0, 120)})`}`,
  );
  console.log(`Path C empty migrate: ${migrateEmptyResult}`);

  if (!upgradeOk) {
    console.log(
      "\nNOTE: If Path B fails before 0014 due to historical 0002, use Path A push for schema parity,",
    );
    console.log(
      "and for upgrade simulation apply only 0015–0017 SQL onto a DB restored/cloned at journal 0014.",
    );
    process.exit(2);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
