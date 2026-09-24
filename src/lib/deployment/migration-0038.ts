/**
 * Pure helpers for the guarded production runner of migration 0038.
 *
 * Production's `drizzle.__drizzle_migrations` was stamped by the
 * `scripts/prod-backup-and-migrate-*.ts` family using their own
 * `sha256(file body)`, so its hashes do not all match what drizzle-kit
 * computes. Letting drizzle-kit replay would re-execute already-applied
 * migrations. This module supports a runner that applies only 0038 and
 * stamps only 0038, in one transaction.
 *
 * Everything here is side-effect free so it can be unit tested without a
 * database, a filesystem, or a Neon account.
 */
import {
  classifyMigrationTarget,
  type MigrationTarget,
} from "./migration-target";

export const MIGRATION_0038_TAG = "0038_unified_operating_system";
export const MIGRATION_0038_FILE = `src/db/migrations/${MIGRATION_0038_TAG}.sql`;

/** Neon branch clones inherit the production database name. */
export const EXPECTED_DATABASE_NAME = "neondb";

/** Distinct confirmations — one may never stand in for the other. */
export const PRODUCTION_0038_CONFIRMATION_VALUE = "confirmed_production_0038";
export const PRODUCTION_0038_REHEARSAL_VALUE = "confirmed_clone_rehearsal";

export const MIGRATION_0038_TABLES = [
  "athlete_signals",
  "access_plans",
  "access_plan_entitlements",
  "access_grants",
  "billing_subscription_states",
  "campus_organizations",
  "campus_memberships",
  "campus_athlete_authorizations",
] as const;

export const MIGRATION_0038_INDEXES = [
  "athlete_signals_identity_key_uidx",
  "athlete_signals_athlete_idx",
  "athlete_signals_source_idx",
  "athlete_signals_type_idx",
  "access_plans_code_uidx",
  "access_plan_entitlements_plan_key_uidx",
  "access_grants_subject_idx",
  "access_grants_active_subject_plan_uidx",
  "billing_subscription_provider_uidx",
  "billing_subscription_subject_idx",
  "campus_organizations_slug_uidx",
  "campus_memberships_org_user_uidx",
  "campus_memberships_user_idx",
  "campus_athlete_auth_active_uidx",
  "campus_athlete_auth_user_idx",
] as const;

export const MIGRATION_0038_FOREIGN_KEYS = [
  "athlete_signals_athlete_fk",
  "campus_memberships_org_fk",
  "campus_memberships_user_fk",
  "campus_athlete_auth_org_fk",
  "campus_athlete_auth_athlete_fk",
  "campus_athlete_auth_user_fk",
] as const;

/**
 * FK targets 0038 needs, plus marker objects proving 0033–0037 are applied.
 * Object checks are preferred over journal hashes, which are known unreliable.
 */
export const MIGRATION_0038_PREREQUISITE_COLUMNS = [
  { table: "athletes", column: "id" },
  { table: "users", column: "id" },
] as const;

export const MIGRATION_0038_PREREQUISITE_TABLES = [
  // 0033 – 0037 marker objects, in order.
  "athlete_source_connect_intents",
  "recruiting_football_identity_profiles",
  "recruiting_program_football_observations",
  "recruiting_position_opportunity_evidence",
  "recruiting_momentum_events",
  "recruiting_message_draft_triggers",
] as const;

/** Counted before and after to prove the additive migration preserved data. */
export const BASELINE_COUNT_TABLES = [
  "athletes",
  "users",
  "recruiting_board_sessions",
  "recruiting_messages",
  "autopilot_actions",
  "athlete_external_identities",
  "app_reports",
  "college_universe_institutions",
  "college_universe_athletic_programs",
  "college_universe_program_seasons",
] as const;

// ---------------------------------------------------------------------------
// Target mode resolution
// ---------------------------------------------------------------------------

export type MigrationMode = "production" | "rehearsal";

export interface ModeResolution {
  allowed: boolean;
  mode: MigrationMode | null;
  target: MigrationTarget | null;
  reasons: string[];
}

/**
 * Chooses production vs rehearsal from the confirmations present, then applies
 * the rules for that mode. Pooled hosts are refused in both.
 */
