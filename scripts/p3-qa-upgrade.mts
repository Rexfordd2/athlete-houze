/**
 * Isolated P3 QA upgrade for migrations 0039–0042.
 *
 * Does not load env files. Does not open a connection unless `--read-schema`
 * or `--apply` is present and the identity gate allows it. `--apply` writes
 * only after the connected database still matches the empty 39-row report.
 *
 *   npx tsx scripts/p3-qa-upgrade.mts
 *   npx tsx scripts/p3-qa-upgrade.mts --read-schema
 *   npx tsx scripts/p3-qa-upgrade.mts --apply
 */
import type { Sql, TransactionSql } from "postgres";
import {
  CANDIDATE_UPGRADE_LOCK_KEY,
  loadCandidateUpgradeFiles,
  parseDatabaseLocator,
  planCandidateUpgrade,
  type CandidateSchemaSnapshot,
  type DatabaseLocator,
} from "../src/lib/ops/candidate-schema-upgrade";
import {
  P3_QA_DATABASE,
  assessP3QaUpgrade,
  decideP3QaAccess,
  type P3QaAccessDecision,
} from "../src/lib/ops/p3-qa-upgrade";

const readSchema = process.argv.includes("--read-schema");
const applyRequested = process.argv.includes("--apply");

interface ClassifiedTarget {
  source: "DATABASE_URL_UNPOOLED" | "DATABASE_URL";
  configured: boolean;
  locator?: DatabaseLocator;
  decision?: P3QaAccessDecision;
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
    locator,
    decision: decideP3QaAccess({
      host: locator.host,
      database: locator.database,
      pooled: locator.pooled,
      projectId: process.env.P3_QA_PROJECT_ID,
      branchId: process.env.P3_QA_BRANCH_ID,
      assertion: process.env.P3_QA_DATABASE_ASSERTION,
      applyRequested,
      applyAuthorization: applyRequested ? process.env.P3_QA_UPGRADE_APPLY_AUTHORIZATION : null,
    }),
  };
}

const targets = [
  classify("DATABASE_URL_UNPOOLED", process.env.DATABASE_URL_UNPOOLED),
  classify("DATABASE_URL", process.env.DATABASE_URL),
];
const selected =
  targets.find((target) => target.source === "DATABASE_URL_UNPOOLED" && target.configured) ??
  targets.find((target) => target.configured) ??
  null;
const decision =
  selected?.decision ??
  decideP3QaAccess({
    projectId: process.env.P3_QA_PROJECT_ID,
    branchId: process.env.P3_QA_BRANCH_ID,
    assertion: process.env.P3_QA_DATABASE_ASSERTION,
    applyRequested,
    applyAuthorization: null,
  });

function publicTargets() {
  return targets.map((target) => ({
    source: target.source,
    configured: target.configured,
    host: target.locator?.host ?? null,
    database: target.locator?.database ?? null,
    pooled: target.locator?.pooled ?? null,
    classification: target.decision?.classification ?? null,
  }));
}

if (targets.some((target) => target.decision?.classification === "production" || target.decision?.classification === "archived")) {
  console.log(JSON.stringify({ schemaRead: false, applyExecuted: false, decision, targets: publicTargets() }, null, 2));
  process.exit(3);
}

if ((!readSchema && !applyRequested) || !selected?.configured || !selected.locator) {
  console.log(
    JSON.stringify(
      {
        schemaRead: false,
        applyExecuted: false,
        decision,
        targets: publicTargets(),
        note: "No connection was opened. A missing or unread schema is not a passed inspect.",
      },
      null,
      2,
    ),
  );
  process.exit(decision.inspect ? 2 : decision.classification === "unconfigured" ? 2 : 3);
}

if (applyRequested && !decision.apply) {
  console.log(JSON.stringify({ schemaRead: false, applyExecuted: false, decision, targets: publicTargets() }, null, 2));
  process.exit(3);
}

if (!decision.inspect) {
  console.log(JSON.stringify({ schemaRead: false, applyExecuted: false, decision, targets: publicTargets() }, null, 2));
  process.exit(3);
}

const connectionString =
  selected.source === "DATABASE_URL_UNPOOLED"
    ? process.env.DATABASE_URL_UNPOOLED
    : process.env.DATABASE_URL;
