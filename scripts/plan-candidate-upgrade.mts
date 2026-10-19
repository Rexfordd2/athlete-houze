/**
 * Checked plan for the 0039–0042 schema upgrade.
 *
 * The default command never opens a connection. Exit 0 happens only after
 * --read-schema reads an allowed target. This command never applies SQL.
 *
 *   npx tsx scripts/plan-candidate-upgrade.mts
 *   npx tsx scripts/plan-candidate-upgrade.mts --read-schema
 *
 * It does not load .env files. Pass DATABASE_URL_UNPOOLED or DATABASE_URL in
 * the environment when a target should be classified. Do not point it at
 * production. Preview inspection also needs
 * PREVIEW_DATABASE_ASSERTION=confirmed_non_production.
 */
import postgres from "postgres";
import {
  decideUpgradeAccess,
  loadCandidateUpgradeFiles,
  parseDatabaseLocator,
  planCandidateUpgrade,
  type CandidateSchemaSnapshot,
  type DatabaseLocator,
  type UpgradeAccessDecision,
} from "../src/lib/ops/candidate-schema-upgrade";

if (process.argv.includes("--apply")) {
  console.error("REFUSE: plan-candidate-upgrade never applies SQL");
  process.exit(3);
}

const readSchema = process.argv.includes("--read-schema");

interface ClassifiedTarget {
  source: "DATABASE_URL_UNPOOLED" | "DATABASE_URL";
  configured: boolean;
  host?: string;
  database?: string;
  pooled?: boolean;
  decision?: UpgradeAccessDecision;
}

function classify(source: ClassifiedTarget["source"], value: string | undefined): ClassifiedTarget {
  if (!value?.trim()) return { source, configured: false };
  let locator: DatabaseLocator;
  try {
    locator = parseDatabaseLocator(value);
  } catch (error) {
    const message = error instanceof Error ? error.message : "REFUSE: connection string could not be parsed";
    console.error(message);
    process.exit(3);
  }
  return {
    source,
    configured: true,
    host: locator.host,
    database: locator.database,
    pooled: locator.pooled,
    decision: decideUpgradeAccess({
      host: locator.host,
      database: locator.database,
      pooled: locator.pooled,
      assertion: process.env.PREVIEW_DATABASE_ASSERTION,
      applyRequested: false,
      applyAuthorization: null,
    }),
  };
}

const targets = [
  classify("DATABASE_URL_UNPOOLED", process.env.DATABASE_URL_UNPOOLED),
  classify("DATABASE_URL", process.env.DATABASE_URL),
];

const selected = targets.find((target) => target.configured) ?? null;
const decision =
  selected?.decision ??
  decideUpgradeAccess({
    applyRequested: false,
    assertion: process.env.PREVIEW_DATABASE_ASSERTION,
    applyAuthorization: null,
  });

if (targets.some((target) => target.decision?.classification === "production")) {
  console.log(
    JSON.stringify(
      {
        schemaRead: false,
        applyExecuted: false,
        decision: targets.find((target) => target.decision?.classification === "production")?.decision,
        targets: targets.map(publicTarget),
      },
      null,
      2,
    ),
  );
  process.exit(3);
}

if (!readSchema || !selected?.configured) {
  console.log(
    JSON.stringify(
      {
        schemaRead: false,
        applyExecuted: false,
        decision,
        targets: targets.map(publicTarget),
        note: "No connection was opened. A missing or unread schema is not a passed inspect.",
      },
      null,
      2,
    ),
  );
  process.exit(decision.inspect ? 2 : decision.classification === "unconfigured" ? 2 : 3);
}

if (!decision.inspect) {
  console.log(
    JSON.stringify(
      {
        schemaRead: false,
        applyExecuted: false,
        decision,
        targets: targets.map(publicTarget),
      },
      null,
      2,
    ),
  );
  process.exit(3);
}

const connectionString =
  selected.source === "DATABASE_URL_UNPOOLED"
    ? process.env.DATABASE_URL_UNPOOLED
    : process.env.DATABASE_URL;
const sql = openReadOnly(connectionString ?? "", selected);
let exitCode = 1;
try {
  const snapshot = await readSnapshot(sql);
  const plan = planCandidateUpgrade(snapshot, loadCandidateUpgradeFiles());
  console.log(
    JSON.stringify(
      {
        schemaRead: true,
        applyExecuted: false,
        decision,
        plan: {
          action: plan.action,
          wallClockStamp: plan.wallClockStamp,
          journalRowCount: plan.journalRowCount,
          reasons: plan.reasons,
          steps: plan.steps,
        },
        targets: targets.map(publicTarget),
      },
      null,
      2,
    ),
  );
  exitCode = plan.action === "refuse" ? 4 : 0;
} finally {
  await sql.end();
}
process.exit(exitCode);

function publicTarget(target: ClassifiedTarget) {
  return {
    source: target.source,
    configured: target.configured,
    host: target.host ?? null,
    database: target.database ?? null,
    pooled: target.pooled ?? null,
    classification: target.decision?.classification ?? null,
  };
}

function openReadOnly(connectionString: string, target: ClassifiedTarget) {
  const locator = parseDatabaseLocator(connectionString);
  if (locator.host !== target.host || locator.database !== target.database) {
    throw new Error("REFUSE: connection target changed before the read");
  }
  if (locator.host.endsWith(".neon.tech")) {
    return postgres(connectionString, { max: 1, ssl: "require", connect_timeout: 15 });
  }
  return postgres({
    host: locator.host,
    user: locator.user ?? process.env.LOCAL_REHEARSAL_USER ?? "ubuntu",
    database: locator.database,
    max: 1,
    connect_timeout: 15,
    onnotice: () => undefined,
  });
}

function quotedCodes(definition: string | null): string[] | null {
  if (!definition) return null;
  return [...definition.matchAll(/'([^']+)'/g)].map((match) => match[1] ?? "");
}

async function readSnapshot(db: ReturnType<typeof postgres>): Promise<CandidateSchemaSnapshot> {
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