export function resolveMigrationMode(env: {
  databaseUrl: string | undefined;
  productionConfirmation?: string;
  rehearsalConfirmation?: string;
  productionHostFingerprint?: string;
  expectedDatabase?: string;
}): ModeResolution {
  const reasons: string[] = [];
  const expectedDb = env.expectedDatabase ?? EXPECTED_DATABASE_NAME;

  const productionConfirmed =
    env.productionConfirmation?.trim() === PRODUCTION_0038_CONFIRMATION_VALUE;
  const rehearsalConfirmed =
    env.rehearsalConfirmation?.trim() === PRODUCTION_0038_REHEARSAL_VALUE;

  const productionRequested = Boolean(env.productionConfirmation?.trim());
  const rehearsalRequested = Boolean(env.rehearsalConfirmation?.trim());

  if (productionRequested && rehearsalRequested) {
    return {
      allowed: false,
      mode: null,
      target: null,
      reasons: [
        "both production and rehearsal confirmations are set; choose exactly one mode",
      ],
    };
  }

  if (!productionRequested && !rehearsalRequested) {
    return {
      allowed: false,
      mode: null,
      target: null,
      reasons: [
        "no mode selected; set PRODUCTION_0038_CONFIRMATION or PRODUCTION_0038_REHEARSAL",
      ],
    };
  }

  const mode: MigrationMode = rehearsalRequested ? "rehearsal" : "production";

  const url = env.databaseUrl?.trim();
  if (!url) {
    return { allowed: false, mode, target: null, reasons: ["DATABASE_URL is not set"] };
  }

  const target = classifyMigrationTarget(url, env.productionHostFingerprint?.trim() || undefined);
  if (!target) {
    return {
      allowed: false,
      mode,
      target: null,
      reasons: ["DATABASE_URL could not be parsed"],
    };
  }

  if (target.pooled) {
    reasons.push(
      "target is a pooled host; schema migrations require the direct/unpooled endpoint",
    );
  }

  if (target.classification === "local") {
    reasons.push("target is loopback; refusing");
  }

  if (target.classification === "unknown") {
    reasons.push("target is not a recognized Neon endpoint; refusing");
  }

  if (target.database !== expectedDb) {
    reasons.push(
      `unexpected database name ${target.database || "(none)"}; expected ${expectedDb}`,
    );
  }

  if (mode === "production") {
    if (!productionConfirmed) {
      reasons.push(
        `PRODUCTION_0038_CONFIRMATION must equal ${PRODUCTION_0038_CONFIRMATION_VALUE}`,
      );
    }
    if (target.classification !== "production") {
      reasons.push(
        "production mode requires the classified production endpoint; refusing",
      );
    }
  } else {
    if (!rehearsalConfirmed) {
      reasons.push(
        `PRODUCTION_0038_REHEARSAL must equal ${PRODUCTION_0038_REHEARSAL_VALUE}`,
      );
    }
    if (target.classification === "production") {
      reasons.push(
        "rehearsal mode must not target the live production endpoint; use a Neon branch clone",
      );
    }
  }

  return { allowed: reasons.length === 0, mode, target, reasons };
}

// ---------------------------------------------------------------------------
// Static SQL safety inspection
// ---------------------------------------------------------------------------

export type StatementClass =
  | "create_table_if_not_exists"
  | "create_index_if_not_exists"
  | "add_constraint_guard"
  | "unrecognized";

export interface SqlInspection {
  safe: boolean;
  violations: string[];
  statementCount: number;
  classes: StatementClass[];
}

/**
 * Strips block comments and `--` comments anywhere on a line, so a trailing
 * comment cannot smuggle text past the scanner or trip it with a false match.
 * The `--> statement-breakpoint` markers are preserved for the splitter.
 */
export function stripSqlComments(body: string): string {
  return body
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/--(?!>\s*statement-breakpoint)[^\n]*/g, "");
}

/**
 * `ON DELETE CASCADE` / `ON UPDATE RESTRICT` are referential actions on a
 * foreign key, not data statements. They must not trip the DELETE/UPDATE
 * checks, so they are neutralized before any destructive-SQL scan.
 */
