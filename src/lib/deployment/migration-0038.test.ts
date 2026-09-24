import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BASELINE_COUNT_TABLES,
  CHECK_ONLY_PASS_MARKER,
  CHECK_ONLY_REFUSED_MARKER,
  EXPECTED_DATABASE_NAME,
  EXPECTED_MIGRATION_0038_SHA256,
  MIGRATION_0038_APPLY_COMMAND,
  MIGRATION_0038_CHECK_COMMAND,
  MIGRATION_0038_CONTENT_CHANGED_MESSAGE,
  MIGRATION_OPERATION_FLAGS,
  REFUSE_NO_OPERATION_MARKER,
  canonicalizeMigrationBody,
  migrationBodySha256,
  resolveMigrationOperation,
  verifyMigrationContent,
  MIGRATION_0038_FILE,
  MIGRATION_0038_FOREIGN_KEYS,
  MIGRATION_0038_INDEXES,
  MIGRATION_0038_TABLES,
  MIGRATION_0038_TAG,
  PG_LIBPQ_ENV_KEYS,
  PRODUCTION_0038_CONFIRMATION_VALUE,
  PRODUCTION_0038_REHEARSAL_ENDPOINT_ID_VAR,
  PRODUCTION_0038_REHEARSAL_VALUE,
  WINDOWS_PG_DUMP_FALLBACK,
  buildPgDumpChildEnv,
  buildPgDumpInvocation,
  classifyMigrationState,
  classifyStatement,
  compareCounts,
  evaluateCheckOnly,
  inspectMigrationSql,
  resolveMigrationMode,
  resolvePgDumpBinary,
  resolveRehearsalEndpointBinding,
  sanitizePgDumpError,
  splitMigrationStatements,
  validateJournalStampCount,
} from "./migration-0038";

const PROD_ENDPOINT = "ep-rough-shadow-adoal8x9";
const CLONE_ENDPOINT = "ep-quiet-brook-a1b2c3d4";
const PROD_DIRECT = `postgresql://u:secret@${PROD_ENDPOINT}.c-2.us-east-1.aws.neon.tech/${EXPECTED_DATABASE_NAME}`;
const PROD_POOLED = `postgresql://u:secret@${PROD_ENDPOINT}-pooler.c-2.us-east-1.aws.neon.tech/${EXPECTED_DATABASE_NAME}`;
const CLONE_DIRECT = `postgresql://u:secret@${CLONE_ENDPOINT}.c-2.us-east-1.aws.neon.tech/${EXPECTED_DATABASE_NAME}`;
const CLONE_POOLED = `postgresql://u:secret@${CLONE_ENDPOINT}-pooler.c-2.us-east-1.aws.neon.tech/${EXPECTED_DATABASE_NAME}`;

/**
 * The 0038 SQL ships in the Unified Intelligence branch, so it is absent until
 * that work merges. Shape-level rules are covered here with a fixture that
 * mirrors the migration; the real file is additionally verified whenever it is
 * present, which is the case on main once 0038 lands.
 */
const HAS_REAL_0038 = existsSync(MIGRATION_0038_FILE);
const realBody = HAS_REAL_0038 ? readFileSync(MIGRATION_0038_FILE, "utf8") : "";

/**
 * The runner is an executable with top-level dotenv loading, so it cannot be
 * imported into a test. Its wiring to these helpers is asserted from source.
 */
const RUNNER_SOURCE = readFileSync("scripts/prod-backup-and-migrate-0038.ts", "utf8");
const PACKAGE_SCRIPTS = (
  JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> }
).scripts;

const FIXTURE_0038 = `-- Additive unified operating-system layer.
CREATE TABLE IF NOT EXISTS "athlete_signals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "athlete_signals"
    ADD CONSTRAINT "athlete_signals_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "athlete_signals_identity_key_uidx"
  ON "athlete_signals" ("identity_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "athlete_signals_athlete_idx"
  ON "athlete_signals" ("athlete_id", "occurred_at");`;

const prod = (databaseUrl: string) => ({
  databaseUrl,
  productionConfirmation: PRODUCTION_0038_CONFIRMATION_VALUE,
});
const rehearse = (databaseUrl: string, rehearsalEndpointId = CLONE_ENDPOINT) => ({
  databaseUrl,
  rehearsalConfirmation: PRODUCTION_0038_REHEARSAL_VALUE,
  rehearsalEndpointId,
});

describe("target mode — production", () => {
  it("accepts the direct production endpoint with the exact confirmation", () => {
    const result = resolveMigrationMode(prod(PROD_DIRECT));
    expect(result.allowed).toBe(true);
    expect(result.mode).toBe("production");
  });

  it("rejects the pooled production endpoint", () => {
    const result = resolveMigrationMode(prod(PROD_POOLED));
    expect(result.allowed).toBe(false);
    expect(result.reasons.join(" ")).toContain("pooled");
  });

  it("rejects production without any confirmation", () => {
    const result = resolveMigrationMode({ databaseUrl: PROD_DIRECT });
    expect(result.allowed).toBe(false);
    expect(result.reasons.join(" ")).toContain("no mode selected");
  });

  it("rejects a wrong confirmation value", () => {
    const result = resolveMigrationMode({
      databaseUrl: PROD_DIRECT,
      productionConfirmation: "yes",
    });
    expect(result.allowed).toBe(false);
    expect(result.reasons.join(" ")).toContain(PRODUCTION_0038_CONFIRMATION_VALUE);
  });

  it("rejects production mode pointed at a non-production endpoint", () => {
    const result = resolveMigrationMode(prod(CLONE_DIRECT));
    expect(result.allowed).toBe(false);
    expect(result.reasons.join(" ")).toContain("classified production endpoint");
  });

  it("rejects an unexpected database name", () => {
    const result = resolveMigrationMode(
      prod("postgresql://u:s@ep-rough-shadow-adoal8x9.c-2.us-east-1.aws.neon.tech/other_db"),
    );
    expect(result.allowed).toBe(false);
    expect(result.reasons.join(" ")).toContain("unexpected database name");
  });
});

