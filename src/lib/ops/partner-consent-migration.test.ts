import { describe, expect, it } from "vitest";
import { CANDIDATE_UPGRADE_TAGS } from "./candidate-schema-upgrade";
import {
  PARTNER_CONSENT_ADVISORY_LOCK_KEY,
  disposableConsentMigrationPlan,
  inspectPartnerConsentMigration,
  type PartnerConsentMigrationSnapshot,
} from "./partner-consent-migration";

const required = {
  columns: [
    "id",
    "athlete_id",
    "source_app",
    "version",
    "status",
    "evidence_categories",
    "purpose",
    "expires_at",
    "historical_backfill",
    "consented_at",
    "revoked_at",
    "created_by_user_id",
    "created_at",
  ],
  constraints: [
    "partner_consent_grants_status_check",
    "partner_consent_grants_version_check",
    "partner_consent_grants_athlete_fk",
    "partner_consent_grants_user_fk",
  ],
  indexes: [
    "partner_consent_grants_athlete_source_version_uidx",
    "partner_consent_grants_one_active_uidx",
    "partner_consent_grants_current_idx",
  ],
  journalTags: [
    "0039_research_saves_athlete_scope",
    "0040_athlete_additional_sports",
    "0041_primary_sport_explicit",
    "0042_additional_sport_catalog",
  ],
};

function snapshot(patch: Partial<PartnerConsentMigrationSnapshot> = {}): PartnerConsentMigrationSnapshot {
  return {
    host: "127.0.0.1",
    database: "consent_disposable",
    relationExists: false,
    columns: [],
    constraints: [],
    indexes: [],
    journalTags: required.journalTags,
    journalHasWallClock: true,
    grantRowCount: null,
    ...patch,
  };
}

describe("partner consent migration inspection", () => {
  it("does not add 0043 to the 0039–0042 upgrade", () => {
    expect(CANDIDATE_UPGRADE_TAGS).not.toContain("0043_partner_consent_grants");
    expect(CANDIDATE_UPGRADE_TAGS).toHaveLength(4);
  });

  it("refuses production and classifies absent, partial, and complete schema", () => {
    const production = inspectPartnerConsentMigration(snapshot({
      host: "ep-rough-shadow-adoal8x9-pooler.neon.tech",
      database: "neondb",
    }));
    expect(production.schema).toBe("refused");
    expect(production.apply).toBe(false);
    expect(production.changesData).toBe(false);

    const absent = inspectPartnerConsentMigration(snapshot());
    const partial = inspectPartnerConsentMigration(snapshot({
      relationExists: true,
      columns: ["id", "athlete_id"],
      grantRowCount: 0,
    }));
    const complete = inspectPartnerConsentMigration(snapshot({
      relationExists: true,
      columns: required.columns,
      constraints: required.constraints,
      indexes: required.indexes,
      grantRowCount: 2,
      journalHasWallClock: true,
    }));
    expect(absent.schema).toBe("absent");
    expect(partial.schema).toBe("partial");
    expect(complete.schema).toBe("complete");
    expect(complete.rollbackAllowed).toBe(false);
    expect(complete.reasons.join(" ")).toMatch(/wall-clock/i);
    expect(complete.advisoryLockKey).toBe(PARTNER_CONSENT_ADVISORY_LOCK_KEY);
    expect(complete.execution).toBe("authorization_required");
  });

  it("repeats inspection without changing the plan or permitting execution", () => {
    const input = snapshot();
    const first = inspectPartnerConsentMigration(input);
    const second = inspectPartnerConsentMigration(input);
    expect(second).toEqual(first);
    expect(first.apply).toBe(false);
    expect(first.changesData).toBe(false);
    expect(first.prerequisitesMet).toBe(true);
    const missing = inspectPartnerConsentMigration(snapshot({ journalTags: ["0042_additional_sport_catalog"] }));
    expect(missing.prerequisitesMet).toBe(false);
    expect(missing.apply).toBe(false);
    expect(disposableConsentMigrationPlan().join(" ")).toMatch(/localhost/);
    expect(disposableConsentMigrationPlan().join(" ")).not.toMatch(/DATABASE_URL|password/i);
  });
});
