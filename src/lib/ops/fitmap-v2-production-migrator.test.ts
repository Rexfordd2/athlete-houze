import { describe, expect, it } from "vitest";
import {
  EXCLUDED_PRODUCTION_MIGRATION_TAGS,
  FITMAP_V2_MIGRATION_TAGS,
  PRODUCTION_DIRECT_FINGERPRINT,
  PRODUCTION_DIRECT_HOST,
  PRODUCTION_PROJECT_ID,
  PRODUCTION_BRANCH_ID,
  applyFitmapV2Plan,
  assertNoSecretLeak,
  assertProductionAuthorization,
  assertProductionDirectTarget,
  assertRehearsalDirectTarget,
  classifyDatabaseUrl,
  containsExcludedMigration,
  hostFingerprint,
  inspectMigrationFile,
  loadMigrationFile,
  parseMigratorArgs,
  planMigration,
  redactSecrets,
  runFitmapV2Plan,
  safeTargetLog,
  sha256Hex,
  type InspectedMigrationFile,
  type MigratorDb,
  type SchemaSnapshot,
} from "./fitmap-v2-production-migrator";

const PROD_URL = `postgresql://neondb_owner:secret-password@${PRODUCTION_DIRECT_HOST}/neondb?sslmode=require`;
const POOLER_URL =
  "postgresql://neondb_owner:secret-password@ep-rough-shadow-adoal8x9-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require";
const PREVIEW_URL =
  "postgresql://app:secret-password@ep-spring-base-atxgcqmq.c-9.us-east-1.aws.neon.tech/athlete_houze_football_beta_preview?sslmode=require";
const WRONG_DB_URL = `postgresql://neondb_owner:secret-password@${PRODUCTION_DIRECT_HOST}/postgres?sslmode=require`;
const REHEARSAL_HOST = "ep-twilight-flower-adjv4un5.c-2.us-east-1.aws.neon.tech";
const REHEARSAL_URL = `postgresql://neondb_owner:secret-password@${REHEARSAL_HOST}/neondb?sslmode=require`;

function emptySnapshot(overrides: Partial<SchemaSnapshot> = {}): SchemaSnapshot {
  return {
    tables: new Set([
      "athletes",
      "users",
      "recruiting_board_sessions",
      "recruiting_messages",
      "recruiting_fitmap_program_profiles",
      "athlete_external_identities",
      "app_reports",
      "intelligence_briefs",
      "intelligence_snapshots",
      "app_report_audit_events",
    ]),
    columns: new Set([
      "users.active_athlete_id",
      "athletes.classification",
      "athletes.primary_sport",
      "athletes.position_code",
      "athletes.home_state",
    ]),
    checks: new Set(),
    journalHashes: new Set(),
    ...overrides,
  };
}

function file(tag: (typeof FITMAP_V2_MIGRATION_TAGS)[number], body = `SELECT 1; -- ${tag}`): InspectedMigrationFile {
  return inspectMigrationFile(tag, body);
}

