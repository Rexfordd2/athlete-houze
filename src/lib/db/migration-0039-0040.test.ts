import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import journal from "@/db/migrations/meta/_journal.json";

const root = process.cwd();

function read(relative: string): string {
  return readFileSync(path.join(root, relative), "utf8");
}

describe("migrations 0039 and 0040", () => {
  it("keeps one journal entry each at indexes 39 and 40", () => {
    const indexes = journal.entries.map((entry) => entry.idx);
    const tags = journal.entries.map((entry) => entry.tag);
    expect(new Set(indexes).size).toBe(indexes.length);
    expect(new Set(tags).size).toBe(tags.length);
    expect(journal.entries.find((entry) => entry.idx === 39)?.tag).toBe(
      "0039_research_saves_athlete_scope",
    );
    expect(journal.entries.find((entry) => entry.idx === 40)?.tag).toBe(
      "0040_athlete_additional_sports",
    );
    expect(journal.entries.find((entry) => entry.idx === 41)?.tag).toBe(
      "0041_primary_sport_explicit",
    );
    expect(journal.entries.find((entry) => entry.idx === 42)?.tag).toBe(
      "0042_additional_sport_catalog",
    );
    expect(journal.entries.find((entry) => entry.idx === 43)?.tag).toBe(
      "0043_partner_consent_grants",
    );
    expect(journal.entries.at(-1)?.idx).toBe(43);
  });

  it("does not backfill athlete scope or additional sports", () => {
    const scope = read("src/db/migrations/0039_research_saves_athlete_scope.sql");
    const sports = read("src/db/migrations/0040_athlete_additional_sports.sql");
    expect(scope).not.toMatch(/\bUPDATE\b/i);
    expect(scope).not.toMatch(/\bINSERT\b/i);
    expect(scope).toMatch(/ADD COLUMN IF NOT EXISTS "athlete_id"/);
    expect(sports).not.toMatch(/\bUPDATE\b/i);
    expect(sports).not.toMatch(/\bINSERT\b/i);
    expect(sports).toMatch(/athlete_additional_sports/);
    expect(sports).not.toMatch(/\bUPDATE\b|\bSET\s+primary_sport\b/i);
    const consent = read("src/db/migrations/0043_partner_consent_grants.sql");
    const consentRollback = read("src/db/rollbacks/0043_partner_consent_grants.rollback.sql");
    expect(consent).toMatch(/CREATE TABLE IF NOT EXISTS "partner_consent_grants"/);
    expect(consent).not.toMatch(/\bUPDATE\b/i);
    expect(consent).not.toMatch(/\bINSERT\b/i);
    expect(consentRollback).toMatch(/DROP TABLE IF EXISTS "partner_consent_grants"/);
    expect(consentRollback).toMatch(/0043 rollback refused/);
    expect(consentRollback).toMatch(/RAISE EXCEPTION/);
    expect(consentRollback).not.toMatch(/\bDELETE\b/i);
    expect(consentRollback).not.toMatch(/\bTRUNCATE\b/i);
    const hardening = read("src/db/migrations/0003_sprint4_hardening.sql");
    expect(hardening).toMatch(/DROP DEFAULT/);
    expect(hardening).toMatch(/data_type = 'text'/);
    const explicit = read("src/db/migrations/0041_primary_sport_explicit.sql");
    expect(explicit).toMatch(/DROP DEFAULT/);
    expect(explicit).toMatch(/DROP NOT NULL/);
    expect(explicit).not.toMatch(/football/i);
  });

  it("refuses rollback while records exist and does not delete them", () => {
    const rollback = read(
      "src/db/rollbacks/0039_research_saves_athlete_scope.rollback.sql",
    );
    expect(rollback).toMatch(/0039 rollback refused/);
    expect(rollback).toMatch(/RAISE EXCEPTION/);
    expect(rollback).not.toMatch(/\bDELETE\b/i);
    expect(rollback).not.toMatch(/\bTRUNCATE\b/i);
    expect(rollback).not.toMatch(/\bUPDATE\b/i);
  });

  it("refuses 0043 rollback after ANY partner-consent history is recorded", () => {
    const rollback = read("src/db/rollbacks/0043_partner_consent_grants.rollback.sql");
    const raiseAt = rollback.indexOf("RAISE EXCEPTION");
    const dropAt = rollback.indexOf('DROP TABLE IF EXISTS "partner_consent_grants"');
    const endAt = rollback.lastIndexOf("END $$");
    expect(rollback).toMatch(/to_regclass\('public\.partner_consent_grants'\)/);
    expect(rollback).toMatch(/LOCK TABLE "partner_consent_grants" IN ACCESS EXCLUSIVE MODE/);
    expect(rollback).toMatch(/grant_count > 0/);
    expect(rollback).toMatch(/including revoked grants/);
    expect(rollback).toMatch(/0043 rollback refused/);
    expect(raiseAt).toBeGreaterThan(-1);
    expect(dropAt).toBeGreaterThan(raiseAt);
    expect(endAt).toBeGreaterThan(dropAt);
    expect(rollback).not.toMatch(/\bDELETE\b|\bTRUNCATE\b|\bUPDATE\b/);
  });

});
