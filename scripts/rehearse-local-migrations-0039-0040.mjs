/**
 * Disposable local Postgres rehearsal for migrations 0000..0040.
 * Never reads DATABASE_URL and never contacts a hosted database.
 *
 * Usage: node scripts/rehearse-local-migrations-0039-0040.mjs
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const journal = JSON.parse(
  readFileSync(path.join(root, "src/db/migrations/meta/_journal.json"), "utf8"),
);
function localDb(database) {
  return postgres({
    host: process.env.LOCAL_REHEARSAL_HOST ?? "/var/run/postgresql",
    user: process.env.LOCAL_REHEARSAL_USER ?? "ubuntu",
    database,
    max: 1,
    onnotice: () => undefined,
  });
}

function migrationSql(tag) {
  return readFileSync(path.join(root, "src/db/migrations", `${tag}.sql`), "utf8").replaceAll(
    "--> statement-breakpoint",
    "",
  );
}

async function recreate(sql, name) {
  await sql.unsafe(`DROP DATABASE IF EXISTS ${name}`);
  await sql.unsafe(`CREATE DATABASE ${name}`);
}

async function apply(database, tags) {
  const db = localDb(database);
  const applied = [];
  try {
    for (const tag of tags) {
      try {
        await db.unsafe(migrationSql(tag));
        applied.push(tag);
      } catch (error) {
        return {
          applied,
          failed: tag,
          message: error instanceof Error ? error.message : String(error),
        };
      }
    }
    return { applied, failed: null, message: null };
  } finally {
    await db.end();
  }
}

async function counts(database) {
  const db = localDb(database);
  try {
    const [saves] = await db`select count(*)::int as count from college_universe_research_saves`;
    const [requests] = await db`select count(*)::int as count from college_universe_verification_requests`;
    const [columns] = await db`
      select count(*)::int as count
      from information_schema.columns
      where table_name = 'college_universe_research_saves' and column_name = 'athlete_id'
    `;
    return { saves: saves.count, requests: requests.count, athleteIdColumn: columns.count };
  } finally {
    await db.end();
  }
}

const tags = journal.entries.map((entry) => entry.tag);
const through0038 = tags.filter((tag) => tag < "0039");
const from0039 = tags.filter((tag) => tag >= "0039");

const admin = localDb("postgres");
await recreate(admin, "ah_migrate_clean");
await recreate(admin, "ah_migrate_inplace");
await admin.end();

const clean = await apply("ah_migrate_clean", tags);
let reapply0003 = { ok: false, message: "clean install did not reach 0003" };
if (!clean.failed) {
  const again = localDb("ah_migrate_clean");
  try {
    await again.unsafe(migrationSql("0003_sprint4_hardening"));
    reapply0003 = { ok: true, message: null };
  } catch (error) {
    reapply0003 = {
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    };
  } finally {
    await again.end();
  }
}
const inplaceBase = await apply("ah_migrate_inplace", through0038);
let inplaceUpgrade = null;
let rollback = null;
if (!inplaceBase.failed) {
  const setup = localDb("ah_migrate_inplace");
  await setup`
    insert into users (email, full_name, role)
    values ('sibling-a@example.test', 'Guardian', 'guardian')
  `;
  const [user] = await setup`select id from users where email = 'sibling-a@example.test'`;
  const [athleteA] = await setup`
    insert into athletes (user_id, display_name, grad_year, primary_sport)
    values (${user.id}, 'Sibling A', 2028, 'basketball')
    returning id
  `;
  const [athleteB] = await setup`
    insert into athletes (user_id, display_name, grad_year, primary_sport)
    values (${user.id}, 'Sibling B', 2027, 'soccer')
    returning id
  `;
  await setup`
    insert into college_universe_research_saves (owner_subject, institution_public_key, list_kind)
    values ('legacy-owner', 'same-school', 'shortlist')
  `;
  await setup.end();

  inplaceUpgrade = await apply("ah_migrate_inplace", from0039);
  if (!inplaceUpgrade.failed) {
    const db = localDb("ah_migrate_inplace");
    await db`
      insert into college_universe_research_saves (owner_subject, athlete_id, institution_public_key, list_kind)
      values ('guardian', ${athleteA.id}, 'same-school', 'shortlist')
    `;
    await db`
      insert into college_universe_research_saves (owner_subject, athlete_id, institution_public_key, list_kind)
      values ('guardian', ${athleteB.id}, 'same-school', 'shortlist')
    `;
    let duplicateRefused = false;
    try {
      await db`
        insert into college_universe_research_saves (owner_subject, athlete_id, institution_public_key, list_kind)
        values ('guardian', ${athleteA.id}, 'same-school', 'shortlist')
      `;
    } catch (error) {
      duplicateRefused =
        (error && typeof error === "object" && "code" in error && error.code === "23505") ||
        /duplicate key/i.test(error instanceof Error ? error.message : String(error));
    }
    const race = await Promise.allSettled([
      db`
        insert into college_universe_research_saves (owner_subject, athlete_id, institution_public_key, list_kind)
        values ('guardian', ${athleteA.id}, 'race-school', 'shortlist')
      `,
      db`
        insert into college_universe_research_saves (owner_subject, athlete_id, institution_public_key, list_kind)
        values ('guardian', ${athleteA.id}, 'race-school', 'shortlist')
      `,
    ]);
    const raceInserted = race.filter((result) => result.status === "fulfilled").length;
    const raceRejected = race.filter((result) => result.status === "rejected").length;
    const [legacyOnA] = await db`
      select count(*)::int as count
      from college_universe_research_saves
      where athlete_id = ${athleteA.id}
        and list_kind = 'shortlist'
        and athlete_id is not null
        and institution_public_key = 'same-school'
    `;
    const [legacyOnB] = await db`
      select count(*)::int as count
      from college_universe_research_saves
      where athlete_id = ${athleteB.id}
        and list_kind = 'shortlist'
        and institution_public_key = 'same-school'
    `;
    const [legacyNullShortlist] = await db`
      select count(*)::int as count
      from college_universe_research_saves
      where athlete_id is null and list_kind = 'shortlist'
    `;
    const before = await db`select count(*)::int as count from college_universe_research_saves`;
    const legacy = await db`
      select athlete_id from college_universe_research_saves where owner_subject = 'legacy-owner'
    `;
    let rollbackRefused = false;
    let rollbackMessage = "";
    try {
      const rollbackSql = readFileSync(
        path.join(root, "src/db/rollbacks/0039_research_saves_athlete_scope.rollback.sql"),
        "utf8",
      );
      await db.unsafe(rollbackSql);
    } catch (error) {
      rollbackRefused = true;
      rollbackMessage = error instanceof Error ? error.message : String(error);
    }
    const after = await db`select count(*)::int as count from college_universe_research_saves`;
    const column = await db`
      select count(*)::int as count
      from information_schema.columns
      where table_name = 'college_universe_research_saves' and column_name = 'athlete_id'
    `;
    rollback = {
      siblingRows: before[0].count,
      duplicateRefused,
      raceInserted,
      raceRejected,
      activeShortlistA: legacyOnA.count,
      activeShortlistB: legacyOnB.count,
      legacyNullShortlist: legacyNullShortlist.count,
      legacyAthleteId: legacy[0]?.athlete_id ?? null,
      rollbackRefused,
      rollbackMessage,
      rowsAfter: after[0].count,
      athleteIdColumnRemains: column[0].count,
    };
    await db.end();
  }
}

const report = {
  journalHead: tags.at(-1),
  journalIndex39: journal.entries.find((entry) => entry.idx === 39)?.tag,
  journalIndex40: journal.entries.find((entry) => entry.idx === 40)?.tag,
  clean,
  reapply0003,
  historicalAccommodation:
    "0003 drops text defaults inside the migration before the enum cast, and skips columns that are already enums.",
  inplaceBase,
  inplaceUpgrade,
  rollback,
  cleanCounts: clean.failed ? null : await counts("ah_migrate_clean"),
};

console.log(JSON.stringify(report, null, 2));
if (
  clean.failed ||
  !reapply0003.ok ||
  inplaceBase.failed ||
  inplaceUpgrade?.failed ||
  !rollback?.rollbackRefused ||
  !rollback.duplicateRefused ||
  rollback.raceInserted !== 1 ||
  rollback.raceRejected !== 1 ||
  rollback.activeShortlistA !== 1 ||
  rollback.activeShortlistB !== 1 ||
  rollback.legacyNullShortlist !== 1 ||
  rollback.rowsAfter !== rollback.siblingRows
) {
  process.exitCode = 1;
}
