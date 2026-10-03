import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import os from 'node:os';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const migrationDir = path.join(root, 'src/db/migrations');
const hash = (value) => createHash('sha256').update(value).digest('hex');
const defaultColumns = [
  ['autopilot_actions', 'status', 'todo', 'action_status'],
  ['autopilot_actions', 'priority', 'medium', 'action_priority'],
  ['autopilot_actions', 'approval_status', 'draft', 'approval_status'],
  ['agent_runs', 'approval_status', 'draft', 'approval_status'],
  ['autopilot_plans', 'approval_status', 'draft', 'approval_status'],
];

export function assertDevelopmentEnvironment(env = process.env) {
  for (const name of ['NODE_ENV', 'APP_ENV', 'VERCEL_ENV']) {
    if (env[name] && !['development', 'test', 'local'].includes(env[name])) {
      throw new Error(`Rehearsal refuses ${name} outside local development/test`);
    }
  }
  // Refuse inherited connection configuration. This runner never consumes a URL,
  // opens a socket, or accepts an existing DB / data directory.
  for (const name of ['DATABASE_URL', 'POSTGRES_URL', 'POSTGRES_URL_NON_POOLING',
    'SUPABASE_DB_URL', 'DIRECT_URL', 'RECRUITING_NATIVE_ADMIN_URL', 'PGHOST',
    'PGSERVICE', 'PGDATABASE']) {
    if (env[name]) throw new Error(`Rehearsal refuses inherited ${name}`);
  }
}

export async function readPinnedMigrations() {
  const manifest = JSON.parse(await readFile(path.join(here, 'migration-hashes.json'), 'utf8'));
  const journalBytes = await readFile(path.join(migrationDir, 'meta/_journal.json'));
  assert.equal(hash(journalBytes), manifest.journalSha256,
    'Journal changed; review and explicitly update the rehearsal manifest');
  assert.deepEqual(manifest.migrations.map(({ idx, file }) => ({ idx, file })),
    JSON.parse(journalBytes.toString('utf8')).entries.map(({ idx, tag }) => ({ idx, file: `${tag}.sql` })),
    'Manifest must cover the complete journal in its recorded order');
  const files = [];
  for (const entry of manifest.migrations) {
    assert.match(entry.file, /^\d{4}_[a-z0-9_]+\.sql$/);
    const bytes = await readFile(path.join(migrationDir, entry.file));
    assert.equal(hash(bytes), entry.sha256, `Unreviewed migration change: ${entry.file}`);
    files.push({ ...entry, sql: bytes.toString('utf8') });
  }
  return { manifest, files };
}

async function defaults(db) {
  const result = [];
  for (const [table, column] of defaultColumns) {
    const row = (await db.query(`SELECT data_type, udt_name, column_default
      FROM information_schema.columns WHERE table_schema = 'public'
      AND table_name = $1 AND column_name = $2`, [table, column])).rows[0];
    result.push({ table, column, ...row });
  }
  return result;
}

// Only reachable with this module's fresh embedded database. Historical SQL is
// executed byte-for-byte; adaptation is separate and transactionally reversible.
export async function apply0003WithDefaultAdapter(db, migration) {
  assert.equal(migration.file, '0003_sprint4_hardening.sql');
  await db.transaction(async (tx) => {
    const before = await defaults(tx);
    for (const [i, [table, column, value]] of defaultColumns.entries()) {
      assert.equal(before[i].data_type, 'text', `Unexpected ${table}.${column} type`);
      assert.equal(before[i].column_default, `'${value}'::text`, `Unexpected ${table}.${column} default`);
      await tx.exec(`ALTER TABLE "${table}" ALTER COLUMN "${column}" DROP DEFAULT`);
    }
    await tx.exec(migration.sql);
    for (const [table, column, value, enumType] of defaultColumns) {
      await tx.exec(`ALTER TABLE "${table}" ALTER COLUMN "${column}" SET DEFAULT '${value}'::"${enumType}"`);
    }
  });
}

/** Pinned chain, including 0018, with the reviewed 0003 default adapter. No journal row. */
export async function applyReviewedDevelopmentSchema(db) {
  const { manifest, files } = await readPinnedMigrations();
  const applied = [];
  for (const migration of files.slice(0, 3)) {
    await db.transaction((tx) => tx.exec(migration.sql));
    applied.push(migration.file);
  }
  await assert.rejects(() => db.transaction((tx) => tx.exec(files[3].sql)),
    (error) => error.code === '42804' && /default.*status.*cast/i.test(error.message));
  await apply0003WithDefaultAdapter(db, files[3]);
  applied.push(files[3].file);
  for (const migration of files.slice(4)) {
    try { await db.transaction((tx) => tx.exec(migration.sql)); }
    catch (error) { throw new Error(`Unchanged migration ${migration.file} failed: ${error.message}`, { cause: error }); }
    applied.push(migration.file);
  }
  if ((await db.query("SELECT to_regclass('drizzle.__drizzle_migrations') AS name")).rows[0].name) {
    throw new Error('Refusing a fabricated Drizzle migration history');
  }
  return {
    manifestSha256: hash(JSON.stringify(manifest.migrations.map(({ file, sha256 }) => ({ file, sha256 })))),
    applied,
    adaptation: '0003 transactional default drop/restore',
    drizzleJournalWritten: false,
  };
}