describe("target mode — rehearsal", () => {
  it("accepts a direct Neon clone with the exact rehearsal confirmation", () => {
    const result = resolveMigrationMode(rehearse(CLONE_DIRECT));
    expect(result.allowed).toBe(true);
    expect(result.mode).toBe("rehearsal");
  });

  it("refuses to let rehearsal touch live production", () => {
    const result = resolveMigrationMode(rehearse(PROD_DIRECT));
    expect(result.allowed).toBe(false);
    expect(result.reasons.join(" ")).toContain("must not target the live production");
  });

  it("still rejects pooled clone hosts", () => {
    const result = resolveMigrationMode(rehearse(CLONE_POOLED));
    expect(result.allowed).toBe(false);
    expect(result.reasons.join(" ")).toContain("pooled");
  });

  it("does not accept the production confirmation as a rehearsal confirmation", () => {
    const result = resolveMigrationMode({
      databaseUrl: CLONE_DIRECT,
      rehearsalConfirmation: PRODUCTION_0038_CONFIRMATION_VALUE,
    });
    expect(result.allowed).toBe(false);
    expect(result.reasons.join(" ")).toContain(PRODUCTION_0038_REHEARSAL_VALUE);
  });

  it("refuses when both confirmations are set", () => {
    const result = resolveMigrationMode({
      databaseUrl: CLONE_DIRECT,
      productionConfirmation: PRODUCTION_0038_CONFIRMATION_VALUE,
      rehearsalConfirmation: PRODUCTION_0038_REHEARSAL_VALUE,
    });
    expect(result.allowed).toBe(false);
    expect(result.reasons.join(" ")).toContain("exactly one mode");
  });
});

describe("rehearsal endpoint binding", () => {
  const clone = { endpointId: CLONE_ENDPOINT };

  it("accepts the exact clone endpoint", () => {
    const binding = resolveRehearsalEndpointBinding({
      expectedEndpointId: CLONE_ENDPOINT,
      target: clone,
    });
    expect(binding.bound).toBe(true);
    expect(binding.reasons).toEqual([]);
  });

  it("rejects a missing expected endpoint id", () => {
    const binding = resolveRehearsalEndpointBinding({
      expectedEndpointId: undefined,
      target: clone,
    });
    expect(binding.bound).toBe(false);
    expect(binding.reasons.join(" ")).toContain(PRODUCTION_0038_REHEARSAL_ENDPOINT_ID_VAR);
  });

  it("rejects a blank expected endpoint id", () => {
    const binding = resolveRehearsalEndpointBinding({
      expectedEndpointId: "   ",
      target: clone,
    });
    expect(binding.bound).toBe(false);
  });

  it("rejects a target that is not the named clone", () => {
    const binding = resolveRehearsalEndpointBinding({
      expectedEndpointId: "ep-some-other-clone-99998888",
      target: clone,
    });
    expect(binding.bound).toBe(false);
    expect(binding.reasons.join(" ")).toContain("does not match");
  });

  it("rejects naming the production endpoint as the rehearsal clone", () => {
    const binding = resolveRehearsalEndpointBinding({
      expectedEndpointId: PROD_ENDPOINT,
      target: { endpointId: PROD_ENDPOINT },
    });
    expect(binding.bound).toBe(false);
    expect(binding.reasons.join(" ")).toContain("production endpoint");
  });

  it("rejects a value that is not a bare Neon endpoint id", () => {
    const binding = resolveRehearsalEndpointBinding({
      expectedEndpointId: "ep-quiet-brook-a1b2c3d4.c-2.us-east-1.aws.neon.tech",
      target: clone,
    });
    expect(binding.bound).toBe(false);
    expect(binding.reasons.join(" ")).toContain("bare Neon endpoint id");
  });

  it("rejects a target with no Neon endpoint id", () => {
    const binding = resolveRehearsalEndpointBinding({
      expectedEndpointId: CLONE_ENDPOINT,
      target: { endpointId: null },
    });
    expect(binding.bound).toBe(false);
    expect(binding.reasons.join(" ")).toContain("no Neon endpoint id");
  });
});

describe("rehearsal mode is bound to one clone", () => {
  it("refuses rehearsal when the expected endpoint id is absent", () => {
    const result = resolveMigrationMode({
      databaseUrl: CLONE_DIRECT,
      rehearsalConfirmation: PRODUCTION_0038_REHEARSAL_VALUE,
    });
    expect(result.allowed).toBe(false);
    expect(result.reasons.join(" ")).toContain(PRODUCTION_0038_REHEARSAL_ENDPOINT_ID_VAR);
  });

  it("refuses a non-production clone that is not the named one", () => {
    const result = resolveMigrationMode(
      rehearse(CLONE_DIRECT, "ep-different-clone-55556666"),
    );
    expect(result.allowed).toBe(false);
    expect(result.reasons.join(" ")).toContain("does not match");
  });

  it("accepts only the exact named clone", () => {
    const result = resolveMigrationMode(rehearse(CLONE_DIRECT, CLONE_ENDPOINT));
    expect(result.allowed).toBe(true);
    expect(result.mode).toBe("rehearsal");
  });

  it("refuses production even when it is named as the rehearsal endpoint", () => {
    const result = resolveMigrationMode(rehearse(PROD_DIRECT, PROD_ENDPOINT));
    expect(result.allowed).toBe(false);
    expect(result.reasons.join(" ")).toContain("must not target the live production");
    expect(result.reasons.join(" ")).toContain("production endpoint");
  });

  it("refuses the pooled form of the named clone", () => {
    const result = resolveMigrationMode(rehearse(CLONE_POOLED, CLONE_ENDPOINT));
    expect(result.allowed).toBe(false);
    expect(result.reasons.join(" ")).toContain("pooled");
  });
});

