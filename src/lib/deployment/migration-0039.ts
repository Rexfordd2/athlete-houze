/**
 * Development-only gate for migration 0039.
 *
 * This does not relax `evaluateMigrationTarget`. Production confirmation
 * cannot authorize 0039. A drizzle journal tag is ignored by
 * `catalogProvesMigration0039`.
 */
import { readFileSync } from "node:fs";
import {
  classifyMigrationTarget,
  formatMigrationTarget,
  type MigrationGuardDecision,
  type MigrationTarget,
} from "./migration-target";

export const MIGRATION_0039_TAG = "0039_recruiting_transfer_outbox";
export const MIGRATION_0039_FILE = `src/db/migrations/${MIGRATION_0039_TAG}.sql`;

/** Explicit isolated database. `neondb` and every other name are refused. */
export const DEV_MIGRATION_0039_DATABASE = "athlete_houze_transfer_dev";

export const DEV_MIGRATION_0039_CONFIRMATION = "confirmed_local_transfer_dev_0039";

export const MIGRATION_0039_TABLES = [
  "recruiting_transfer_outbox",
  "recruiting_transfer_snapshots",
] as const;

export const MIGRATION_0039_COLUMNS: Record<
  (typeof MIGRATION_0039_TABLES)[number],
  readonly string[]
> = {
  recruiting_transfer_outbox: [
    "id",
    "event_id",
    "idempotency_key",
    "athlete_id",
    "change_key",
    "source_revision",
    "payload",
    "status",
    "attempt_count",
    "last_error",
    "nil_record_id",
    "authorized_summary",
    "acknowledged_at",
    "created_at",
    "updated_at",
  ],
  recruiting_transfer_snapshots: [
    "id",
    "athlete_id",
    "snapshot_label",
    "source_revision",
    "outbox_payload",
    "created_at",
  ],
};

export const MIGRATION_0039_INDEXES = [
  "recruiting_transfer_outbox_event_id_uidx",
  "recruiting_transfer_outbox_idempotency_uidx",
  "recruiting_transfer_outbox_pending_idx",
  "recruiting_transfer_snapshots_athlete_idx",
] as const;

export const NIL_RECEIVER_DATABASE = "nil_roster_transfer_dev";

export const NIL_RECEIVER_TABLES = [
  "athlete_houze_recruiting_inbox",
  "athlete_houze_recruiting_current",
] as const;

export function evaluateDevMigration0039(env: {
  databaseUrl: string | undefined;
  confirmation?: string;
  productionConfirmation?: string;
  productionHostFingerprint?: string;
}): MigrationGuardDecision {
  const reasons: string[] = [];
  const url = env.databaseUrl?.trim();
  if (!url) {
    return {
      allowed: false,
      target: null,
      reasons: ["DEV_MIGRATION_0039_DATABASE_URL is not set"],
    };
  }

  let target: MigrationTarget | null = null;
  try {
    target = classifyMigrationTarget(url, env.productionHostFingerprint);
  } catch {
    target = null;
  }
  if (!target) {
    return {
      allowed: false,
      target: null,
      reasons: ["DEV_MIGRATION_0039_DATABASE_URL could not be parsed"],
    };
  }

  if (target.classification !== "local") {
    reasons.push(
      `development-only apply refuses classification ${target.classification}`,
    );
  }
  if (target.pooled) {
    reasons.push("pooled host refused");
  }
  if (target.database !== DEV_MIGRATION_0039_DATABASE) {
    reasons.push(
      `database must be the isolated development database ${DEV_MIGRATION_0039_DATABASE}`,
    );
  }
  if (env.confirmation?.trim() !== DEV_MIGRATION_0039_CONFIRMATION) {
    reasons.push(
      `DEV_MIGRATION_0039_CONFIRMATION must be ${DEV_MIGRATION_0039_CONFIRMATION}`,
    );
  }
  if (
    target.classification === "production" &&
    env.productionConfirmation?.trim()
  ) {
    reasons.push(
      "PRODUCTION_MIGRATION_CONFIRMATION cannot authorize migration 0039",
    );
  }

  return { allowed: reasons.length === 0, target, reasons };
}

export function evaluateNilReceiverDatabase(env: {
  databaseUrl: string | undefined;
}): MigrationGuardDecision {
  const url = env.databaseUrl?.trim();
  if (!url) {
    return {
      allowed: false,
      target: null,
      reasons: ["NIL_ROSTER_TRANSFER_DEV_URL is not set"],
    };
  }
  const target = classifyMigrationTarget(url);
  if (!target) {
    return {
      allowed: false,
      target: null,
      reasons: ["NIL_ROSTER_TRANSFER_DEV_URL could not be parsed"],
    };
  }
  const reasons: string[] = [];
  if (target.classification !== "local") {
    reasons.push(
      `NIL receiver schema refuses classification ${target.classification}`,
    );
  }
  if (target.pooled) reasons.push("pooled host refused");
  if (target.database !== NIL_RECEIVER_DATABASE) {
    reasons.push(
      `NIL database must be the isolated development database ${NIL_RECEIVER_DATABASE}`,
    );
  }
  return { allowed: reasons.length === 0, target, reasons };
}

/**
 * Journal tags are accepted as input and then ignored. Missing tables or
 * columns fail even when the journal already lists 0039.
 */
export function catalogProvesMigration0039(input: {
  tables: readonly string[];
  columnsByTable: Readonly<Record<string, readonly string[]>>;
  journalTags?: readonly string[];
}): { proven: boolean; journalUsedAsProof: false; reasons: string[] } {
  void input.journalTags;
  const reasons: string[] = [];
  for (const table of MIGRATION_0039_TABLES) {
    if (!input.tables.includes(table)) reasons.push(`missing table ${table}`);
    const have = new Set(input.columnsByTable[table] ?? []);
    for (const column of MIGRATION_0039_COLUMNS[table]) {
      if (!have.has(column)) reasons.push(`missing column ${table}.${column}`);
    }
  }
  return { proven: reasons.length === 0, journalUsedAsProof: false, reasons };
}

export function splitMigration0039Statements(body: string): string[] {
  const source = body.replaceAll("--> statement-breakpoint", "\n");
  const statements: string[] = [];
  let current = "";
  let inDollar = false;
  const push = (raw: string) => {
    const lines = raw.split("\n").filter((line) => {
      const trimmed = line.trim();
      return trimmed.length > 0 && !trimmed.startsWith("--");
    });
    const statement = lines.join("\n").trim();
    if (statement) statements.push(statement);
  };
  for (let i = 0; i < source.length; i += 1) {
    if (source.startsWith("$$", i)) {
      inDollar = !inDollar;
      current += "$$";
      i += 1;
      continue;
    }
    const ch = source[i] ?? "";
    if (ch === ";" && !inDollar) {
      push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  push(current);
  return statements;
}

export function readMigration0039Body(): string {
  return readFileSync(MIGRATION_0039_FILE, "utf8");
}

export function formatSafeTarget(target: MigrationTarget): string[] {
  return formatMigrationTarget(target);
}

export function inspectMigration0039Sql(body: string): string[] {
  const reasons: string[] = [];
  if (/DROP\s+TABLE/i.test(body)) reasons.push("0039 must not drop tables");
  if (/\bDELETE\s+FROM\b/i.test(body)) reasons.push("0039 must not delete rows");
  if (!body.includes("recruiting_transfer_outbox")) {
    reasons.push("0039 missing outbox table");
  }
  if (!body.includes("recruiting_transfer_snapshots")) {
    reasons.push("0039 missing snapshot table");
  }
  return reasons;
}
