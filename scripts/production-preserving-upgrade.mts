/**
 * Populated-database upgrade for migrations 0039–0042.
 *
 * Default: read-only inspection of the production endpoint in .env.local.
 * Rehearsal writes are a separate invocation and refuse the live endpoint.
 *
 *   npx tsx scripts/production-preserving-upgrade.mts
 *   npx tsx scripts/production-preserving-upgrade.mts --rehearsal
 *   PRODUCTION_REHEARSAL_ASSERTION=confirmed_production_derived_rehearsal \
 *   PRODUCTION_PRESERVING_AUTHORIZATION=authorized_production_derived_0039_0042 \
 *   PRODUCTION_REHEARSAL_PROJECT_ID=spring-king-25884763 \
 *   PRODUCTION_REHEARSAL_PARENT_BRANCH_ID=br-wispy-mud-adomcgko \
 *   PRODUCTION_REHEARSAL_BRANCH_ID=br-old-king-ad7nuvl7 \
 *   DATABASE_URL=<direct rehearsal url> \
 *   npx tsx scripts/production-preserving-upgrade.mts --rehearsal --apply
 *
 * Never prints a connection string. Does not call the empty-database QA planner.
 */
import { readFileSync } from "node:fs";
import postgres from "postgres";
import {
  loadCandidateUpgradeFiles,
  parseDatabaseLocator,
  type CandidateSchemaSnapshot,
} from "../src/lib/ops/candidate-schema-upgrade";
import {
  PRESERVATION_TABLES,
  PRODUCTION_PRESERVING_LOCK_KEY,
  PRODUCTION_REHEARSAL_ASSERTION,
  ProductionUpgradeRefuseError,
  applyPopulatedUpgrade,
  assessPopulatedUpgrade,
  decideProductionPreservingAccess,
  hashIdentityList,
  type ProductionPopulation,
} from "../src/lib/ops/production-preserving-upgrade";

const rehearsal = process.argv.includes("--rehearsal");
const apply = process.argv.includes("--apply");
if (apply && !rehearsal) {
  throw new ProductionUpgradeRefuseError("REFUSE: --apply is rehearsal-only");
}

function envValue(name: string): string {
  return process.env[name]?.trim() ?? "";
}

function databaseUrl(): string {
  if (rehearsal) {
    const url = envValue("DATABASE_URL");
    if (!url) throw new ProductionUpgradeRefuseError("REFUSE: rehearsal DATABASE_URL is not set");
    return url;
  }
  const text = readFileSync(".env.local", "utf8");
  const line = text.split(/\r?\n/).find((row) => row.startsWith("DATABASE_URL="));
  if (!line) throw new ProductionUpgradeRefuseError("REFUSE: DATABASE_URL is not in .env.local");
  let value = line.slice("DATABASE_URL=".length).trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  return value;
}

function candidateStamps(snapshot: CandidateSchemaSnapshot) {
  return snapshot.journal.filter(
    (row) => row.createdAt >= 1_784_000_000_039 && row.createdAt <= 1_784_000_000_042,
  );
}

function quotedCodes(definition: string | null): string[] | null {
  if (!definition) return null;
  return [...definition.matchAll(/'([^']+)'/g)].map((match) => match[1] ?? "");
}