describe("target mode — malformed and unknown targets", () => {
  it("rejects a malformed URL", () => {
    const result = resolveMigrationMode(rehearse("not-a-url"));
    expect(result.allowed).toBe(false);
    expect(result.reasons.join(" ")).toContain("could not be parsed");
  });

  it("rejects a missing URL", () => {
    const result = resolveMigrationMode(rehearse(undefined as unknown as string));
    expect(result.allowed).toBe(false);
    expect(result.reasons.join(" ")).toContain("not set");
  });

  it("rejects loopback", () => {
    const result = resolveMigrationMode(
      rehearse(`postgresql://u:s@localhost:5432/${EXPECTED_DATABASE_NAME}`),
    );
    expect(result.allowed).toBe(false);
    expect(result.reasons.join(" ")).toContain("loopback");
  });

  it("rejects a non-Neon host", () => {
    const result = resolveMigrationMode(
      rehearse(`postgresql://u:s@db.example.com:5432/${EXPECTED_DATABASE_NAME}`),
    );
    expect(result.allowed).toBe(false);
    expect(result.reasons.join(" ")).toContain("not a recognized Neon endpoint");
  });

  it("never renders credentials in refusal output", () => {
    const result = resolveMigrationMode(prod(PROD_POOLED));
    const rendered = JSON.stringify(result);
    expect(rendered).not.toContain("secret");
    expect(rendered).not.toContain("postgresql://");
  });
});

describe("static SQL safety", () => {
  it("accepts the additive 0038 shape", () => {
    const inspection = inspectMigrationSql(FIXTURE_0038);
    expect(inspection.violations).toEqual([]);
    expect(inspection.safe).toBe(true);
    expect(inspection.statementCount).toBe(4);
  });

  it("classifies each statement as an expected additive form", () => {
    const inspection = inspectMigrationSql(FIXTURE_0038);
    expect(inspection.classes).not.toContain("unrecognized");
    expect(new Set(inspection.classes)).toEqual(
      new Set([
        "create_table_if_not_exists",
        "create_index_if_not_exists",
        "add_constraint_guard",
      ]),
    );
  });

  it.runIf(HAS_REAL_0038)("accepts the real 0038 migration file", () => {
    const inspection = inspectMigrationSql(realBody);
    expect(inspection.violations).toEqual([]);
    expect(inspection.safe).toBe(true);
    expect(inspection.classes).not.toContain("unrecognized");
  });

  it("keeps ALTER TABLE ... ADD CONSTRAINT legal", () => {
    const stmt = `DO $$ BEGIN
      ALTER TABLE "x" ADD CONSTRAINT "x_fk" FOREIGN KEY ("a") REFERENCES "public"."y"("id");
    EXCEPTION WHEN duplicate_object THEN NULL; END $$`;
    expect(classifyStatement(stmt)).toBe("add_constraint_guard");
  });

  it.each([
    ["DROP TABLE", 'DROP TABLE "athletes"'],
    ["DROP COLUMN", 'ALTER TABLE "athletes" DROP COLUMN "id"'],
    ["TRUNCATE", 'TRUNCATE "athletes"'],
    ["DELETE FROM", 'DELETE FROM "athletes"'],
    ["ALTER COLUMN", 'ALTER TABLE "athletes" ALTER COLUMN "id" TYPE text'],
    ["RENAME", 'ALTER TABLE "athletes" RENAME TO "old_athletes"'],
    ["UPDATE", 'UPDATE "athletes" SET "id" = null'],
  ])("rejects %s", (_label, statement) => {
    const inspection = inspectMigrationSql(statement);
    expect(inspection.safe).toBe(false);
  });

  it("treats ON DELETE / ON UPDATE referential actions as legitimate", () => {
    const stmt = `DO $$ BEGIN
      ALTER TABLE "x" ADD CONSTRAINT "x_fk" FOREIGN KEY ("a")
        REFERENCES "public"."y"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
    EXCEPTION WHEN duplicate_object THEN NULL; END $$`;
    expect(classifyStatement(stmt)).toBe("add_constraint_guard");
    expect(inspectMigrationSql(stmt).safe).toBe(true);
  });

  it("still rejects a real DELETE FROM that follows a foreign key clause", () => {
    const stmt = `DO $$ BEGIN
      ALTER TABLE "x" ADD CONSTRAINT "x_fk" FOREIGN KEY ("a")
        REFERENCES "public"."y"("id") ON DELETE CASCADE;
      DELETE FROM "athletes";
    EXCEPTION WHEN duplicate_object THEN NULL; END $$`;
    expect(inspectMigrationSql(stmt).safe).toBe(false);
  });

  it("rejects CREATE TABLE without IF NOT EXISTS", () => {
    expect(inspectMigrationSql('CREATE TABLE "a" ("id" uuid)').safe).toBe(false);
  });

  it("rejects CREATE INDEX CONCURRENTLY as not transaction-safe", () => {
    const inspection = inspectMigrationSql(
      'CREATE INDEX CONCURRENTLY IF NOT EXISTS "i" ON "a" ("id")',
    );
    expect(inspection.safe).toBe(false);
    expect(inspection.violations.join(" ")).toContain("CONCURRENTLY");
  });

  it("rejects an empty migration body", () => {
    expect(inspectMigrationSql("-- only a comment\n").safe).toBe(false);
  });

  it("splits on statement-breakpoint and drops comment-only chunks", () => {
    const sqlText = [
      '-- lead comment\nCREATE TABLE IF NOT EXISTS "a" ("id" uuid);',
      '-- just a comment',
      'CREATE INDEX IF NOT EXISTS "i" ON "a" ("id");',
    ].join("--> statement-breakpoint\n");
    expect(splitMigrationStatements(sqlText)).toHaveLength(2);
  });
});