export function normalizeForSafetyScan(body: string): string {
  return stripSqlComments(body).replace(
    /\bON\s+(?:DELETE|UPDATE)\s+(?:CASCADE|RESTRICT|NO\s+ACTION|SET\s+NULL|SET\s+DEFAULT)\b/gi,
    " REFERENTIAL_ACTION ",
  );
}

export function splitMigrationStatements(body: string): string[] {
  return body
    .split(/-->\s*statement-breakpoint/)
    .map((part) => part.trim())
    .filter((part) => stripSqlComments(part).trim().length > 0);
}

export function classifyStatement(statement: string): StatementClass {
  const sql = normalizeForSafetyScan(statement).trim();
  if (/^CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\b/i.test(sql)) {
    return "create_table_if_not_exists";
  }
  if (/^CREATE\s+(UNIQUE\s+)?INDEX\s+IF\s+NOT\s+EXISTS\b/i.test(sql)) {
    return "create_index_if_not_exists";
  }
  // DO $$ ... ALTER TABLE ... ADD CONSTRAINT ... EXCEPTION WHEN duplicate_object
  if (
    /^DO\s+\$\$/i.test(sql) &&
    /ALTER\s+TABLE/i.test(sql) &&
    /ADD\s+CONSTRAINT/i.test(sql) &&
    /duplicate_object/i.test(sql) &&
    !/\b(DROP|TRUNCATE|DELETE|UPDATE|ALTER\s+COLUMN|RENAME)\b/i.test(sql)
  ) {
    return "add_constraint_guard";
  }
  return "unrecognized";
}

/**
 * Fails closed: only the four additive shapes 0038 is known to contain are
 * allowed, and any destructive or non-transactional form is rejected even if
 * it somehow parsed as one of them.
 */
