/**
 * Disposable local proof for the 0039–0042 schema upgrade.
 * Never reads DATABASE_URL and never contacts a hosted database.
 *
 * Usage: npx tsx scripts/rehearse-candidate-upgrade.mts
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import {
  CANDIDATE_UPGRADE_LOCK_KEY,
  assertDisposableLocalTarget,
  loadCandidateUpgradeFiles,
  planCandidateUpgrade,
  splitMigrationStatements,
  type CandidateSchemaSnapshot,
  type UpgradePlan,
} from "../src/lib/ops/candidate-schema-upgrade";

if (process.argv.includes("--database-url")) {
  throw new Error("REFUSE: this upgrade does not accept a database URL");
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const socketHost = process.env.LOCAL_REHEARSAL_HOST ?? "/var/run/postgresql";
assertDisposableLocalTarget(socketHost);

const journal = JSON.parse(
  readFileSync(path.join(root, "src/db/migrations/meta/_journal.json"), "utf8"),
) as { entries: Array<{ tag: string; when: number }> };
const upgradeFiles = loadCandidateUpgradeFiles(root);
const OLD_0003_HASH = "5c70bc09d6e9d17eb6fe8d34bbe0bfd467d4a3036ed1f3d8ad2c7145214c9a1f";
const WHEN_0003 = 1782925598557;

function local(database: string) {
  return postgres({
    host: socketHost,
    user: process.env.LOCAL_REHEARSAL_USER ?? "ubuntu",
    database,
    max: 1,
    onnotice: () => undefined,
  });
}

function sha(body: string): string {
  return createHash("sha256").update(body).digest("hex");
}

function migrationBody(tag: string): string {
  return readFileSync(path.join(root, "src/db/migrations", `${tag}.sql`), "utf8");
}

async function recreate(name: string) {
  const admin = local("postgres");
  await admin.unsafe(`DROP DATABASE IF EXISTS ${name}`);
  await admin.unsafe(`CREATE DATABASE ${name}`);
  await admin.end();
}

async function applySql(database: string, tags: string[]) {
  const db = local(database);
  try {
    for (const tag of tags) {
      const statements = splitMigrationStatements(migrationBody(tag));
      for (const statement of statements) await db.unsafe(statement);
    }
  } finally {
    await db.end();
  }
}

async function ensureJournal(db: ReturnType<typeof local>) {
  await db.unsafe("CREATE SCHEMA IF NOT EXISTS drizzle");
  await db.unsafe(`
    CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (
      id SERIAL PRIMARY KEY,
      hash text NOT NULL,
      created_at bigint
    )
  `);
}

async function stamp(
  database: string,
  tags: string[],
  createdAtFor: (when: number) => number,
) {
  const db = local(database);
  try {
    await ensureJournal(db);
    for (const entry of journal.entries.filter((row) => tags.includes(row.tag))) {
      await db`
        insert into drizzle.__drizzle_migrations (hash, created_at)
        values (${sha(migrationBody(entry.tag))}, ${createdAtFor(entry.when)})
      `;
    }
  } finally {
    await db.end();
  }
}

function quotedCodes(definition: string | null): string[] | null {
  if (!definition) return null;
  return [...definition.matchAll(/'([^']+)'/g)].map((match) => match[1] ?? "");
}

async function readSnapshot(db: ReturnType<typeof local>): Promise<CandidateSchemaSnapshot> {
  const tables = await db<{ table_name: string }[]>`
    select table_name from information_schema.tables where table_schema = 'public'
  `;
  const tableSet = new Set(tables.map((row) => row.table_name));
  const columns = await db<{ table_name: string; column_name: string }[]>`
    select table_name, column_name
    from information_schema.columns
    where table_schema = 'public'
  `;
  const indexes = await db<{ indexname: string }[]>`
    select indexname from pg_indexes where schemaname = 'public'
  `;
  const constraints = await db<{ conname: string }[]>`
    select conname
    from pg_constraint c
    join pg_namespace n on n.oid = c.connamespace
    where n.nspname = 'public'
  `;
  const sport = await db<{ is_nullable: string; column_default: string | null }[]>`
    select is_nullable, column_default
    from information_schema.columns
    where table_schema = 'public' and table_name = 'athletes' and column_name = 'primary_sport'
  `;
  const check = await db<{ def: string }[]>`
    select pg_get_constraintdef(oid) as def
    from pg_constraint
    where conname = 'athlete_additional_sports_code_chk'
  `;
  const journalExists = await db<{ name: string | null }[]>`
    select to_regclass('drizzle.__drizzle_migrations') as name
  `;
  const stamps = journalExists[0]?.name
    ? await db<{ hash: string; created_at: string }[]>`
        select hash, created_at from drizzle.__drizzle_migrations order by id
      `
    : [];
  return {
    athletesTable: tableSet.has("athletes"),
    researchSavesTable: tableSet.has("college_universe_research_saves"),
    verificationRequestsTable: tableSet.has("college_universe_verification_requests"),
    columns: new Set(columns.map((row) => `${row.table_name}.${row.column_name}`)),
    indexes: new Set(indexes.map((row) => row.indexname)),
    constraints: new Set(constraints.map((row) => row.conname)),
    primarySport: sport[0]
      ? { nullable: sport[0].is_nullable === "YES", columnDefault: sport[0].column_default }
      : null,
    additionalSportCheckCodes: quotedCodes(check[0]?.def ?? null),
    journal: stamps.map((row) => ({ hash: row.hash, createdAt: Number(row.created_at) })),
  };
}

async function signature(database: string): Promise<string> {
  const db = local(database);
  try {
    const columns = await db`
      select table_name, column_name, is_nullable, column_default
      from information_schema.columns
      where table_schema = 'public'
        and table_name in (
          'athletes',
          'athlete_additional_sports',
          'college_universe_research_saves',
          'college_universe_verification_requests'
        )
      order by table_name, column_name
    `;
    const indexes = await db`
      select indexname from pg_indexes
      where schemaname = 'public'
        and (
          indexname like 'college_universe_research_saves%'
          or indexname like 'college_universe_verification%'
          or indexname like 'athlete_additional_sports%'
        )
      order by indexname
    `;
    const checks = await db`
      select conname, pg_get_constraintdef(oid) as def
      from pg_constraint
      where conname in (
        'athlete_additional_sports_code_chk',
        'college_universe_research_saves_athlete_fk',
        'college_universe_verification_requests_athlete_fk',
        'athlete_additional_sports_athlete_fk'
      )
      order by conname
    `;
    return JSON.stringify({ columns, indexes, checks });
  } finally {
    await db.end();
  }
}

async function execute(database: string, plan: UpgradePlan) {
  if (plan.action === "skip" || plan.action === "refuse") return;
  const db = local(database);
  try {
    await db.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(${CANDIDATE_UPGRADE_LOCK_KEY})`;
      await ensureJournal(tx as unknown as ReturnType<typeof local>);
      const files =
        plan.action === "bootstrap"
          ? journal.entries.map((entry) => ({
              tag: entry.tag,
              hash: sha(migrationBody(entry.tag)),
              when: entry.when,
              statements: splitMigrationStatements(migrationBody(entry.tag)),
            }))
          : upgradeFiles.filter((file) =>
              plan.steps.some((step) => step.tag === file.tag && step.action === "apply"),
            );
      for (const file of files) {
        for (const statement of file.statements) await tx.unsafe(statement);
        const existing = await tx<{ hash: string }[]>`
          select hash from drizzle.__drizzle_migrations where hash = ${file.hash}
        `;
        if (existing.length === 0) {
          await tx`
            insert into drizzle.__drizzle_migrations (hash, created_at)
            values (${file.hash}, ${file.when})
          `;
        }
      }
    });
  } finally {
    await db.end();
  }
}

async function journalRows(database: string) {
  const db = local(database);
  try {
    return await db<{ hash: string; created_at: string }[]>`
      select hash, created_at from drizzle.__drizzle_migrations order by id
    `;
  } finally {
    await db.end();
  }
}

const through0038 = journal.entries.filter((entry) => entry.tag < "0039").map((entry) => entry.tag);
const report: Record<string, unknown> = {};
const signatures: Record<string, string> = {};

await recreate("ah_upgrade_clean");
{
  const db = local("ah_upgrade_clean");
  const plan = planCandidateUpgrade(await readSnapshot(db), upgradeFiles);
  await db.end();
  if (plan.action !== "bootstrap") throw new Error(`clean plan ${plan.action}`);
  await execute("ah_upgrade_clean", plan);
  const db2 = local("ah_upgrade_clean");
  const again = planCandidateUpgrade(await readSnapshot(db2), upgradeFiles);
  await db2.end();
  const before = await journalRows("ah_upgrade_clean");
  await execute("ah_upgrade_clean", again);
  const after = await journalRows("ah_upgrade_clean");
  if (again.action !== "skip" || JSON.stringify(before) !== JSON.stringify(after)) {
    throw new Error("clean repeat changed the journal");
  }
  signatures.clean = await signature("ah_upgrade_clean");
  report.clean = { plan: plan.action, repeat: again.action, journal: after.length };
}

async function prepareThrough0038(name: string, createdAtFor: (when: number) => number) {
  await recreate(name);
  await applySql(name, through0038);
  await stamp(name, through0038, createdAtFor);
}

await prepareThrough0038("ah_upgrade_0038", (when) => when);
await prepareThrough0038("ah_upgrade_wall", () => Date.now());
await prepareThrough0038("ah_upgrade_oldhash", (when) => when);
{
  const db = local("ah_upgrade_oldhash");
  await db`
    update drizzle.__drizzle_migrations
    set hash = ${OLD_0003_HASH}
    where created_at = ${WHEN_0003}
  `;
  await db.end();
}

for (const name of ["ah_upgrade_0038", "ah_upgrade_wall", "ah_upgrade_oldhash"] as const) {
  const db = local(name);
  const before = await journalRows(name);
  const plan = planCandidateUpgrade(await readSnapshot(db), upgradeFiles);
  await db.end();
  if (plan.action !== "apply") throw new Error(`${name} plan ${plan.action}`);
  await execute(name, plan);
  const after = await journalRows(name);
  const preserved = before.every((row) =>
    after.some((next) => next.hash === row.hash && next.created_at === row.created_at),
  );
  if (!preserved) throw new Error(`${name} rewrote a historical journal row`);
  const db2 = local(name);
  const repeat = planCandidateUpgrade(await readSnapshot(db2), upgradeFiles);
  await db2.end();
  const afterRepeat = await journalRows(name);
  await execute(name, repeat);
  const finalRows = await journalRows(name);
  if (repeat.action !== "skip" || JSON.stringify(afterRepeat) !== JSON.stringify(finalRows)) {
    throw new Error(`${name} repeat changed the database`);
  }
  signatures[name] = await signature(name);
  report[name] = {
    plan: plan.action,
    wallClock: plan.wallClockStamp,
    repeat: repeat.action,
    journalBefore: before.length,
    journalAfter: after.length,
  };
}

const oldHash = await local("ah_upgrade_oldhash");
const oldRow = await oldHash<{ hash: string }[]>`
  select hash from drizzle.__drizzle_migrations where created_at = ${WHEN_0003}
`;
await oldHash.end();
if (oldRow[0]?.hash !== OLD_0003_HASH) throw new Error("old 0003 hash was rewritten");
report.oldHashPreserved = true;

await prepareThrough0038("ah_upgrade_partial", (when) => when);
{
  const db = local("ah_upgrade_partial");
  await db.unsafe(
    `ALTER TABLE college_universe_research_saves ADD COLUMN IF NOT EXISTS athlete_id uuid`,
  );
  const before = await journalRows("ah_upgrade_partial");
  const plan = planCandidateUpgrade(await readSnapshot(db), upgradeFiles);
  await db.end();
  if (plan.action !== "refuse") throw new Error(`partial plan ${plan.action}`);
  await execute("ah_upgrade_partial", plan);
  const after = await journalRows("ah_upgrade_partial");
  const check = local("ah_upgrade_partial");
  const column = await check<{ count: string }[]>`
    select count(*)::text as count
    from information_schema.columns
    where table_name = 'college_universe_research_saves' and column_name = 'athlete_id'
  `;
  const index = await check<{ count: string }[]>`
    select count(*)::text as count from pg_indexes
    where indexname = 'college_universe_research_saves_athlete_inst_uidx'
  `;
  await check.end();
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error("partial run changed the journal");
  if (column[0]?.count !== "1" || index[0]?.count !== "0") {
    throw new Error("partial schema was repaired or lost");
  }
  report.partial = { plan: plan.action, journalUnchanged: true, indexAbsent: true };
}

await recreate("ah_upgrade_full");
{
  const db = local("ah_upgrade_full");
  const plan = planCandidateUpgrade(await readSnapshot(db), upgradeFiles);
  await db.end();
  await execute("ah_upgrade_full", plan);
  const db2 = local("ah_upgrade_full");
  const repeat = planCandidateUpgrade(await readSnapshot(db2), upgradeFiles);
  await db2.end();
  const before = await journalRows("ah_upgrade_full");
  await execute("ah_upgrade_full", repeat);
  const after = await journalRows("ah_upgrade_full");
  if (repeat.action !== "skip" || JSON.stringify(before) !== JSON.stringify(after)) {
    throw new Error("full repeat changed the journal");
  }
  const sport = local("ah_upgrade_full");
  const [user] = await sport<{ id: string }[]>`
    insert into users (email, full_name) values ('volley@example.test', 'Volley Athlete') returning id
  `;
  const [athlete] = await sport<{ id: string; primary_sport: string }[]>`
    insert into athletes (user_id, display_name, grad_year, primary_sport)
    values (${user.id}, 'Volley Athlete', 2028, 'volleyball')
    returning id, primary_sport
  `;
  await sport`
    insert into athlete_additional_sports (athlete_id, sport_code)
    values (${athlete.id}, 'softball')
  `;
  await sport`
    update athletes set primary_sport = 'volleyball' where id = ${athlete.id}
  `;
  await sport`
    delete from athlete_additional_sports where athlete_id = ${athlete.id}
  `;
  await sport`
    insert into athlete_additional_sports (athlete_id, sport_code, role_code)
    values (${athlete.id}, 'rowing', 'COX')
  `;
  const saved = await sport<{ primary_sport: string; sport_code: string; role_code: string | null }[]>`
    select a.primary_sport, s.sport_code, s.role_code
    from athletes a
    join athlete_additional_sports s on s.athlete_id = a.id
    where a.id = ${athlete.id}
  `;
  let rejected = false;
  try {
    await sport`
      insert into athlete_additional_sports (athlete_id, sport_code)
      values (${athlete.id}, 'not-a-sport')
    `;
  } catch {
    rejected = true;
  }
  await sport.end();
  if (saved[0]?.primary_sport !== "volleyball" || saved[0]?.sport_code !== "rowing" || !rejected) {
    throw new Error(`sport round trip failed ${JSON.stringify(saved)} rejected=${rejected}`);
  }
  signatures.full = await signature("ah_upgrade_full");
  report.full = { plan: plan.action, repeat: repeat.action, sportRoundTrip: true };
}

const expected = signatures.clean;
for (const [name, value] of Object.entries(signatures)) {
  if (value !== expected) throw new Error(`${name} schema does not match the clean candidate`);
}
report.schemasMatch = Object.keys(signatures);
console.log(JSON.stringify(report, null, 2));