describe("migration state classification", () => {
  it("reports ALREADY_APPLIED when the hash is stamped", () => {
    const result = classifyMigrationState({
      hashStamped: true,
      existingTables: [...MIGRATION_0038_TABLES],
    });
    expect(result.state).toBe("ALREADY_APPLIED");
  });

  it("reports FRESH when the hash is absent and no objects exist", () => {
    const result = classifyMigrationState({ hashStamped: false, existingTables: [] });
    expect(result.state).toBe("FRESH");
    expect(result.missingTables).toHaveLength(MIGRATION_0038_TABLES.length);
  });

  it("reports PARTIAL_OR_SUSPICIOUS when objects exist without the stamp", () => {
    const result = classifyMigrationState({
      hashStamped: false,
      existingTables: ["access_plans"],
    });
    expect(result.state).toBe("PARTIAL_OR_SUSPICIOUS");
    expect(result.presentTables).toEqual(["access_plans"]);
  });

  it("ignores unrelated tables when deciding freshness", () => {
    const result = classifyMigrationState({
      hashStamped: false,
      existingTables: ["athletes", "users"],
    });
    expect(result.state).toBe("FRESH");
  });
});

describe("journal stamp count", () => {
  it("rejects zero entries as not already-applied", () => {
    const check = validateJournalStampCount(0);
    expect(check.valid).toBe(false);
    expect(check.verdict).toBe("absent");
  });

  it("accepts exactly one entry", () => {
    const check = validateJournalStampCount(1);
    expect(check.valid).toBe(true);
    expect(check.verdict).toBe("valid");
  });

  it.each([2, 3, 17])("rejects %i entries as a duplicated stamp", (count) => {
    const check = validateJournalStampCount(count);
    expect(check.valid).toBe(false);
    expect(check.verdict).toBe("duplicated");
    expect(check.reason).toContain("exactly 1 is required");
  });

  it("rejects a non-integer or negative count", () => {
    expect(validateJournalStampCount(-1).verdict).toBe("invalid");
    expect(validateJournalStampCount(1.5).verdict).toBe("invalid");
  });

  it("treats one stamp as ALREADY_APPLIED", () => {
    const result = classifyMigrationState({
      journalStampCount: 1,
      existingTables: [...MIGRATION_0038_TABLES],
    });
    expect(result.state).toBe("ALREADY_APPLIED");
    expect(result.journalStampCount).toBe(1);
  });

  it("refuses duplicate stamps instead of continuing as already-applied", () => {
    const result = classifyMigrationState({
      journalStampCount: 2,
      existingTables: [...MIGRATION_0038_TABLES],
    });
    expect(result.state).toBe("PARTIAL_OR_SUSPICIOUS");
    expect(result.detail).toContain("2 entries");
    expect(result.journalStamp.valid).toBe(false);
  });

  it("never reports ALREADY_APPLIED without a stamp", () => {
    const result = classifyMigrationState({
      journalStampCount: 0,
      existingTables: [...MIGRATION_0038_TABLES],
    });
    expect(result.state).toBe("PARTIAL_OR_SUSPICIOUS");
  });

  it("prefers the explicit count over the legacy boolean", () => {
    const result = classifyMigrationState({
      hashStamped: true,
      journalStampCount: 3,
      existingTables: [...MIGRATION_0038_TABLES],
    });
    expect(result.state).toBe("PARTIAL_OR_SUSPICIOUS");
  });
});

describe("pg_dump resolution", () => {
  it("prefers PG_DUMP_BIN when it exists", () => {
    const result = resolvePgDumpBinary({
      explicit: "/opt/pg/pg_dump",
      pathHasPgDump: true,
      fileExists: () => true,
    });
    expect(result.source).toBe("PG_DUMP_BIN");
    expect(result.binary).toBe("/opt/pg/pg_dump");
  });

  it("fails when PG_DUMP_BIN is set but missing", () => {
    const result = resolvePgDumpBinary({
      explicit: "/nope/pg_dump",
      pathHasPgDump: true,
      fileExists: () => false,
    });
    expect(result.binary).toBeNull();
  });

  it("falls back to PATH", () => {
    const result = resolvePgDumpBinary({ pathHasPgDump: true, fileExists: () => false });
    expect(result.source).toBe("PATH");
  });

  it("uses the Windows fallback only when it exists", () => {
    const present = resolvePgDumpBinary({
      pathHasPgDump: false,
      fileExists: (c) => c === WINDOWS_PG_DUMP_FALLBACK,
      platform: "win32",
    });
    expect(present.source).toBe("windows_fallback");

    const absent = resolvePgDumpBinary({
      pathHasPgDump: false,
      fileExists: () => false,
      platform: "win32",
    });
    expect(absent.binary).toBeNull();
  });

  it("does not use the Windows fallback off Windows", () => {
    const result = resolvePgDumpBinary({
      pathHasPgDump: false,
      fileExists: () => true,
      platform: "linux",
    });
    expect(result.binary).toBeNull();
  });
});