const athleteId = '11111111-1111-4111-8111-111111111111';
async function seed(db) {
  await db.exec(`INSERT INTO users(id,email,full_name) VALUES
    ('22222222-2222-4222-8222-222222222222','rehearsal@example.invalid','Synthetic owner');
    INSERT INTO athletes(id,user_id,grad_year,display_name) VALUES
    ('${athleteId}','22222222-2222-4222-8222-222222222222',2027,'Synthetic athlete');
    INSERT INTO autopilot_actions(athlete_id,category,title,description,why_it_matters,instructions,expected_outcome)
    VALUES ('${athleteId}','training','Synthetic action','Test','Test','Test','Test');
    INSERT INTO agent_runs(athlete_id,agent_id,input_json,output_json,confidence_score)
    VALUES ('${athleteId}','synthetic','{}','{}',1);
    INSERT INTO autopilot_plans(athlete_id,plan_date,plan_json,confidence_score)
    VALUES ('${athleteId}','2026-10-01T00:00:00Z','{}',1);`);
}

/**
 * Fresh, disposable development database. Returns a live embedded DB for an
 * optional local integration caller; caller must close it. No migration journal
 * is created. Throws on any unexpected migration rather than skipping SQL.
 */
export async function createRehearsedDatabase() {
  assertDevelopmentEnvironment();
  const { manifest, files } = await readPinnedMigrations();
  const require = createRequire(path.join(root, 'scripts/recruiting-transfer-proof/package.json'));
  const { PGlite } = require('@electric-sql/pglite');
  // A fixed disposable database name satisfies the application development guard.
  // The directory is generated here, never supplied by a caller. The database
  // contains only this rehearsal's schema and synthetic fixtures.
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'houze-migration-rehearsal-'));
  let db;
  try {
    const bootstrap = await PGlite.create({ dataDir });
    try { await bootstrap.exec('CREATE DATABASE athlete_houze_transfer_dev'); }
    finally { await bootstrap.close(); }
    db = await PGlite.create({ dataDir, database: 'athlete_houze_transfer_dev' });
  } catch (error) {
    await rm(dataDir, { recursive: true, force: true });
    throw error;
  }
  const closeDatabase = db.close.bind(db);
  db.close = async () => {
    try { await closeDatabase(); }
    finally { await rm(dataDir, { recursive: true, force: true }); }
  };
  const checks = [];
  const evidence = {
    createdAt: new Date().toISOString(), engine: 'PGlite (embedded PostgreSQL; no native/server authentication)',
    source: manifest, checks, migrations: [], adaptations: [],
    productionMigrationApplied: false, drizzleJournalWritten: false,
    nativePostgresVerified: false, hostedProviderAuthVerified: false,
  };
  try {
    evidence.version = (await db.query('SELECT version()')).rows[0].version;
    evidence.database = (await db.query('SELECT current_database() AS name')).rows[0].name;
    assert.equal(evidence.database, 'athlete_houze_transfer_dev');
    for (const name of ['NODE_ENV', 'APP_ENV', 'VERCEL_ENV']) {
      for (const value of ['production', 'preview', 'staging']) {
        assert.throws(() => assertDevelopmentEnvironment({ [name]: value }));
      }
    }
    for (const name of ['DATABASE_URL', 'POSTGRES_URL', 'POSTGRES_URL_NON_POOLING', 'SUPABASE_DB_URL',
      'DIRECT_URL', 'RECRUITING_NATIVE_ADMIN_URL', 'PGHOST', 'PGSERVICE', 'PGDATABASE']) {
      assert.throws(() => assertDevelopmentEnvironment({ [name]: 'synthetic-config' }));
    }
    checks.push('production/preview/staging and inherited connection configuration refused');
    for (const migration of files.slice(0, 3)) {
      await db.transaction((tx) => tx.exec(migration.sql));
      evidence.migrations.push(migration.file);
    }
    const before = await defaults(db);
    await assert.rejects(() => db.transaction((tx) => tx.exec(files[3].sql)),
      (error) => error.code === '42804' && /default.*status.*cast/i.test(error.message));
    assert.deepEqual(await defaults(db), before);
    assert.equal((await db.query("SELECT to_regtype('public.action_status') AS name")).rows[0].name, null);
    checks.push('unmodified 0003 fails on text-to-enum default; transaction restores pre-migration schema');
    await seed(db);
    // Invalid values must not be remapped/coerced by the default compatibility adapter.
    for (const [table, column] of [['autopilot_actions', 'category'], ...defaultColumns.map(([t, c]) => [t, c])]) {
      const old = (await db.query(`SELECT "${column}" AS value FROM "${table}"`)).rows[0].value;
      await db.exec(`UPDATE "${table}" SET "${column}" = 'invalid_fixture_value'`);
      await assert.rejects(() => apply0003WithDefaultAdapter(db, files[3]),
        (error) => error.code === '22P02' && /invalid input value for enum/.test(error.message));
      assert.deepEqual(await defaults(db), before);
      assert.equal((await db.query(`SELECT "${column}" AS value FROM "${table}"`)).rows[0].value, 'invalid_fixture_value');
      assert.equal((await db.query("SELECT to_regtype('public.action_status') AS name")).rows[0].name, null);
      await db.query(`UPDATE "${table}" SET "${column}" = $1`, [old]);
      checks.push(`invalid ${table}.${column} aborts without value conversion or partial DDL/default changes`);
    }
    await apply0003WithDefaultAdapter(db, files[3]);
    evidence.migrations.push(files[3].file);
    evidence.adaptations.push({ migration: files[3].file, kind: 'transactional default drop/restore', columns: defaultColumns });
    for (const [i, [, , value, enumType]] of defaultColumns.entries()) {
      const after = await defaults(db);
      assert.equal(after[i].udt_name, enumType);
      assert.equal(after[i].column_default, `'${value}'::${enumType}`);
    }
    assert.deepEqual((await db.query('SELECT category,status,priority,approval_status,action_key FROM autopilot_actions')).rows,
      [{ category: 'training', status: 'todo', priority: 'medium', approval_status: 'draft', action_key: 'training-primary' }]);
    await db.exec(`INSERT INTO autopilot_actions(athlete_id,category,action_key,title,description,why_it_matters,instructions,expected_outcome)
      VALUES ('${athleteId}','recruiting','recruiting-outreach','Default check','Test','Test','Test','Test')`);
    assert.deepEqual((await db.query("SELECT status,priority,approval_status FROM autopilot_actions WHERE category = 'recruiting'")).rows,
      [{ status: 'todo', priority: 'medium', approval_status: 'draft' }]);
    await db.exec(`INSERT INTO agent_runs(athlete_id,agent_id,input_json,output_json,confidence_score)
      VALUES ('${athleteId}','default-check','{}','{}',1);
      INSERT INTO autopilot_plans(athlete_id,plan_date,plan_json,confidence_score)
      VALUES ('${athleteId}','2026-10-02T00:00:00Z','{}',1);`);
    for (const table of ['agent_runs', 'autopilot_plans']) {
      assert.deepEqual((await db.query(`SELECT approval_status FROM "${table}"`)).rows,
        [{ approval_status: 'draft' }, { approval_status: 'draft' }]);
    }
    checks.push('existing valid values preserved; five exact enum defaults restored; inserts into all three tables receive expected defaults');
    await db.exec(`DELETE FROM autopilot_actions; DELETE FROM agent_runs; DELETE FROM autopilot_plans;
      DELETE FROM athletes; DELETE FROM users;`);
    for (const migration of files.slice(4)) {
      try { await db.transaction((tx) => tx.exec(migration.sql)); }
      catch (error) { throw new Error(`Unchanged migration ${migration.file} failed: ${error.message}`, { cause: error }); }
      evidence.migrations.push(migration.file);
    }
    assert.equal((await db.query("SELECT to_regclass('drizzle.__drizzle_migrations') AS name")).rows[0].name, null);
    checks.push('entire pinned migration chain executed without a fabricated Drizzle history');
    evidence.schemaTables = (await db.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows.map((r) => r.tablename);
    evidence.boundAckColumn = (await db.query("SELECT data_type FROM information_schema.columns WHERE table_name='recruiting_transfer_outbox' AND column_name='bound_ack'")).rows[0];
    assert.deepEqual(evidence.boundAckColumn, { data_type: 'jsonb' });
    evidence.completed = true;
    evidence.runnerSha256 = hash(await readFile(fileURLToPath(import.meta.url)));
    return { db, evidence };
  } catch (error) {
    await db.close();
    error.rehearsalEvidence = { ...evidence, completed: false, failure: error.message };
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args.length && !(args.length === 2 && args[0] === '--out')) throw new Error('Usage: node rehearse.mjs [--out evidence.json]');
  const out = args[1] ? path.resolve(args[1]) : null;
  try {
    const { db, evidence } = await createRehearsedDatabase();
    await db.close();
    evidence.runnerSha256 = hash(await readFile(fileURLToPath(import.meta.url)));
    if (out) await writeFile(out, JSON.stringify(evidence, null, 2) + '\n');
    console.log(JSON.stringify({ completed: true, migrationCount: evidence.migrations.length, checks: evidence.checks, out }, null, 2));
  } catch (error) {
    if (out && error.rehearsalEvidence) await writeFile(out, JSON.stringify(error.rehearsalEvidence, null, 2) + '\n');
    console.error(error.message);
    process.exitCode = 1;
  }
}
