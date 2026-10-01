import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  createMemoryProgramFootballObservationStore,
  isEligibleProgramEvidence,
  isUnknownProgramUsage,
  isVerifiedAbsence,
  normalizeFootballObservationTag,
  resetMemoryProgramFootballObservationStoreForTests,
  toPublicProgramObservation,
} from "./index";

describe("program football observations", () => {
  beforeEach(() => {
    resetMemoryProgramFootballObservationStoreForTests();
  });

  it("keeps unknown as null and 0 as verified absence", async () => {
    const store = createMemoryProgramFootballObservationStore();
    const unknown = await store.upsert({
      organizationId: "org-a",
      season: "2025",
      taxonomyKey: "run.inside_zone",
      usageRating: null,
      evidenceClass: "observed",
      sourceIds: ["src-1"],
      sourceTitle: "Official scheme page",
      lastVerifiedAt: "2026-08-01T00:00:00.000Z",
    });
    const absent = await store.upsert({
      organizationId: "org-a",
      season: "2025",
      taxonomyKey: "run.power",
      usageRating: 0,
      evidenceClass: "observed",
      sourceIds: ["src-1"],
      sourceTitle: "Official scheme page",
      lastVerifiedAt: "2026-08-01T00:00:00.000Z",
    });
    expect(unknown.usageRating).toBeNull();
    expect(isUnknownProgramUsage(unknown.usageRating)).toBe(true);
    expect(isVerifiedAbsence(unknown.usageRating)).toBe(false);
    expect(absent.usageRating).toBe(0);
    expect(isVerifiedAbsence(absent.usageRating)).toBe(true);
    expect(isUnknownProgramUsage(absent.usageRating)).toBe(false);
  });

  it("does not convert inferred or unverified into verified facts", async () => {
    const store = createMemoryProgramFootballObservationStore();
    const inferred = await store.upsert({
      organizationId: "org-a",
      season: "2025",
      taxonomyKey: "pass.rpo",
      usageRating: 4,
      evidenceClass: "inferred",
      confidence: "low",
      sourceTitle: "Unofficial writeup",
    });
    const unverified = await store.upsert({
      organizationId: "org-a",
      season: "2025",
      taxonomyKey: "formation.shotgun",
      usageRating: 5,
      evidenceClass: "unverified",
      confidence: "none",
    });
    expect(inferred.evidenceClass).toBe("inferred");
    expect(unverified.evidenceClass).toBe("unverified");
    expect(isEligibleProgramEvidence(inferred.evidenceClass, inferred.lastVerifiedAt)).toBe(false);
    expect(isEligibleProgramEvidence(unverified.evidenceClass, unverified.lastVerifiedAt)).toBe(
      false,
    );
  });

  it("retains season history and source provenance without exposing DB ids", async () => {
    const store = createMemoryProgramFootballObservationStore();
    await store.upsert({
      organizationId: "org-a",
      season: "2024",
      taxonomyKey: "run.inside_zone",
      usageRating: 3,
      evidenceClass: "declared",
      sourceIds: ["src-2024"],
      sourceTitle: "2024 athletics release",
      lastVerifiedAt: "2024-12-01T00:00:00.000Z",
    });
    await store.upsert({
      organizationId: "org-a",
      season: "2025",
      taxonomyKey: "run.inside_zone",
      usageRating: 5,
      evidenceClass: "observed",
      sourceIds: ["src-2025"],
      sourceTitle: "2025 clinic notes",
      sourceUrl: "https://example.edu/football",
      lastVerifiedAt: "2026-08-01T00:00:00.000Z",
    });
    const rows = await store.listByProgram({ organizationId: "org-a" });
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.season).sort()).toEqual(["2024", "2025"]);
    const publicRow = toPublicProgramObservation(rows[1]!);
    expect(publicRow.concept).toBe("Inside zone");
    expect(publicRow.source).toBe("2025 clinic notes");
    expect(JSON.stringify(publicRow)).not.toContain("programProfileId");
    expect(JSON.stringify(publicRow)).not.toMatch(/"[0-9a-f]{8}-[0-9a-f]{4}-/);
  });

  it("normalizes only safe unambiguous tags and keeps canonical keys stable", () => {
    expect(normalizeFootballObservationTag("inside zone")).toBe("run.inside_zone");
    expect(normalizeFootballObservationTag("wide zone")).toBe("run.wide_zone");
    expect(normalizeFootballObservationTag("outside zone")).toBe("run.wide_zone");
    expect(normalizeFootballObservationTag("run.inside_zone")).toBe("run.inside_zone");
    expect(normalizeFootballObservationTag("multiple")).toBeNull();
    expect(normalizeFootballObservationTag("press man")).toBeNull();
  });

  it("registers additive migration 0035 without destroying v1 evidence tables", () => {
    const sql = readFileSync(
      path.join(process.cwd(), "src/db/migrations/0035_program_football_observations.sql"),
      "utf8",
    );
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS \"recruiting_program_football_observations\"");
    expect(sql).not.toContain("DROP TABLE");
    expect(sql).not.toContain("DROP COLUMN");
    expect(sql).not.toMatch(/DROP TABLE.*recruiting_fitmap_system_evidence/);
    expect(sql).toMatch(/Do not run on production without review/);
    const v1 = readFileSync(
      path.join(process.cwd(), "src/db/migrations/0022_recruiting_fitmap_foundation.sql"),
      "utf8",
    );
    expect(v1).toContain("recruiting_fitmap_system_evidence");
  });
});