describe("pg_dump invocation keeps credentials out of argv", () => {
  const URL_WITH_SECRET =
    "postgresql://neondb_owner:SUPER_SECRET_PASSWORD@ep-quiet-brook-a1b2c3d4.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require";

  const build = (connectionUrl = URL_WITH_SECRET) =>
    buildPgDumpInvocation({
      binary: "pg_dump",
      connectionUrl,
      outputFile: "/tmp/clone-pre-0038.dump",
    });

  it("never places the connection url or credentials in argv", () => {
    const { invocation } = build();
    const argv = invocation!.args.join(" ");
    expect(argv).not.toContain(URL_WITH_SECRET);
    expect(argv).not.toContain("postgresql://");
    expect(argv).not.toContain("SUPER_SECRET_PASSWORD");
    expect(argv).not.toContain("neondb_owner");
    expect(invocation!.args).toEqual([
      "--format=custom",
      "--no-owner",
      "--no-acl",
      "--file=/tmp/clone-pre-0038.dump",
    ]);
  });

  it("passes the parsed libpq values through the child environment", () => {
    const { invocation } = build();
    expect(invocation!.credentialEnv).toEqual({
      PGHOST: "ep-quiet-brook-a1b2c3d4.c-2.us-east-1.aws.neon.tech",
      PGPORT: "5432",
      PGDATABASE: "neondb",
      PGUSER: "neondb_owner",
      PGPASSWORD: "SUPER_SECRET_PASSWORD",
      PGSSLMODE: "require",
    });
  });

  it("keeps an explicit port and decodes percent-encoded credentials", () => {
    const { invocation } = build(
      "postgresql://own%40er:p%40ss%3Aword@ep-x-1.neon.tech:6543/neondb",
    );
    expect(invocation!.credentialEnv.PGPORT).toBe("6543");
    expect(invocation!.credentialEnv.PGUSER).toBe("own@er");
    expect(invocation!.credentialEnv.PGPASSWORD).toBe("p@ss:word");
  });

  it("defaults to sslmode=require and ignores an unrecognized mode", () => {
    expect(build("postgresql://u:p@ep-x-1.neon.tech/neondb").invocation!.credentialEnv.PGSSLMODE).toBe(
      "require",
    );
    expect(
      build("postgresql://u:p@ep-x-1.neon.tech/neondb?sslmode=bogus").invocation!.credentialEnv
        .PGSSLMODE,
    ).toBe("require");
    expect(
      build("postgresql://u:p@ep-x-1.neon.tech/neondb?sslmode=verify-full").invocation!.credentialEnv
        .PGSSLMODE,
    ).toBe("verify-full");
  });

  it("reports parse failures without echoing the url", () => {
    for (const bad of ["", "not-a-url", "postgresql://ep-x-1.neon.tech/neondb"]) {
      const result = buildPgDumpInvocation({
        binary: "pg_dump",
        connectionUrl: bad,
        outputFile: "/tmp/x.dump",
      });
      expect(result.invocation).toBeNull();
      expect(result.error).toBeTruthy();
      expect(result.error).not.toContain("postgresql://");
    }
  });

  it("clears inherited libpq variables before applying the parsed ones", () => {
    const { invocation } = build();
    const child = buildPgDumpChildEnv(
      {
        PATH: "/usr/bin",
        PGPASSWORD: "STALE_OPERATOR_PASSWORD",
        PGSERVICE: "stale-service",
        PGHOST: "stale.example.com",
      },
      invocation!.credentialEnv,
    );
    expect(child.PATH).toBe("/usr/bin");
    expect(child.PGSERVICE).toBeUndefined();
    expect(child.PGHOST).toBe("ep-quiet-brook-a1b2c3d4.c-2.us-east-1.aws.neon.tech");
    expect(child.PGPASSWORD).toBe("SUPER_SECRET_PASSWORD");
  });

  it("omits PGPASSWORD entirely when the url carries no password", () => {
    const { invocation } = build("postgresql://u@ep-x-1.neon.tech/neondb");
    expect(invocation!.credentialEnv.PGPASSWORD).toBeUndefined();
    const child = buildPgDumpChildEnv({ PGPASSWORD: "STALE" }, invocation!.credentialEnv);
    expect(child.PGPASSWORD).toBeUndefined();
    expect(PG_LIBPQ_ENV_KEYS).toContain("PGPASSWORD");
  });
});

describe("pg_dump stderr sanitization", () => {
  const LEAKY_STDERR = [
    "pg_dump: error: connection to server failed",
    "pg_dump: detail: connection string: postgresql://user:SUPER_SECRET_PASSWORD@host/neondb",
    'pg_dump: error: FATAL: password authentication failed',
  ].join("\n");

  it("removes the password, the scheme, and the credential pair", () => {
    const rendered = sanitizePgDumpError(LEAKY_STDERR);
    expect(rendered).not.toContain("SUPER_SECRET_PASSWORD");
    expect(rendered).not.toContain("postgresql://");
    expect(rendered).not.toContain("user:");
  });

  it("stays safe when the leak sits past the first 200 characters", () => {
    const padded = `${"pg_dump: notice: retrying. ".repeat(20)}${LEAKY_STDERR}`;
    const rendered = sanitizePgDumpError(padded, { maxLength: 4000 });
    expect(rendered).not.toContain("SUPER_SECRET_PASSWORD");
    expect(rendered).not.toContain("postgresql://");
    expect(rendered).not.toContain("user:");
  });

  it("also redacts the known secrets supplied by the invocation", () => {
    const { invocation } = buildPgDumpInvocation({
      binary: "pg_dump",
      connectionUrl: "postgresql://neondb_owner:SUPER_SECRET_PASSWORD@ep-x-1.neon.tech/neondb",
      outputFile: "/tmp/x.dump",
    });
    const rendered = sanitizePgDumpError(
      "pg_dump: password SUPER_SECRET_PASSWORD rejected for neondb_owner",
      { secrets: invocation!.secrets },
    );
    expect(rendered).not.toContain("SUPER_SECRET_PASSWORD");
    expect(rendered).not.toContain("neondb_owner");
  });

  it("redacts libpq keyword/value connection parameters", () => {
    const rendered = sanitizePgDumpError(
      "pg_dump: error: host=ep-x-1.neon.tech user=neondb_owner password=hunter2 dbname=neondb",
    );
    expect(rendered).not.toContain("hunter2");
    expect(rendered).not.toContain("neondb_owner");
  });

  it("keeps a usable non-secret summary", () => {
    const rendered = sanitizePgDumpError(LEAKY_STDERR);
    expect(rendered).toContain("pg_dump");
    expect(rendered).toContain("connection to server failed");
  });

  it("reports absent stderr instead of an empty string", () => {
    expect(sanitizePgDumpError(undefined)).toBe("(no stderr captured)");
    expect(sanitizePgDumpError("   \n")).toBe("(no stderr captured)");
  });

  it("truncates only after redaction", () => {
    const rendered = sanitizePgDumpError(`${LEAKY_STDERR} ${"x".repeat(1000)}`, {
      maxLength: 120,
    });
    expect(rendered.length).toBeLessThanOrEqual(123);
    expect(rendered).not.toContain("SUPER_SECRET_PASSWORD");
  });
});

