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
import { createHash } from "node:crypto";
import {
  classifyMigrationTarget,
  neonEndpointId,
  type MigrationTarget,
} from "./migration-target";
import { PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT } from "./preview-environment";

export const MIGRATION_0038_TAG = "0038_unified_operating_system";
export const MIGRATION_0038_FILE = `src/db/migrations/${MIGRATION_0038_TAG}.sql`;

/** Neon branch clones inherit the production database name. */
export const EXPECTED_DATABASE_NAME = "neondb";

/** Distinct confirmations — one may never stand in for the other. */
export const PRODUCTION_0038_CONFIRMATION_VALUE = "confirmed_production_0038";
export const PRODUCTION_0038_REHEARSAL_VALUE = "confirmed_clone_rehearsal";

/**
 * Rehearsal must be bound to one specific Neon branch clone, not merely to
 * "some endpoint that is not production". The operator sets this to the
 * endpoint id returned by the Neon branch creation, e.g. `ep-actual-clone-id`.
 */
export const PRODUCTION_0038_REHEARSAL_ENDPOINT_ID_VAR =
  "PRODUCTION_0038_REHEARSAL_ENDPOINT_ID";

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
// Operation selection — the runner must never mutate by default
// ---------------------------------------------------------------------------

export type MigrationOperation = "check" | "apply";

export const MIGRATION_OPERATION_FLAGS: Record<MigrationOperation, string> = {
  check: "--check-only",
  apply: "--apply",
};

export const REFUSE_NO_OPERATION_MARKER = "PROD_0038_REFUSE_NO_OPERATION";

/** Operator-facing commands that carry their flag inside the script itself. */
export const MIGRATION_0038_CHECK_COMMAND = "npm run prod:migrate:0038:check";
export const MIGRATION_0038_APPLY_COMMAND = "npm run prod:migrate:0038:apply";

export interface OperationResolution {
  operation: MigrationOperation | null;
  valid: boolean;
  reasons: string[];
}

/**
 * Requires exactly one explicit operation flag.
 *
 * Observed on 2026-09-24: `npm run prod:migrate:0038 -- --check-only` is not
 * safe under PowerShell, because npm.ps1 consumes the `--` separator and the
 * flag never reaches process.argv. The runner then saw no `--check-only`, and
 * its default branch was the mutating one — a swallowed argument silently
 * upgraded a read-only gate into a migration.
 *
 * The default is therefore no longer "apply"; it is "refuse". Absent, doubled,
 * and unrecognized arguments all fail closed, so argv damage can only ever
 * produce a refusal.
 */
export function resolveMigrationOperation(argv: readonly string[]): OperationResolution {
  const reasons: string[] = [];
  const selected = new Set<MigrationOperation>();
  const unknown: string[] = [];

  for (const rawToken of argv) {
    const token = rawToken.trim();
    // A surviving `--` separator is npm plumbing, not an instruction.
    if (token === "" || token === "--") continue;
    if (token === MIGRATION_OPERATION_FLAGS.check) {
      selected.add("check");
    } else if (token === MIGRATION_OPERATION_FLAGS.apply) {
      selected.add("apply");
    } else {
      unknown.push(token);
    }
  }

  for (const token of unknown) {
    reasons.push(`unrecognized argument ${token}`);
  }

  if (selected.size === 0) {
    reasons.push(
      `no operation selected; run ${MIGRATION_0038_CHECK_COMMAND} to validate or ` +
        `${MIGRATION_0038_APPLY_COMMAND} to migrate`,
    );
  } else if (selected.size > 1) {
    reasons.push(
      `both ${MIGRATION_OPERATION_FLAGS.check} and ${MIGRATION_OPERATION_FLAGS.apply} were given; choose exactly one`,
    );
  }

  if (reasons.length > 0) return { operation: null, valid: false, reasons };
  return { operation: [...selected][0], valid: true, reasons: [] };
}

// ---------------------------------------------------------------------------
// Rehearsed migration content pin
// ---------------------------------------------------------------------------