export function inspectMigrationSql(body: string): SqlInspection {
  const violations: string[] = [];
  const sql = normalizeForSafetyScan(body);

  const forbidden: Array<[RegExp, string]> = [
    [/\bDROP\s+TABLE\b/i, "DROP TABLE"],
    [/\bDROP\s+COLUMN\b/i, "DROP COLUMN"],
    [/\bDROP\s+CONSTRAINT\b/i, "DROP CONSTRAINT"],
    [/\bDROP\s+INDEX\b/i, "DROP INDEX"],
    [/\bDROP\s+SCHEMA\b/i, "DROP SCHEMA"],
    [/\bDROP\s+DATABASE\b/i, "DROP DATABASE"],
    [/\bTRUNCATE\b/i, "TRUNCATE"],
    [/\bDELETE\s+FROM\b/i, "DELETE FROM"],
    [/\bUPDATE\s+["a-z_]/i, "UPDATE of an existing table"],
    [/\bALTER\s+COLUMN\b/i, "ALTER COLUMN"],
    [/\bRENAME\s+(TABLE|TO|COLUMN)\b/i, "RENAME"],
    [/\bCONCURRENTLY\b/i, "CONCURRENTLY (not transaction-safe)"],
    [/\bGRANT\b/i, "GRANT"],
    [/\bREVOKE\b/i, "REVOKE"],
  ];

  for (const [pattern, label] of forbidden) {
    if (pattern.test(sql)) violations.push(`forbidden statement present: ${label}`);
  }

  // Unguarded DDL would abort a replay against an already-migrated database.
  if (/\bCREATE\s+TABLE\s+(?!IF\s+NOT\s+EXISTS)/i.test(sql)) {
    violations.push("CREATE TABLE without IF NOT EXISTS");
  }
  if (/\bCREATE\s+(UNIQUE\s+)?INDEX\s+(?!IF\s+NOT\s+EXISTS)/i.test(sql)) {
    violations.push("CREATE INDEX without IF NOT EXISTS");
  }

  const statements = splitMigrationStatements(body);
  const classes = statements.map(classifyStatement);
  classes.forEach((cls, index) => {
    if (cls === "unrecognized") {
      const preview = stripSqlComments(statements[index]).trim().slice(0, 60);
      violations.push(`statement ${index + 1} is not an expected additive form: ${preview}`);
    }
  });

  if (statements.length === 0) {
    violations.push("migration file contains no executable statements");
  }

  return {
    safe: violations.length === 0,
    violations,
    statementCount: statements.length,
    classes,
  };
}

// ---------------------------------------------------------------------------
// Migration state
// ---------------------------------------------------------------------------

export type MigrationState = "ALREADY_APPLIED" | "FRESH" | "PARTIAL_OR_SUSPICIOUS";

export interface MigrationStateResult {
  state: MigrationState;
  detail: string;
  presentTables: string[];
  missingTables: string[];
}

/**
 * ALREADY_APPLIED  hash stamped (schema is verified separately by the runner)
 * FRESH            hash absent and none of the 0038 tables exist
 * PARTIAL          hash absent but some 0038 tables exist — never auto-repaired
 */
export function classifyMigrationState(input: {
  hashStamped: boolean;
  existingTables: readonly string[];
}): MigrationStateResult {
  const expected = new Set<string>(MIGRATION_0038_TABLES);
  const present = input.existingTables.filter((t) => expected.has(t));
  const missing = MIGRATION_0038_TABLES.filter((t) => !input.existingTables.includes(t));

  if (input.hashStamped) {
    return {
      state: "ALREADY_APPLIED",
      detail: `${MIGRATION_0038_TAG} hash is already stamped`,
      presentTables: present,
      missingTables: [...missing],
    };
  }

  if (present.length === 0) {
    return {
      state: "FRESH",
      detail: "hash absent and no 0038 objects exist",
      presentTables: [],
      missingTables: [...missing],
    };
  }

  return {
    state: "PARTIAL_OR_SUSPICIOUS",
    detail: `hash absent but ${present.length} of ${MIGRATION_0038_TABLES.length} 0038 tables already exist`,
    presentTables: present,
    missingTables: [...missing],
  };
}

// ---------------------------------------------------------------------------
// Backup binary resolution
// ---------------------------------------------------------------------------

/** Documented Windows install path, used only when it actually exists. */
export const WINDOWS_PG_DUMP_FALLBACK =
  "C:\\Program Files\\PostgreSQL\\18\\bin\\pg_dump.exe";

export interface PgDumpResolution {
  binary: string | null;
  source: "PG_DUMP_BIN" | "PATH" | "windows_fallback" | "unresolved";
  detail: string;
}

/**
 * Explicit PG_DUMP_BIN wins, then `pg_dump` from PATH, then the Windows
 * fallback but only if present on disk.
 */
export function resolvePgDumpBinary(opts: {
  explicit?: string;
  pathHasPgDump: boolean;
  fileExists: (candidate: string) => boolean;
  platform?: string;
}): PgDumpResolution {
  const explicit = opts.explicit?.trim();
  if (explicit) {
    if (!opts.fileExists(explicit)) {
      return {
        binary: null,
        source: "unresolved",
        detail: `PG_DUMP_BIN was set but does not exist: ${explicit}`,
      };
    }
    return { binary: explicit, source: "PG_DUMP_BIN", detail: "using PG_DUMP_BIN" };
  }

  if (opts.pathHasPgDump) {
    return { binary: "pg_dump", source: "PATH", detail: "using pg_dump from PATH" };
  }

  if ((opts.platform ?? "") === "win32" && opts.fileExists(WINDOWS_PG_DUMP_FALLBACK)) {
    return {
      binary: WINDOWS_PG_DUMP_FALLBACK,
      source: "windows_fallback",
      detail: "using the documented Windows PostgreSQL install path",
    };
  }

  return {
    binary: null,
    source: "unresolved",
    detail: "pg_dump not found; set PG_DUMP_BIN or add pg_dump to PATH",
  };
}

// ---------------------------------------------------------------------------
// Reporting
// ---------------------------------------------------------------------------

export interface CountRow {
  table: string;
  before: number | null;
  after: number | null;
}

export interface CountComparison {
  preserved: boolean;
  rows: Array<CountRow & { delta: number | null; result: string }>;
  drifted: string[];
}

export function compareCounts(rows: readonly CountRow[]): CountComparison {
  const drifted: string[] = [];
  const compared = rows.map((row) => {
    if (row.before === null || row.after === null) {
      return { ...row, delta: null, result: "SKIPPED (table absent)" };
    }
    const delta = row.after - row.before;
    if (delta !== 0) drifted.push(row.table);
    return { ...row, delta, result: delta === 0 ? "PRESERVED" : "CHANGED" };
  });
  return { preserved: drifted.length === 0, rows: compared, drifted };
}