async function main() {
  const url = databaseUrl();
  const locator = parseDatabaseLocator(url);
  const decision = decideProductionPreservingAccess({
    host: locator.host,
    database: locator.database,
    pooled: locator.pooled,
    projectId: envValue("PRODUCTION_REHEARSAL_PROJECT_ID"),
    parentBranchId: envValue("PRODUCTION_REHEARSAL_PARENT_BRANCH_ID"),
    branchId: envValue("PRODUCTION_REHEARSAL_BRANCH_ID"),
    mode: rehearsal ? "rehearsal" : "inspect-production",
    applyRequested: apply,
    authorization: envValue("PRODUCTION_PRESERVING_AUTHORIZATION"),
    assertion: envValue("PRODUCTION_REHEARSAL_ASSERTION") || (rehearsal ? "" : PRODUCTION_REHEARSAL_ASSERTION),
  });
  if (!decision.inspect || (apply && !decision.apply)) {
    throw new ProductionUpgradeRefuseError(decision.reasons.join("; ") || "REFUSE: target is not allowed");
  }

  const sql = postgres(url, {
    max: 1,
    ssl: "require",
    connect_timeout: 20,
    onnotice: () => undefined,
  });
  try {
    if (!apply) await sql.unsafe("SET default_transaction_read_only = on");
    const readOnly = await sql<{ ro: string }[]>`
      select current_setting('transaction_read_only') as ro
    `;
    if (!apply && readOnly[0]?.ro !== "on") {
      throw new ProductionUpgradeRefuseError("REFUSE: inspection connection is not read-only");
    }
    const files = loadCandidateUpgradeFiles();
    const before = await readState(sql);
    const assessment = assessPopulatedUpgrade(before.snapshot, files, before.population);
    const report = {
      mode: rehearsal ? "rehearsal" : "inspect-production",
      host: locator.host,
      database: before.databaseName,
      pooled: locator.pooled,
      readOnly: !apply,
      apply,
      phase: assessment.phase,
      write: assessment.write && apply,
      reasons: assessment.reasons,
      steps: assessment.plan.steps,
      journal: assessment.journal,
      population: before.population,
      identity: before.identity,
      preservation: before.preservation,
    };
    console.log(JSON.stringify({ ...report, candidateStamps: candidateStamps(before.snapshot) }, null, 2));
    if (!apply) return;

    if (assessment.phase === "skip") {
      console.log(JSON.stringify({
        applied: false,
        repeat: "skip",
        identity: before.identity,
        population: before.population,
        preservation: before.preservation,
        journal: assessment.journal,
        candidateStamps: candidateStamps(before.snapshot),
      }, null, 2));
      return;
    }
    if (!assessment.write) {
      throw new ProductionUpgradeRefuseError(
        assessment.reasons.join("; ") || "REFUSE: rehearsal plan did not approve a write",
      );
    }
    await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(${PRODUCTION_PRESERVING_LOCK_KEY})`;
      const locked = await readState(tx);
      if (
        locked.identity.userIdHash !== before.identity.userIdHash ||
        locked.identity.athleteLinkHash !== before.identity.athleteLinkHash
      ) {
        throw new ProductionUpgradeRefuseError("REFUSE: identities changed before the lock");
      }
      const lockedAssessment = assessPopulatedUpgrade(locked.snapshot, files, locked.population);
      await applyPopulatedUpgrade(lockedAssessment, files, {
        async applyStatements(statements) {
          for (const statement of statements) await tx.unsafe(statement);
        },
        async journalHasHash(hash) {
          const rows = await tx<{ hash: string }[]>`
            select hash from drizzle.__drizzle_migrations where hash = ${hash}
          `;
          return rows.length > 0;
        },
        async insertJournal(hash, createdAt) {
          await tx`
            insert into drizzle.__drizzle_migrations (hash, created_at)
            values (${hash}, ${createdAt})
          `;
        },
      });
    });
    const after = await readState(sql);
    const repeat = assessPopulatedUpgrade(after.snapshot, files, after.population);
    if (repeat.phase !== "skip") {
      throw new ProductionUpgradeRefuseError("REFUSE: rehearsal was not idempotent");
    }
    if (
      after.identity.userIdHash !== before.identity.userIdHash ||
      after.identity.athleteLinkHash !== before.identity.athleteLinkHash
    ) {
      throw new ProductionUpgradeRefuseError("REFUSE: rehearsal changed user or athlete identity");
    }
    console.log(JSON.stringify({
      applied: true,
      repeat: repeat.phase,
      identityUnchanged: true,
      identity: after.identity,
      population: after.population,
      preservation: after.preservation,
      journal: repeat.journal,
      candidateStamps: candidateStamps(after.snapshot),
      primarySport: after.snapshot.primarySport,
      additionalSportCheckCodes: after.snapshot.additionalSportCheckCodes,
    }, null, 2));
  } finally {
    await sql.end({ timeout: 5 });
  }
}

type Queryable = {
  unsafe: (query: string) => Promise<Record<string, unknown>[]>;
};

async function readState(db: Queryable): Promise<{
  databaseName: string;
  snapshot: CandidateSchemaSnapshot;
  population: ProductionPopulation;
  identity: { userIdHash: string; athleteLinkHash: string };
  preservation: Record<string, number | "absent">;
}> {
  const identity = await db.unsafe("select current_database() as db");
  const tables = await db.unsafe(
    "select table_name from information_schema.tables where table_schema = 'public'",
  );
  const tableSet = new Set(tables.map((row) => String(row.table_name)));
  const columns = await db.unsafe(
    "select table_name, column_name from information_schema.columns where table_schema = 'public'",
  );
  const indexes = await db.unsafe("select indexname from pg_indexes where schemaname = 'public'");
  const constraints = await db.unsafe(`
    select conname
    from pg_constraint c
    join pg_namespace n on n.oid = c.connamespace
    where n.nspname = 'public'
  `);
  const sport = await db.unsafe(`
    select is_nullable, column_default
    from information_schema.columns
    where table_schema = 'public' and table_name = 'athletes' and column_name = 'primary_sport'
  `);
  const check = await db.unsafe(`
    select pg_get_constraintdef(oid) as def
    from pg_constraint
    where conname = 'athlete_additional_sports_code_chk'
  `);
  const stamps = await db.unsafe(
    "select hash, created_at::text as created_at from drizzle.__drizzle_migrations order by created_at, id",
  );
  const snapshot: CandidateSchemaSnapshot = {
    athletesTable: tableSet.has("athletes"),
    researchSavesTable: tableSet.has("college_universe_research_saves"),
    verificationRequestsTable: tableSet.has("college_universe_verification_requests"),
    columns: new Set(columns.map((row) => `${row.table_name}.${row.column_name}`)),
    indexes: new Set(indexes.map((row) => String(row.indexname))),
    constraints: new Set(constraints.map((row) => String(row.conname))),
    primarySport: sport[0]
      ? {
          nullable: sport[0].is_nullable === "YES",
          columnDefault: sport[0].column_default == null ? null : String(sport[0].column_default),
        }
      : null,
    additionalSportCheckCodes: quotedCodes(check[0]?.def == null ? null : String(check[0].def)),
    journal: stamps.map((row) => ({
      hash: String(row.hash),
      createdAt: Number(row.created_at),
    })),
  };
  const counts = await db.unsafe(`
    select 'users' as name, count(*)::text as rows from users
    union all select 'athletes', count(*)::text from athletes
    union all select 'journal', count(*)::text from drizzle.__drizzle_migrations
    union all select 'null_sport', count(*)::text from athletes where primary_sport is null
  `);
  const countOf = (name: string) => Number(counts.find((row) => row.name === name)?.rows ?? 0);
  const duplicateSaves = await db.unsafe(`
    select count(*)::text as n from (
      select owner_subject, institution_public_key, list_kind
      from college_universe_research_saves
      group by 1, 2, 3
      having count(*) > 1
    ) d
  `);
  const duplicateRequests = await db.unsafe(`
    select count(*)::text as n from (
      select owner_subject, institution_public_key
      from college_universe_verification_requests
      where status = 'open'
      group by 1, 2
      having count(*) > 1
    ) d
  `);
  const assignedResearch = snapshot.columns.has("college_universe_research_saves.athlete_id")
    ? await db.unsafe("select count(*)::text as n from college_universe_research_saves where athlete_id is not null")
    : [{ n: "0" }];
  const assignedVerification = snapshot.columns.has("college_universe_verification_requests.athlete_id")
    ? await db.unsafe("select count(*)::text as n from college_universe_verification_requests where athlete_id is not null")
    : [{ n: "0" }];
  const additionalRows = tableSet.has("athlete_additional_sports")
    ? await db.unsafe("select count(*)::text as n from athlete_additional_sports")
    : [{ n: "0" }];
  const users = await db.unsafe("select id::text as id from users order by id");
  const athletes = await db.unsafe("select id::text as id, user_id::text as user_id from athletes order by id");
  const preservation: Record<string, number | "absent"> = {};
  for (const table of PRESERVATION_TABLES) {
    if (!tableSet.has(table)) {
      preservation[table] = "absent";
      continue;
    }
    const rows = await db.unsafe(`select count(*)::text as n from public.${table}`);
    preservation[table] = Number(rows[0]?.n ?? 0);
  }
  return {
    databaseName: String(identity[0]?.db ?? ""),
    snapshot,
    population: {
      userCount: countOf("users"),
      athleteCount: countOf("athletes"),
      journalRowCount: countOf("journal"),
      duplicateResearchSaveKeys: Number(duplicateSaves[0]?.n ?? 0),
      duplicateOpenVerificationKeys: Number(duplicateRequests[0]?.n ?? 0),
      nullPrimarySport: countOf("null_sport"),
      nonNullResearchAthleteIds: Number(assignedResearch[0]?.n ?? 0),
      nonNullVerificationAthleteIds: Number(assignedVerification[0]?.n ?? 0),
      additionalSportRows: Number(additionalRows[0]?.n ?? 0),
      widenedAdditionalSportRows: 0,
    },
    identity: {
      userIdHash: hashIdentityList(users.map((row) => String(row.id))),
      athleteLinkHash: hashIdentityList(athletes.map((row) => `${row.id}:${row.user_id}`)),
    },
    preservation,
  };
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "upgrade failed";
  console.error(message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted-url]"));
  process.exit(1);
});