const { default: postgres } = await import("postgres");
const locator = parseDatabaseLocator(connectionString ?? "");
if (locator.host !== selected.locator.host || locator.database !== selected.locator.database) {
  throw new Error("REFUSE: connection target changed before the read");
}
const sql = postgres(connectionString ?? "", {
  max: 1,
  ssl: locator.host.endsWith(".neon.tech") ? "require" : undefined,
  connect_timeout: 15,
});

let exitCode = 1;
try {
  const observation = await readObservation(sql);
  const files = loadCandidateUpgradeFiles();
  const assessment = assessP3QaUpgrade(observation, files);
  if (!applyRequested) {
    console.log(
      JSON.stringify(
        {
          schemaRead: true,
          applyExecuted: false,
          decision,
          assessment: { write: assessment.write, action: assessment.plan.action, reasons: assessment.reasons },
          counts: {
            database: observation.databaseName,
            users: observation.userCount,
            athletes: observation.athleteCount,
            journal: observation.snapshot.journal.length,
          },
          targets: publicTargets(),
        },
        null,
        2,
      ),
    );
    exitCode = 0;
  } else if (!assessment.write) {
    console.log(
      JSON.stringify(
        {
          schemaRead: true,
          applyExecuted: false,
          decision,
          assessment: { write: false, action: assessment.plan.action, reasons: assessment.reasons },
          targets: publicTargets(),
        },
        null,
        2,
      ),
    );
    exitCode = 4;
  } else {
    await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(${CANDIDATE_UPGRADE_LOCK_KEY})`;
      const locked = await readObservation(tx);
      const lockedAssessment = assessP3QaUpgrade(locked, files);
      if (!lockedAssessment.write) {
        throw new Error(lockedAssessment.reasons.join("; ") || "REFUSE: P3 QA changed before the upgrade");
      }
      for (const file of files) {
        const step = lockedAssessment.plan.steps.find((item) => item.tag === file.tag);
        if (step?.action !== "apply") continue;
        for (const statement of file.statements) {
          if (/\b(truncate|delete\s+from|drop\s+table)\b/i.test(statement)) {
            throw new Error(`REFUSE: ${file.tag} is not an additive candidate upgrade`);
          }
          await tx.unsafe(statement);
        }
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
    const after = await readObservation(sql);
    const repeat = planCandidateUpgrade(after.snapshot, files);
    if (repeat.action !== "skip" || after.userCount !== 0 || after.athleteCount !== 0) {
      throw new Error("REFUSE: P3 QA upgrade did not finish on an empty 0042 schema");
    }
    if (after.databaseName.toLowerCase() !== P3_QA_DATABASE) {
      throw new Error("REFUSE: connected database changed during the upgrade");
    }
    console.log(
      JSON.stringify(
        {
          schemaRead: true,
          applyExecuted: true,
          decision,
          repeat: repeat.action,
          journal: after.snapshot.journal.length,
          targets: publicTargets(),
        },
        null,
        2,
      ),
    );
    exitCode = 0;
  }
} finally {
  await sql.end();
}
process.exit(exitCode);

function quotedCodes(definition: string | null): string[] | null {
  if (!definition) return null;
  return [...definition.matchAll(/'([^']+)'/g)].map((match) => match[1] ?? "");
}

async function readObservation(db: Sql | TransactionSql): Promise<{
  databaseName: string;
  userCount: number;
  athleteCount: number;
  snapshot: CandidateSchemaSnapshot;
}> {
  const current = await db<{ name: string }[]>`select current_database() as name`;
  const users = await db<{ count: string }[]>`select count(*)::text as count from users`;
  const athletes = await db<{ count: string }[]>`select count(*)::text as count from athletes`;
  const tables = await db<{ table_name: string }[]>`
    select table_name from information_schema.tables where table_schema = 'public'
  `;
  const tableSet = new Set(tables.map((row) => row.table_name));
  const columns = await db<{ table_name: string; column_name: string }[]>`
    select table_name, column_name from information_schema.columns where table_schema = 'public'
  `;
  const indexes = await db<{ indexname: string }[]>`
    select indexname from pg_indexes where schemaname = 'public'
  `;
  const constraints = await db<{ conname: string }[]>`
    select conname from pg_constraint c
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
    databaseName: current[0]?.name ?? "",
    userCount: Number(users[0]?.count ?? "0"),
    athleteCount: Number(athletes[0]?.count ?? "0"),
    snapshot: {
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
    },
  };
}