describe("operation selection fails closed", () => {
  it("refuses an invocation with no operation flag", () => {
    const result = resolveMigrationOperation([]);
    expect(result.valid).toBe(false);
    expect(result.operation).toBeNull();
    expect(result.reasons.join(" ")).toContain("no operation selected");
  });

  it("resolves --check-only to check", () => {
    const result = resolveMigrationOperation(["--check-only"]);
    expect(result.valid).toBe(true);
    expect(result.operation).toBe("check");
  });

  it("resolves --apply to apply", () => {
    const result = resolveMigrationOperation(["--apply"]);
    expect(result.valid).toBe(true);
    expect(result.operation).toBe("apply");
  });

  it("refuses both operations at once", () => {
    const result = resolveMigrationOperation(["--check-only", "--apply"]);
    expect(result.valid).toBe(false);
    expect(result.operation).toBeNull();
    expect(result.reasons.join(" ")).toContain("exactly one");
  });

  it.each([["--dry-run"], ["--force"], ["--yes"], ["-c"], ["--check"], ["apply"]])(
    "refuses the unrecognized argument %s",
    (token) => {
      const result = resolveMigrationOperation([token]);
      expect(result.valid).toBe(false);
      expect(result.reasons.join(" ")).toContain("unrecognized argument");
    },
  );

  it("refuses an unknown flag even alongside a valid operation", () => {
    const result = resolveMigrationOperation(["--apply", "--force"]);
    expect(result.valid).toBe(false);
    expect(result.operation).toBeNull();
  });

  it("tolerates a repeated flag as one operation", () => {
    expect(resolveMigrationOperation(["--apply", "--apply"]).operation).toBe("apply");
  });

  /**
   * npm.ps1 consumes `--`, so PowerShell can deliver an empty argv or a bare
   * separator where the operator typed `-- --check-only`. Both must refuse.
   */
  it.each([
    ["flag fully swallowed", [] as string[]],
    ["separator survived, flag swallowed", ["--"]],
    ["only whitespace survived", ["  "]],
  ])("refuses the PowerShell argv damage case: %s", (_label, argv) => {
    const result = resolveMigrationOperation(argv);
    expect(result.valid).toBe(false);
    expect(result.operation).toBeNull();
  });

  it("still honours the flag when the separator also arrives intact", () => {
    expect(resolveMigrationOperation(["--", "--check-only"]).operation).toBe("check");
  });
});

describe("dedicated npm scripts carry their own flag", () => {
  it("defines a check script containing --check-only", () => {
    expect(PACKAGE_SCRIPTS["prod:migrate:0038:check"]).toContain(
      MIGRATION_OPERATION_FLAGS.check,
    );
    expect(PACKAGE_SCRIPTS["prod:migrate:0038:check"]).not.toContain(
      MIGRATION_OPERATION_FLAGS.apply,
    );
  });

  it("defines an apply script containing --apply", () => {
    expect(PACKAGE_SCRIPTS["prod:migrate:0038:apply"]).toContain(
      MIGRATION_OPERATION_FLAGS.apply,
    );
    expect(PACKAGE_SCRIPTS["prod:migrate:0038:apply"]).not.toContain(
      MIGRATION_OPERATION_FLAGS.check,
    );
  });

  it("leaves the bare script without an operation so it refuses", () => {
    const bare = PACKAGE_SCRIPTS["prod:migrate:0038"];
    expect(bare).toBeDefined();
    expect(bare).not.toContain(MIGRATION_OPERATION_FLAGS.check);
    expect(bare).not.toContain(MIGRATION_OPERATION_FLAGS.apply);
    expect(resolveMigrationOperation([]).valid).toBe(false);
  });

  it("documents the dedicated commands rather than forwarded flags", () => {
    expect(MIGRATION_0038_CHECK_COMMAND).toBe("npm run prod:migrate:0038:check");
    expect(MIGRATION_0038_APPLY_COMMAND).toBe("npm run prod:migrate:0038:apply");
    expect(RUNNER_SOURCE).not.toContain("prod:migrate:0038 -- --check-only");
  });
});