/**
 * SHA-256 of the exact 0038 body rehearsed against a production clone.
 *
 * Computed over the canonical form (see `canonicalizeMigrationBody`), so the
 * value is identical on every checkout. `core.autocrlf=true` hands Windows a
 * CRLF working copy of a file stored with LF, and hashing the raw bytes would
 * therefore produce a different digest on Windows than in CI or on Linux —
 * both for this pin and for the journal stamp written into the database.
 */
export const EXPECTED_MIGRATION_0038_SHA256 =
  "3cdaa2b1e5ae94ac1863a625eb0f13f081e99c09f37a0d6302448d3558f6022e";

export const MIGRATION_0038_CONTENT_CHANGED_MESSAGE =
  "0038 migration contents changed since rehearsal; repeat production-clone rehearsal";

/** Strips a BOM and normalizes line endings so the digest is checkout-stable. */
export function canonicalizeMigrationBody(body: string): string {
  return body.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
}

/** Digest of the canonical body; also the value stamped into the journal. */
export function migrationBodySha256(body: string): string {
  return createHash("sha256").update(canonicalizeMigrationBody(body), "utf8").digest("hex");
}

export interface MigrationContentVerification {
  matches: boolean;
  expected: string;
  actual: string;
  reason: string;
}

/**
 * Refuses a 0038 body that differs from the rehearsed one, so a later edit on
 * the migration's own PR cannot reach production without a fresh rehearsal.
 */
export function verifyMigrationContent(
  body: string,
  expected: string = EXPECTED_MIGRATION_0038_SHA256,
): MigrationContentVerification {
  const actual = migrationBodySha256(body);
  const matches = actual === expected;
  return {
    matches,
    expected,
    actual,
    reason: matches
      ? "migration body matches the rehearsed 0038 content"
      : `${MIGRATION_0038_CONTENT_CHANGED_MESSAGE} (expected ${expected.slice(0, 16)}..., got ${actual.slice(0, 16)}...)`,
  };
}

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

export interface RehearsalEndpointBinding {
  bound: boolean;
  /** Normalized expected endpoint id, or null when the operator omitted it. */
  expectedEndpointId: string | null;
  reasons: string[];
}

/**
 * Binds rehearsal to one exact Neon branch clone.
 *
 * "Not production" is too broad a permission for a run that takes a backup and
 * executes DDL: any other reachable Neon endpoint would satisfy it. The
 * operator must name the clone endpoint up front, and the live target has to
 * be that endpoint and nothing else.
 */
export function resolveRehearsalEndpointBinding(input: {
  expectedEndpointId: string | null | undefined;
  target: Pick<MigrationTarget, "endpointId"> | null;
  productionHostFingerprint?: string;
}): RehearsalEndpointBinding {
  const reasons: string[] = [];
  const expected = input.expectedEndpointId?.trim().toLowerCase() ?? "";

  if (!expected) {
    return {
      bound: false,
      expectedEndpointId: null,
      reasons: [
        `${PRODUCTION_0038_REHEARSAL_ENDPOINT_ID_VAR} must be set to the Neon branch clone endpoint id in rehearsal mode`,
      ],
    };
  }

  if (!/^ep-[a-z0-9-]+$/.test(expected)) {
    reasons.push(
      `${PRODUCTION_0038_REHEARSAL_ENDPOINT_ID_VAR} must be a bare Neon endpoint id such as ep-quiet-brook-a1b2c3d4`,
    );
  }

  const productionEndpoint = neonEndpointId(
    input.productionHostFingerprint?.trim() || PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT,
  );
  if (productionEndpoint && expected === productionEndpoint) {
    reasons.push(
      `${PRODUCTION_0038_REHEARSAL_ENDPOINT_ID_VAR} names the production endpoint; rehearsal requires a Neon branch clone`,
    );
  }

  const actual = input.target?.endpointId?.trim().toLowerCase() ?? "";
  if (!actual) {
    reasons.push("target has no Neon endpoint id to bind the rehearsal to");
  } else if (actual !== expected) {
    reasons.push(
      `target endpoint ${actual} does not match ${PRODUCTION_0038_REHEARSAL_ENDPOINT_ID_VAR}=${expected}`,
    );
  }

  return { bound: reasons.length === 0, expectedEndpointId: expected, reasons };
}

