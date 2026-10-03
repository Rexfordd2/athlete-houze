/**
 * Development-only schema application for the recruiting transfer proof.
 * Success is catalog verification plus a rolled-back write, never a journal row.
 */
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { postgresConnectTimeoutSeconds } from "@/db/loopback-connect-timeout";
import {
  MIGRATION_0039_TAG,
  MIGRATION_0039_TABLES,
  NIL_RECEIVER_TABLES,
  catalogProvesMigration0039,
  inspectMigration0039Sql,
  readMigration0039Body,
  splitMigration0039Statements,
} from "@/lib/deployment/migration-0039";
import type { BeginClient, Queryable } from "./nil-receiver";

const NIL_SCHEMA_FILE =
  "integrations/nil-roster-reporter/ledger-patch/supabase/migrations/20260930_athlete_houze_recruiting_events.sql";

const PROBE_USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const PROBE_ATHLETE_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";

export type CatalogProof = {
  proven: boolean;
  journalUsedAsProof: false;
  reasons: string[];
  tables: string[];
  journalTagsSeen: string[];
  writeProbeRolledBack: boolean;
};

export function asQueryable(sql: postgres.Sql | postgres.TransactionSql): Queryable {
  return {
    unsafe<T extends Record<string, unknown>>(
      query: string,
      parameters?: unknown[],
    ): Promise<T[]> {
      const bound = (parameters ?? []).map((value) => {
        if (
          value &&
          typeof value === "object" &&
          !Array.isArray(value) &&
          !(value instanceof Date)
        ) {
          return sql.json(value as postgres.JSONValue);
        }
        return value;
      });
      return sql.unsafe(query, bound as never[]) as unknown as Promise<T[]>;
    },
  };
}

export function asBeginClient(sql: postgres.Sql): BeginClient {
  return {
    async begin<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
      const result = await sql.begin((tx) => fn(asQueryable(tx)));
      return result as T;
    },
  };
}

async function columnCatalog(
  sql: postgres.Sql,
  tables: readonly string[],
): Promise<{ tables: string[]; columnsByTable: Record<string, string[]> }> {
  const rows = await sql<
    { table_name: string; column_name: string }[]
  >`SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = ANY(${tables as unknown as string[]})`;
  const columnsByTable: Record<string, string[]> = {};
  for (const row of rows) {
    columnsByTable[row.table_name] ??= [];
    columnsByTable[row.table_name]!.push(row.column_name);
  }
  return { tables: Object.keys(columnsByTable), columnsByTable };
}

async function journalTags(sql: postgres.Sql): Promise<string[]> {
  const exists = await sql<{ present: string | null }[]>`
    SELECT to_regclass('drizzle.__drizzle_migrations')::text AS present
  `;
  if (!exists[0]?.present) return [];
  try {
    const rows = await sql<{ hash: string | null }[]>`
      SELECT hash FROM drizzle.__drizzle_migrations
    `;
    return rows.map((row) => row.hash ?? "").filter(Boolean);
  } catch {
    return [];
  }
}

async function ensureDisposableAthlete(sql: postgres.Sql): Promise<void> {
  const present = await sql<{ present: string | null }[]>`
    SELECT to_regclass('public.athletes')::text AS present
  `;
  if (!present[0]?.present) {
    await sql.unsafe(`
      CREATE TABLE users (
        id uuid PRIMARY KEY,
        email text NOT NULL UNIQUE,
        full_name text NOT NULL
      )
    `);
    await sql.unsafe(`
      CREATE TABLE athletes (
        id uuid PRIMARY KEY,
        user_id uuid NOT NULL REFERENCES users(id),
        grad_year integer NOT NULL,
        display_name text NOT NULL
      )
    `);
  }
  await sql.unsafe(
    `INSERT INTO users (id, email, full_name)
     VALUES ($1, $2, 'Transfer Dev Probe')
     ON CONFLICT (id) DO NOTHING`,
    [PROBE_USER_ID, "transfer-dev-probe@example.invalid"],
  );
  const athleteColumns = await sql<{ column_name: string }[]>`
    SELECT column_name FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'athletes'
  `;
  const names = new Set(athleteColumns.map((row) => row.column_name));
  if (names.has("grad_year") && names.has("display_name") && names.has("user_id")) {
    await sql.unsafe(
      `INSERT INTO athletes (id, user_id, grad_year, display_name)
       VALUES ($1, $2, 2027, 'Transfer Dev Probe')
       ON CONFLICT (id) DO NOTHING`,
      [PROBE_ATHLETE_ID, PROBE_USER_ID],
    );
  }
}