describe("rehearsed migration content pin", () => {
  const REHEARSED = 'CREATE TABLE IF NOT EXISTS "a" ("id" uuid);\n';

  it("hashes CRLF and LF checkouts identically", () => {
    const lf = 'CREATE TABLE IF NOT EXISTS "a" (\n  "id" uuid\n);\n';
    const crlf = lf.replace(/\n/g, "\r\n");
    expect(canonicalizeMigrationBody(crlf)).toBe(lf);
    expect(migrationBodySha256(crlf)).toBe(migrationBodySha256(lf));
  });

  it("ignores a byte-order mark", () => {
    expect(migrationBodySha256(`\uFEFF${REHEARSED}`)).toBe(migrationBodySha256(REHEARSED));
  });

  it("accepts a body whose digest matches the pin", () => {
    const result = verifyMigrationContent(REHEARSED, migrationBodySha256(REHEARSED));
    expect(result.matches).toBe(true);
    expect(result.reason).toContain("matches the rehearsed");
  });

  it("refuses a body edited after rehearsal", () => {
    const edited = `${REHEARSED}DROP TABLE "a";\n`;
    const result = verifyMigrationContent(edited, migrationBodySha256(REHEARSED));
    expect(result.matches).toBe(false);
    expect(result.reason).toContain(MIGRATION_0038_CONTENT_CHANGED_MESSAGE);
  });

  it("refuses a single-character edit", () => {
    const pin = migrationBodySha256(REHEARSED);
    expect(verifyMigrationContent(REHEARSED.replace("uuid", "uuId"), pin).matches).toBe(false);
  });

  it("reports only truncated digests, never the body", () => {
    const result = verifyMigrationContent("SELECT 1;", migrationBodySha256(REHEARSED));
    expect(result.reason).not.toContain("SELECT 1");
    expect(result.reason).not.toContain(result.actual);
  });

  it("pins a full 64-character lowercase sha256", () => {
    expect(EXPECTED_MIGRATION_0038_SHA256).toMatch(/^[0-9a-f]{64}$/);
  });

  it.runIf(HAS_REAL_0038)("matches the real rehearsed 0038 file on any checkout", () => {
    expect(migrationBodySha256(realBody)).toBe(EXPECTED_MIGRATION_0038_SHA256);
    expect(verifyMigrationContent(realBody).matches).toBe(true);
  });
});

describe("check-only gate", () => {
  const safeSql = { safe: true, violations: [] as string[] };
  const unsafeSql = { safe: false, violations: ["forbidden statement present: DROP TABLE"] };

  it("exits 0 with the pass marker when SQL and target both pass", () => {
    const outcome = evaluateCheckOnly({
      inspection: safeSql,
      resolution: resolveMigrationMode(rehearse(CLONE_DIRECT)),
    });
    expect(outcome.passed).toBe(true);
    expect(outcome.exitCode).toBe(0);
    expect(outcome.marker).toBe(CHECK_ONLY_PASS_MARKER);
    expect(outcome.reasons).toEqual([]);
  });

  it("exits non-zero with the refused marker when the target is refused", () => {
    const outcome = evaluateCheckOnly({
      inspection: safeSql,
      resolution: resolveMigrationMode(prod(PROD_POOLED)),
    });
    expect(outcome.passed).toBe(false);
    expect(outcome.exitCode).toBe(1);
    expect(outcome.marker).toBe(CHECK_ONLY_REFUSED_MARKER);
    expect(outcome.reasons.join(" ")).toContain("pooled");
  });

  it("refuses when the SQL is unsafe even if the target is allowed", () => {
    const outcome = evaluateCheckOnly({
      inspection: unsafeSql,
      resolution: resolveMigrationMode(rehearse(CLONE_DIRECT)),
    });
    expect(outcome.exitCode).toBe(1);
    expect(outcome.marker).toBe(CHECK_ONLY_REFUSED_MARKER);
    expect(outcome.reasons.join(" ")).toContain("DROP TABLE");
  });

  it("refuses an unbound rehearsal", () => {
    const outcome = evaluateCheckOnly({
      inspection: safeSql,
      resolution: resolveMigrationMode({
        databaseUrl: CLONE_DIRECT,
        rehearsalConfirmation: PRODUCTION_0038_REHEARSAL_VALUE,
      }),
    });
    expect(outcome.exitCode).toBe(1);
    expect(outcome.reasons.join(" ")).toContain(PRODUCTION_0038_REHEARSAL_ENDPOINT_ID_VAR);
  });

  it("refuses when the migration body no longer matches the rehearsed content", () => {
    const outcome = evaluateCheckOnly({
      inspection: safeSql,
      resolution: resolveMigrationMode(rehearse(CLONE_DIRECT)),
      content: { matches: false, reason: MIGRATION_0038_CONTENT_CHANGED_MESSAGE },
    });
    expect(outcome.passed).toBe(false);
    expect(outcome.marker).toBe(CHECK_ONLY_REFUSED_MARKER);
    expect(outcome.reasons.join(" ")).toContain("repeat production-clone rehearsal");
  });

  it("passes when the content matches", () => {
    const outcome = evaluateCheckOnly({
      inspection: safeSql,
      resolution: resolveMigrationMode(rehearse(CLONE_DIRECT)),
      content: { matches: true, reason: "ok" },
    });
    expect(outcome.passed).toBe(true);
  });

  it("never opens a connection in either direction", () => {
    for (const resolution of [
      resolveMigrationMode(rehearse(CLONE_DIRECT)),
      resolveMigrationMode(prod(PROD_POOLED)),
    ]) {
      expect(evaluateCheckOnly({ inspection: safeSql, resolution }).opensConnection).toBe(false);
    }
  });

  it("no longer reports the old unconditional success marker", () => {
    expect(CHECK_ONLY_PASS_MARKER).toBe("PROD_0038_CHECK_ONLY_PASS");
    expect(CHECK_ONLY_REFUSED_MARKER).toBe("PROD_0038_CHECK_ONLY_REFUSED");
    expect(RUNNER_SOURCE).not.toContain("PROD_0038_CHECK_ONLY_OK");
  });
});