describe("fitmap v2 production migrator", () => {
  it("accepts the exact production DIRECT host and fingerprint", () => {
    const target = assertProductionDirectTarget(PROD_URL);
    expect(target.host).toBe(PRODUCTION_DIRECT_HOST);
    expect(target.fingerprint).toBe(PRODUCTION_DIRECT_FINGERPRINT);
    expect(target.fingerprint).toBe(hostFingerprint(PRODUCTION_DIRECT_HOST));
    expect(target.database).toBe("neondb");
    expect(target.pooled).toBe(false);
  });

  it("rejects pooler, preview, wrong database, and localhost", () => {
    expect(() => assertProductionDirectTarget(POOLER_URL)).toThrow(/pooled/i);
    expect(() => assertProductionDirectTarget(PREVIEW_URL)).toThrow(/preview/i);
    expect(() => assertProductionDirectTarget(WRONG_DB_URL)).toThrow(/database name/i);
    expect(() =>
      assertProductionDirectTarget("postgresql://neondb_owner:x@localhost/neondb"),
    ).toThrow(/loopback/i);
  });

  it("rejects missing restore token and missing approval on apply", () => {
    expect(() =>
      assertProductionAuthorization({ approved: true, restorePoint: "" }, true),
    ).toThrow(/RESTORE_POINT/);
    expect(() =>
      assertProductionAuthorization({ approved: false, restorePoint: "br-restore" }, true),
    ).toThrow(/CHANGE_APPROVED/);
    expect(() =>
      assertProductionAuthorization({ approved: false, restorePoint: "" }, false),
    ).not.toThrow();
  });

  it("excludes 0032 and other historical migrations", () => {
    expect(containsExcludedMigration(["0033_athlete_source_connections"])).toBe(false);
    expect(containsExcludedMigration([...EXCLUDED_PRODUCTION_MIGRATION_TAGS])).toBe(true);
    expect(FITMAP_V2_MIGRATION_TAGS).not.toContain("0032_authenticated_athlete_link_backfill");
    expect(FITMAP_V2_MIGRATION_TAGS.join(",")).toBe(
      "0033_athlete_source_connections,0034_football_identity_profile,0035_program_football_observations,0036_position_opportunity_and_momentum,0037_message_studio_draft_triggers",
    );
  });

  it("stops when Intelligence Spine 0020 objects are missing", async () => {
    const files = FITMAP_V2_MIGRATION_TAGS.map((tag) => file(tag));
    const snapshot = emptySnapshot({
      tables: new Set([
        "athletes",
        "users",
        "recruiting_board_sessions",
        "recruiting_messages",
        "recruiting_fitmap_program_profiles",
        "athlete_external_identities",
      ]),
    });
    await expect(runFitmapV2Plan(files, snapshot)).rejects.toThrow(/0020 Intelligence Spine/);
  });

  it("requires migration order exactly 0033–0037", async () => {
    const files = FITMAP_V2_MIGRATION_TAGS.map((tag) => file(tag));
    const snapshot = emptySnapshot();
    const plans = await runFitmapV2Plan(files, snapshot);
    expect(plans.map((plan) => plan.tag)).toEqual([...FITMAP_V2_MIGRATION_TAGS]);
    await expect(
      runFitmapV2Plan([files[1], files[0], files[2], files[3], files[4]], snapshot),
    ).rejects.toThrow(/order/);
  });

  it("skips when the exact hash is present and objects exist", () => {
    const inspected = file("0033_athlete_source_connections");
    const snapshot = emptySnapshot({
      journalHashes: new Set([inspected.hash]),
      tables: new Set([
        ...emptySnapshot().tables,
        "athlete_source_connect_intents",
      ]),
      columns: new Set([
        ...emptySnapshot().columns,
        "athlete_external_identities.consented_at",
        "athlete_external_identities.backfill_consented_at",
        "athlete_external_identities.disconnected_at",
        "athlete_external_identities.last_sync_at",
      ]),
    });
    const plan = planMigration(inspected, snapshot);
    expect(plan.action).toBe("skip");
  });

  it("fails when hash exists but objects are missing", () => {
    const inspected = file("0034_football_identity_profile");
    const snapshot = emptySnapshot({
      journalHashes: new Set([inspected.hash]),
    });
    const plan = planMigration(inspected, snapshot);
    expect(plan.action).toBe("fail");
    expect(plan.reason).toMatch(/hash exists but schema objects missing/);
  });

  it("fails when objects exist but hash is absent and never silently stamps", () => {
    const inspected = file("0035_program_football_observations");
    const snapshot = emptySnapshot({
      tables: new Set([
        ...emptySnapshot().tables,
        "recruiting_program_football_observations",
      ]),
    });
    const plan = planMigration(inspected, snapshot);
    expect(plan.action).toBe("fail");
    expect(plan.reason).toMatch(/refuse silent stamp/i);
  });

  it("stops later migrations when 0035 apply fails", async () => {
    const files = FITMAP_V2_MIGRATION_TAGS.map((tag) => file(tag));
    const snapshot = emptySnapshot();
    const plans = await runFitmapV2Plan(files, snapshot);
    const applied: string[] = [];
    const db: MigratorDb = {
      async readSnapshot() {
        return snapshot;
      },
      async applyMigration(entry) {
        applied.push(entry.tag);
        if (entry.tag === "0035_program_football_observations") {
          throw new Error("forced 0035 failure");
        }
      },
    };
    await expect(applyFitmapV2Plan(plans, files, db)).rejects.toThrow(/FAIL 0035/);
    expect(applied).toEqual([
      "0033_athlete_source_connections",
      "0034_football_identity_profile",
      "0035_program_football_observations",
    ]);
    expect(applied).not.toContain("0036_position_opportunity_and_momentum");
    expect(applied).not.toContain("0037_message_studio_draft_triggers");
  });

  it("never prints secrets in safe logs or redaction", () => {
    const target = classifyDatabaseUrl(PROD_URL);
    const lines = safeTargetLog(target, "production").join("\n");
    expect(lines).not.toMatch(/secret-password/);
    expect(lines).not.toMatch(/postgresql:/i);
    assertNoSecretLeak(lines);
    const redacted = redactSecrets(`connected with ${PROD_URL} pk_live_ABC123secret sk_test_SECRET99`);
    expect(redacted).not.toMatch(/secret-password/);
    expect(redacted).not.toMatch(/ABC123secret/);
    expect(redacted).not.toMatch(/SECRET99/);
    expect(() => assertNoSecretLeak(`url=${PROD_URL}`)).toThrow(/postgres URL/);
  });

  it("defaults to dry-run unless --apply is exclusive", () => {
    expect(parseMigratorArgs([])).toEqual({ dryRun: true, apply: false, rehearsal: false });
    expect(parseMigratorArgs(["--dry-run"])).toEqual({
      dryRun: true,
      apply: false,
      rehearsal: false,
    });
    expect(parseMigratorArgs(["--apply"])).toEqual({
      dryRun: false,
      apply: true,
      rehearsal: false,
    });
    expect(parseMigratorArgs(["--apply", "--dry-run"])).toEqual({
      dryRun: true,
      apply: false,
      rehearsal: false,
    });
  });

  it("rehearsal mode accepts a temp host and refuses production", () => {
    const rehearsal = {
      projectId: PRODUCTION_PROJECT_ID,
      parentBranchId: PRODUCTION_BRANCH_ID,
      branchId: "br-blue-pond-adapgeig",
      host: REHEARSAL_HOST,
    };
    const target = assertRehearsalDirectTarget(REHEARSAL_URL, rehearsal);
    expect(target.host).toBe(REHEARSAL_HOST);
    expect(() => assertRehearsalDirectTarget(PROD_URL, { ...rehearsal, host: PRODUCTION_DIRECT_HOST })).toThrow(
      /cannot target production/,
    );
    expect(() => assertProductionDirectTarget(REHEARSAL_URL)).toThrow(/non-production/i);
  });

  it("rejects destructive SQL and 0032 content", () => {
    expect(() =>
      inspectMigrationFile("0033_athlete_source_connections", "DROP TABLE athletes;"),
    ).toThrow(/DROP TABLE/);
    expect(() =>
      inspectMigrationFile(
        "0033_athlete_source_connections",
        "UPDATE users SET active_athlete_id = null;",
      ),
    ).toThrow(/UPDATE users/);
    expect(EXCLUDED_PRODUCTION_MIGRATION_TAGS).toContain("0032_authenticated_athlete_link_backfill");
  });

  it("loads repository 0033–0037 files in order from disk", () => {
    const files = FITMAP_V2_MIGRATION_TAGS.map((tag) => loadMigrationFile(tag));
    expect(files.map((entry) => entry.tag)).toEqual([...FITMAP_V2_MIGRATION_TAGS]);
    expect(new Set(files.map((entry) => entry.hash)).size).toBe(5);
    expect(files.every((entry) => entry.hash.length === 64)).toBe(true);
    expect(sha256Hex("x")).toHaveLength(64);
  });
});