/**
 * Chooses production vs rehearsal from the confirmations present, then applies
 * the rules for that mode. Pooled hosts are refused in both.
 */
export function resolveMigrationMode(env: {
  databaseUrl: string | undefined;
  productionConfirmation?: string;
  rehearsalConfirmation?: string;
  rehearsalEndpointId?: string;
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
    reasons.push(
      ...resolveRehearsalEndpointBinding({
        expectedEndpointId: env.rehearsalEndpointId,
        target,
        productionHostFingerprint: env.productionHostFingerprint,
      }).reasons,
    );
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
  journalStampCount: number;
  journalStamp: JournalStampValidation;
}

export type JournalStampVerdict = "valid" | "absent" | "duplicated" | "invalid";

export interface JournalStampValidation {
  valid: boolean;
  verdict: JournalStampVerdict;
  count: number;
  reason: string;
}

/**
 * Exactly one journal row may exist for the 0038 hash.
 *
 * Zero means the migration is not stamped, so the already-applied path must
 * not be taken. Two or more means the journal was stamped more than once —
 * previously this only printed a count and continued, which let a duplicated
 * stamp pass as a healthy already-applied state. Duplicates are now refused;
 * this runner never de-duplicates a journal on its own.
 */
export function validateJournalStampCount(count: number): JournalStampValidation {
  if (!Number.isInteger(count) || count < 0) {
    return {
      valid: false,
      verdict: "invalid",
      count,
      reason: `journal stamp count ${count} is not a non-negative integer`,
    };
  }
  if (count === 0) {
    return {
      valid: false,
      verdict: "absent",
      count,
      reason: `no journal entry for the ${MIGRATION_0038_TAG} hash`,
    };
  }
  if (count === 1) {
    return {
      valid: true,
      verdict: "valid",
      count,
      reason: `exactly one journal entry for the ${MIGRATION_0038_TAG} hash`,
    };
  }
  return {
    valid: false,
    verdict: "duplicated",
    count,
    reason: `journal holds ${count} entries for the ${MIGRATION_0038_TAG} hash; exactly 1 is required`,
  };
}

/**
 * ALREADY_APPLIED  exactly one journal stamp (schema verified by the runner)
 * FRESH            no stamp and none of the 0038 tables exist
 * PARTIAL          no stamp but some 0038 tables exist, or a duplicated stamp
 *                  — never auto-repaired
 */
export function classifyMigrationState(input: {
  /** Legacy boolean form; `journalStampCount` takes precedence when given. */
  hashStamped?: boolean;
  journalStampCount?: number;
  existingTables: readonly string[];
}): MigrationStateResult {
  const expected = new Set<string>(MIGRATION_0038_TABLES);
  const present = input.existingTables.filter((t) => expected.has(t));
  const missing = MIGRATION_0038_TABLES.filter((t) => !input.existingTables.includes(t));
  const count = input.journalStampCount ?? (input.hashStamped ? 1 : 0);
  const journalStamp = validateJournalStampCount(count);
  const base = {
    presentTables: present,
    missingTables: [...missing],
    journalStampCount: count,
    journalStamp,
  };

  if (journalStamp.valid) {
    return {
      state: "ALREADY_APPLIED",
      detail: `${MIGRATION_0038_TAG} hash is stamped exactly once`,
      ...base,
    };
  }

  if (journalStamp.verdict !== "absent") {
    return { state: "PARTIAL_OR_SUSPICIOUS", detail: journalStamp.reason, ...base };
  }

  if (present.length === 0) {
    return {
      state: "FRESH",
      detail: "hash absent and no 0038 objects exist",
      ...base,
      presentTables: [],
    };
  }

  return {
    state: "PARTIAL_OR_SUSPICIOUS",
    detail: `hash absent but ${present.length} of ${MIGRATION_0038_TABLES.length} 0038 tables already exist`,
    ...base,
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
// pg_dump invocation — credentials travel in the child environment, not argv
// ---------------------------------------------------------------------------

/**
 * libpq reads every one of these from the environment. They are cleared from
 * the inherited environment before the parsed values are applied, so a stray
 * PGPASSWORD or PGSERVICE on the operator's machine cannot redirect the dump.
 */
export const PG_LIBPQ_ENV_KEYS = [
  "PGHOST",
  "PGHOSTADDR",
  "PGPORT",
  "PGDATABASE",
  "PGUSER",
  "PGPASSWORD",
  "PGPASSFILE",
  "PGSSLMODE",
  "PGSSLROOTCERT",
  "PGSERVICE",
  "PGSERVICEFILE",
  "PGOPTIONS",
  "PGREQUIRESSL",
] as const;

const SSL_MODES = new Set([
  "disable",
  "allow",
  "prefer",
  "require",
  "verify-ca",
  "verify-full",
]);

export interface PgDumpCredentialEnv {
  PGHOST: string;
  PGPORT: string;
  PGDATABASE: string;
  PGUSER: string;
  PGSSLMODE: string;
  PGPASSWORD?: string;
}

export interface PgDumpInvocation {
  binary: string;
  /** Never contains the connection string, the user, or the password. */
  args: string[];
  credentialEnv: PgDumpCredentialEnv;
  /** Values that must be redacted out of any diagnostic this run emits. */
  secrets: string[];
}

export interface PgDumpInvocationResult {
  invocation: PgDumpInvocation | null;
  /** Parse failure description; never echoes the URL or any credential. */
  error: string | null;
}

/**
 * Builds a pg_dump call that keeps credentials out of the process list.
 *
 * Passing the connection string positionally publishes `user:password@host`
 * to anything that can read argv — `ps`, Windows Task Manager, container
 * inspectors, crash handlers. libpq accepts the same connection parameters
 * through the environment, which is only visible to the process owner, so the
 * URL is parsed here and handed to the child that way instead.
 */
export function buildPgDumpInvocation(input: {
  binary: string;
  connectionUrl: string;
  outputFile: string;
}): PgDumpInvocationResult {
  const raw = input.connectionUrl?.trim() ?? "";
  if (!raw) return { invocation: null, error: "DATABASE_URL is empty" };

  let parsed: URL;
  try {
    parsed = new URL(raw.replace(/^postgres(ql)?:\/\//i, "http://"));
  } catch {
    return { invocation: null, error: "DATABASE_URL could not be parsed" };
  }

  const host = parsed.hostname.toLowerCase();
  const database = decodeURIComponent((parsed.pathname || "").replace(/^\//, "").split("/")[0] ?? "");
  const user = decodeURIComponent(parsed.username);
  const password = decodeURIComponent(parsed.password);

  if (!host) return { invocation: null, error: "DATABASE_URL has no host" };
  if (!database) return { invocation: null, error: "DATABASE_URL has no database name" };
  if (!user) return { invocation: null, error: "DATABASE_URL has no username" };

  const requested = parsed.searchParams.get("sslmode")?.trim().toLowerCase() ?? "";
  const credentialEnv: PgDumpCredentialEnv = {
    PGHOST: host,
    PGPORT: parsed.port || "5432",
    PGDATABASE: database,
    PGUSER: user,
    PGSSLMODE: SSL_MODES.has(requested) ? requested : "require",
  };
  if (password) credentialEnv.PGPASSWORD = password;

  return {
    invocation: {
      binary: input.binary,
      args: ["--format=custom", "--no-owner", "--no-acl", `--file=${input.outputFile}`],
      credentialEnv,
      secrets: [raw, password, user].filter((value) => value.length > 0),
    },
    error: null,
  };
}

/** Inherited environment minus every libpq variable, plus the parsed values. */
export function buildPgDumpChildEnv<T extends Record<string, string | undefined>>(
  baseEnv: T,
  credentialEnv: PgDumpCredentialEnv,
): T & PgDumpCredentialEnv {
  const child: Record<string, string | undefined> = { ...baseEnv };
  for (const key of PG_LIBPQ_ENV_KEYS) delete child[key];
  return { ...child, ...credentialEnv } as T & PgDumpCredentialEnv;
}

export const PG_DUMP_REDACTION = "[redacted]";

/**
 * Renders pg_dump failure output safely.
 *
 * pg_dump echoes the connection it was given, so its stderr routinely carries
 * `postgresql://user:password@host/db`. Truncating to the first N characters
 * does not help — the URL is usually inside them. Every URI, every bare
 * `user:password@host` pair, and every known credential value is removed
 * before anything reaches a log.
 */
export function sanitizePgDumpError(
  raw: string | null | undefined,
  options: {
    secrets?: readonly (string | null | undefined)[];
    maxLength?: number;
  } = {},
): string {
  const maxLength = options.maxLength ?? 300;
  let text = raw == null ? "" : String(raw);
  if (!text.trim()) return "(no stderr captured)";

  for (const secret of options.secrets ?? []) {
    const value = secret?.trim();
    if (!value) continue;
    text = text.split(value).join(PG_DUMP_REDACTION);
  }

  text = text
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/\S*/gi, PG_DUMP_REDACTION)
    .replace(/\S+:\S*@\S+/g, PG_DUMP_REDACTION)
    .replace(
      /\b(password|pgpassword|user|pguser|dbname|passfile)\s*[=:]\s*\S+/gi,
      (_match, key: string) => `${key}=${PG_DUMP_REDACTION}`,
    )
    .replace(/\s+/g, " ")
    .trim();

  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
}

// ---------------------------------------------------------------------------
// Check-only gate
// ---------------------------------------------------------------------------

export const CHECK_ONLY_PASS_MARKER = "PROD_0038_CHECK_ONLY_PASS";
export const CHECK_ONLY_REFUSED_MARKER = "PROD_0038_CHECK_ONLY_REFUSED";

export interface CheckOnlyOutcome {
  passed: boolean;
  exitCode: 0 | 1;
  marker: typeof CHECK_ONLY_PASS_MARKER | typeof CHECK_ONLY_REFUSED_MARKER;
  /** Check-only is a static gate; it is defined never to connect. */
  opensConnection: false;
  reasons: string[];
}

/**
 * Decides the `--check-only` exit status.
 *
 * The previous runner printed `target check: REFUSE` and then a success
 * marker with exit 0, so CI could not use check-only as a gate. A refusal is
 * now a non-zero exit with its own marker.
 *
 * Check refuses on anything apply would refuse on, including a changed
 * migration body. A gate that passes where the real run would stop is the
 * same defect in a new place.
 */
export function evaluateCheckOnly(input: {
  inspection: Pick<SqlInspection, "safe" | "violations">;
  resolution: Pick<ModeResolution, "allowed" | "reasons">;
  content?: Pick<MigrationContentVerification, "matches" | "reason">;
}): CheckOnlyOutcome {
  const reasons = [
    ...input.inspection.violations.map((v) => `static SQL: ${v}`),
    ...(input.content && !input.content.matches ? [`content: ${input.content.reason}`] : []),
    ...input.resolution.reasons.map((r) => `target: ${r}`),
  ];
  const passed =
    input.inspection.safe && input.resolution.allowed && (input.content?.matches ?? true);

  return {
    passed,
    exitCode: passed ? 0 : 1,
    marker: passed ? CHECK_ONLY_PASS_MARKER : CHECK_ONLY_REFUSED_MARKER,
    opensConnection: false,
    reasons,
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