describe("runner wiring", () => {
  it("returns from the check-only branch before constructing a client", () => {
    const checkOnlyBranch = RUNNER_SOURCE.indexOf("if (CHECK_ONLY) {");
    const connection = RUNNER_SOURCE.indexOf("postgres(url");
    expect(checkOnlyBranch).toBeGreaterThan(-1);
    expect(connection).toBeGreaterThan(checkOnlyBranch);
  });

  /**
   * The swallowed-flag path must be unreachable from a connection, so the
   * refusal has to be lexically ahead of every mutating call site.
   */
  it("resolves the operation before any connection or backup call site", () => {
    const resolveAt = RUNNER_SOURCE.indexOf("resolveMigrationOperation(process.argv");
    const refuseAt = RUNNER_SOURCE.indexOf("REFUSE_NO_OPERATION_MARKER}");
    const connectAt = RUNNER_SOURCE.indexOf("postgres(url");
    const backupAt = RUNNER_SOURCE.indexOf("createBackup(url");

    expect(resolveAt).toBeGreaterThan(-1);
    expect(refuseAt).toBeGreaterThan(resolveAt);
    expect(connectAt).toBeGreaterThan(refuseAt);
    expect(backupAt).toBeGreaterThan(refuseAt);
    expect(REFUSE_NO_OPERATION_MARKER).toBe("PROD_0038_REFUSE_NO_OPERATION");
  });

  it("derives CHECK_ONLY from the resolved operation, not a raw argv scan", () => {
    expect(RUNNER_SOURCE).toContain('OPERATION.operation === "check"');
    expect(RUNNER_SOURCE).not.toContain('process.argv.includes("--check-only")');
  });

  it("verifies the rehearsed content hash before applying", () => {
    const verifyAt = RUNNER_SOURCE.indexOf("verifyMigrationContent(body)");
    const connectAt = RUNNER_SOURCE.indexOf("postgres(url");
    expect(verifyAt).toBeGreaterThan(-1);
    expect(connectAt).toBeGreaterThan(verifyAt);
    expect(RUNNER_SOURCE).toContain("if (!content.matches && !CHECK_ONLY) fail(content.reason)");
  });

  it("stamps the journal with the checkout-stable canonical digest", () => {
    expect(RUNNER_SOURCE).toContain("migrationBodySha256(body)");
    expect(RUNNER_SOURCE).not.toContain('createHash("sha256").update(body)');
  });

  it("spawns pg_dump with the built argv rather than the connection url", () => {
    expect(RUNNER_SOURCE).toContain("spawnSync(invocation.binary, invocation.args");
    expect(RUNNER_SOURCE).not.toMatch(/`--file=\$\{file\}`,\s*connectionUrl/);
  });

  it("sanitizes pg_dump stderr instead of slicing it", () => {
    expect(RUNNER_SOURCE).toContain("sanitizePgDumpError(result.stderr");
    expect(RUNNER_SOURCE).not.toContain("stderr.slice(0, 200)");
  });

  it("binds rehearsal to the configured clone endpoint", () => {
    expect(RUNNER_SOURCE).toContain(
      `process.env.${PRODUCTION_0038_REHEARSAL_ENDPOINT_ID_VAR}`,
    );
  });
});

describe("data preservation comparison", () => {
  it("passes when every count is unchanged", () => {
    const result = compareCounts([
      { table: "athletes", before: 14, after: 14 },
      { table: "users", before: 14, after: 14 },
    ]);
    expect(result.preserved).toBe(true);
    expect(result.rows.every((r) => r.result === "PRESERVED")).toBe(true);
  });

  it("flags drift", () => {
    const result = compareCounts([{ table: "athletes", before: 14, after: 13 }]);
    expect(result.preserved).toBe(false);
    expect(result.drifted).toEqual(["athletes"]);
    expect(result.rows[0].delta).toBe(-1);
  });

  it("skips absent tables without failing", () => {
    const result = compareCounts([{ table: "gone", before: null, after: null }]);
    expect(result.preserved).toBe(true);
    expect(result.rows[0].result).toContain("SKIPPED");
  });
});

describe("expected object inventory", () => {
  it("lists exactly the eight 0038 tables", () => {
    expect(MIGRATION_0038_TABLES).toHaveLength(8);
    expect(new Set(MIGRATION_0038_TABLES).size).toBe(8);
  });

  it.runIf(HAS_REAL_0038)("matches every table in the real migration", () => {
    for (const table of MIGRATION_0038_TABLES) {
      expect(realBody).toContain(`"${table}"`);
    }
  });

  it.runIf(HAS_REAL_0038)("matches every index the real migration creates", () => {
    const declared = [
      ...realBody.matchAll(/CREATE\s+(?:UNIQUE\s+)?INDEX\s+IF\s+NOT\s+EXISTS\s+"([a-z_]+)"/gi),
    ].map((m) => m[1]);
    expect(new Set(MIGRATION_0038_INDEXES)).toEqual(new Set(declared));
  });

  it.runIf(HAS_REAL_0038)("matches every foreign key the real migration adds", () => {
    const declared = [...realBody.matchAll(/ADD\s+CONSTRAINT\s+"([a-z_]+)"/gi)].map((m) => m[1]);
    expect(new Set(MIGRATION_0038_FOREIGN_KEYS)).toEqual(new Set(declared));
  });

  it("counts the critical baseline tables", () => {
    for (const table of ["athletes", "users", "recruiting_board_sessions", "recruiting_messages", "autopilot_actions"]) {
      expect(BASELINE_COUNT_TABLES).toContain(table);
    }
  });

  it("targets only the 0038 file", () => {
    expect(MIGRATION_0038_FILE).toBe(`src/db/migrations/${MIGRATION_0038_TAG}.sql`);
    expect(MIGRATION_0038_TAG).toBe("0038_unified_operating_system");
  });
});