async function rolledBackSnapshotProbe(sql: postgres.Sql): Promise<boolean> {
  try {
    await sql.begin(async (tx) => {
      const inserted = await tx.unsafe<{ id: string }[]>(
        `INSERT INTO recruiting_transfer_snapshots (
           athlete_id, snapshot_label, source_revision, outbox_payload
         )
         SELECT id, 'catalog-write-probe', 0, '{"probe":true}'::jsonb
         FROM athletes
         LIMIT 1
         RETURNING id`,
      );
      if (!inserted[0]) {
        throw new Error("write probe did not insert; athletes row missing");
      }
      throw new Error("ROLLBACK_PROBE");
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (!message.includes("ROLLBACK_PROBE")) throw error;
  }
  const leftover = await sql<{ count: string }[]>`
    SELECT count(*)::text AS count
    FROM recruiting_transfer_snapshots
    WHERE snapshot_label = 'catalog-write-probe'
  `;
  return leftover[0]?.count === "0";
}

export async function applyMigration0039(sql: postgres.Sql): Promise<CatalogProof> {
  const body = readMigration0039Body();
  const problems = inspectMigration0039Sql(body);
  if (problems.length > 0) {
    throw new Error(problems.join("; "));
  }
  await ensureDisposableAthlete(sql);
  const statements = splitMigration0039Statements(body);
  await sql.begin(async (tx) => {
    for (const statement of statements) {
      await tx.unsafe(statement);
    }
  });
  const catalog = await columnCatalog(sql, MIGRATION_0039_TABLES);
  const tags = await journalTags(sql);
  const proof = catalogProvesMigration0039({
    tables: catalog.tables,
    columnsByTable: catalog.columnsByTable,
    journalTags: [MIGRATION_0039_TAG, ...tags],
  });
  if (!proof.proven) {
    throw new Error(`0039 catalog proof failed: ${proof.reasons.join("; ")}`);
  }
  const writeProbeRolledBack = await rolledBackSnapshotProbe(sql);
  if (!writeProbeRolledBack) {
    throw new Error("0039 write probe was not rolled back");
  }
  return {
    proven: true,
    journalUsedAsProof: false,
    reasons: [],
    tables: catalog.tables,
    journalTagsSeen: tags,
    writeProbeRolledBack: true,
  };
}

export async function applyNilReceiverSchema(sql: postgres.Sql): Promise<{
  tables: string[];
  writeProbeRolledBack: boolean;
}> {
  const body = readFileSync(NIL_SCHEMA_FILE, "utf8");
  if (/DROP\s+TABLE/i.test(body)) throw new Error("NIL schema must not drop tables");
  const statements = splitMigration0039Statements(body);
  for (const statement of statements) await sql.unsafe(statement);
  const catalog = await columnCatalog(sql, NIL_RECEIVER_TABLES);
  for (const table of NIL_RECEIVER_TABLES) {
    if (!catalog.tables.includes(table)) {
      throw new Error(`NIL schema missing table ${table}`);
    }
  }
  const probeId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";
  try {
    await sql.begin(async (tx) => {
      await tx.unsafe(
        `INSERT INTO athlete_houze_recruiting_inbox (
           id, event_id, idempotency_key, houze_athlete_id, external_athlete_id,
           change_key, source_revision, payload, authorized_summary
         ) VALUES (
           $1, 'probe-event-0001', 'probe-idem-0001', $1, 'probe-user',
           'probe:key', 1, '{}'::jsonb, '{}'::jsonb
         )`,
        [probeId],
      );
      throw new Error("ROLLBACK_PROBE");
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (!message.includes("ROLLBACK_PROBE")) throw error;
  }
  const leftover = await sql<{ count: string }[]>`
    SELECT count(*)::text AS count
    FROM athlete_houze_recruiting_inbox
    WHERE event_id = 'probe-event-0001'
  `;
  if (leftover[0]?.count !== "0") {
    throw new Error("NIL write probe was not rolled back");
  }
  return { tables: catalog.tables, writeProbeRolledBack: true };
}

export function openDevSql(url: string): postgres.Sql {
  return postgres(url, {
    max: 1,
    prepare: false,
    connect_timeout: postgresConnectTimeoutSeconds(url),
    onnotice: () => {},
  });
}

