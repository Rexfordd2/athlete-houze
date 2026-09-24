import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BASELINE_COUNT_TABLES,
  EXPECTED_DATABASE_NAME,
  MIGRATION_0038_FILE,
  MIGRATION_0038_FOREIGN_KEYS,
  MIGRATION_0038_INDEXES,
  MIGRATION_0038_TABLES,
  MIGRATION_0038_TAG,
  PRODUCTION_0038_CONFIRMATION_VALUE,
  PRODUCTION_0038_REHEARSAL_VALUE,
  WINDOWS_PG_DUMP_FALLBACK,
  classifyMigrationState,
  classifyStatement,
  compareCounts,
  inspectMigrationSql,
  resolveMigrationMode,
  resolvePgDumpBinary,
  splitMigrationStatements,
} from "./migration-0038";

const PROD_DIRECT = `postgresql://u:secret@ep-rough-shadow-adoal8x9.c-2.us-east-1.aws.neon.tech/${EXPECTED_DATABASE_NAME}`;
const PROD_POOLED = `postgresql://u:secret@ep-rough-shadow-adoal8x9-pooler.c-2.us-east-1.aws.neon.tech/${EXPECTED_DATABASE_NAME}`;
const CLONE_DIRECT = `postgresql://u:secret@ep-quiet-brook-a1b2c3d4.c-2.us-east-1.aws.neon.tech/${EXPECTED_DATABASE_NAME}`;
const CLONE_POOLED = `postgresql://u:secret@ep-quiet-brook-a1b2c3d4-pooler.c-2.us-east-1.aws.neon.tech/${EXPECTED_DATABASE_NAME}`;

/**
 * The 0038 SQL ships in the Unified Intelligence branch, so it is absent until
 * that work merges. Shape-level rules are covered here with a fixture that
 * mirrors the migration; the real file is additionally verified whenever it is
 * present, which is the case on main once 0038 lands.
 */
const HAS_REAL_0038 = existsSync(MIGRATION_0038_FILE);
const realBody = HAS_REAL_0038 ? readFileSync(MIGRATION_0038_FILE, "utf8") : "";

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
const rehearse = (databaseUrl: string) => ({
  databaseUrl,
  rehearsalConfirmation: PRODUCTION_0038_REHEARSAL_VALUE,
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
