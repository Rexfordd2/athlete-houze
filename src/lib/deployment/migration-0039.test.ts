import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PRODUCTION_MIGRATION_CONFIRMATION } from "./migration-target";
import { PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT } from "./preview-environment";
import {
  DEV_MIGRATION_0039_CONFIRMATION,
  DEV_MIGRATION_0039_DATABASE,
  MIGRATION_0039_TAG,
  catalogProvesMigration0039,
  evaluateDevMigration0039,
  evaluateNilReceiverDatabase,
  inspectMigration0039Sql,
  readMigration0039Body,
  splitMigration0039Statements,
} from "./migration-0039";

const LOCAL_URL = `postgresql://athlete_houze_dev:local-only@127.0.0.1:5432/${DEV_MIGRATION_0039_DATABASE}`;

describe("migration 0039 development gate", () => {
  it("allows only the named local database with the development confirmation", () => {
    const decision = evaluateDevMigration0039({
      databaseUrl: LOCAL_URL,
      confirmation: DEV_MIGRATION_0039_CONFIRMATION,
    });
    expect(decision.allowed).toBe(true);
    expect(decision.target?.classification).toBe("local");
    expect(decision.target?.database).toBe(DEV_MIGRATION_0039_DATABASE);
  });

  it("refuses production even when production and development confirmations are both set", () => {
    const decision = evaluateDevMigration0039({
      databaseUrl: `postgresql://user:placeholder@${PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT}/neondb`,
      confirmation: DEV_MIGRATION_0039_CONFIRMATION,
      productionConfirmation: PRODUCTION_MIGRATION_CONFIRMATION,
      productionHostFingerprint: PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT,
    });
    expect(decision.allowed).toBe(false);
    expect(decision.target?.classification).toBe("production");
    expect(decision.reasons.join(" ")).toMatch(/development-only/);
    expect(decision.reasons.join(" ")).toMatch(/cannot authorize migration 0039/);
  });

  it("refuses preview hosts and any database other than the isolated name", () => {
    const preview = evaluateDevMigration0039({
      databaseUrl:
        "postgresql://user:placeholder@ep-other-example.c-2.us-east-1.aws.neon.tech/neondb",
      confirmation: DEV_MIGRATION_0039_CONFIRMATION,
    });
    expect(preview.allowed).toBe(false);
    expect(preview.target?.pooled).toBe(false);

    const wrongName = evaluateDevMigration0039({
      databaseUrl: "postgresql://user:placeholder@127.0.0.1:5432/neondb",
      confirmation: DEV_MIGRATION_0039_CONFIRMATION,
    });
    expect(wrongName.allowed).toBe(false);
    expect(wrongName.reasons.join(" ")).toMatch(/athlete_houze_transfer_dev/);
  });

  it("does not treat a journal tag as proof that tables exist", () => {
    const result = catalogProvesMigration0039({
      tables: [],
      columnsByTable: {},
      journalTags: [MIGRATION_0039_TAG],
    });
    expect(result.proven).toBe(false);
    expect(result.journalUsedAsProof).toBe(false);
    expect(result.reasons).toContain("missing table recruiting_transfer_outbox");
  });

  it("keeps the SQL additive", () => {
    const body = readMigration0039Body();
    expect(inspectMigration0039Sql(body)).toEqual([]);
    expect(body).toContain("CREATE TABLE IF NOT EXISTS");
    const statements = splitMigration0039Statements(body);
    expect(statements.some((statement) => statement.startsWith("DO $$"))).toBe(true);
    expect(statements.join("\n")).not.toContain("--> statement-breakpoint");
    const script = readFileSync("scripts/dev-apply-migration-0039.ts", "utf8");
    expect(script).not.toMatch(/dotenv/);
    expect(script).not.toMatch(/PRODUCTION_MIGRATION_CONFIRMATION/);
  });
});

describe("NIL receiver database gate", () => {
  it("allows only nil_roster_transfer_dev on localhost", () => {
    const allowed = evaluateNilReceiverDatabase({
      databaseUrl:
        "postgresql://athlete_houze_dev:local-only@127.0.0.1:5432/nil_roster_transfer_dev",
    });
    expect(allowed.allowed).toBe(true);
    const refused = evaluateNilReceiverDatabase({
      databaseUrl: `postgresql://user:placeholder@${PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT}/nil_roster_transfer_dev`,
    });
    expect(refused.allowed).toBe(false);
  });
});
