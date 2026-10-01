import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildPlainEnglishWeeklyPlan,
} from "@/lib/recruiting-board/weekly-plan-copy";
import { parseWeeklyPackageFromDir } from "@/lib/recruiting-board/parse-weekly-package";
import { buildAthleteCsvContent, intakeToCsvRow } from "@/lib/recruiting-board/athlete-csv";
import type { RecruitingIntakeInput } from "@/lib/recruiting-board/types";

const ENGINE_PACKAGE_DIR = path.join(
  process.cwd(),
  "tools",
  "football-contact-engine",
  "outputs",
  "current_athlete_weekly_package",
);

const MISSING_PROOF_FIXTURE_DIR = path.join(
  process.cwd(),
  "src",
  "lib",
  "recruiting-board",
  "__fixtures__",
  "weekly-package-missing-proof",
);

const sampleIntake: RecruitingIntakeInput = {
  athleteId: "web-athlete-test",
  position: "WR",
  gradYear: "2027",
  currentLevel: "high_school",
  desiredLevels: ["college_fbs", "juco"],
  statesRegions: ["TX", "LA"],
  countryPreference: "US",
  footballType: "tackle",
  urgency: "medium",
  filmLinkOptional: "https://example.com/film",
};

describe("recruiting-board parser", () => {
  it("parses the existing weekly package outputs", async () => {
    const pkg = await parseWeeklyPackageFromDir(ENGINE_PACKAGE_DIR);

    expect(pkg.best25Targets.length).toBeGreaterThan(0);
    expect(pkg.additional75Targets.length).toBeGreaterThan(0);
    expect(pkg.additional75Targets.length).toBeLessThanOrEqual(75);
    expect(pkg.pathwaySummary?.additional75Count).toBe(
      pkg.additional75Targets.length,
    );
    // Personalized drafts require verified named contacts. Program-registry
    // athletics-only paths are labeled needs_contact_enrichment and intentionally
    // skip auto-generated coach drafts.
    expect(Array.isArray(pkg.outreachDrafts)).toBe(true);
    const hasVerifiedContactTarget = pkg.best25Targets.some((t) => {
      const status = String(
        (t as { verificationStatus?: string; verification_status?: string })
          .verificationStatus
          ?? (t as { verification_status?: string }).verification_status
          ?? "",
      ).toLowerCase();
      return status === "verified_current" || status === "verified_recent";
    });
    if (hasVerifiedContactTarget) {
      expect(pkg.outreachDrafts.length).toBeGreaterThan(0);
    }
    expect(pkg.pathwaySummary).not.toBeNull();
    expect(pkg.targetExpansionReportMd).toContain("Target Expansion Report");
    expect(pkg.readmeWeeklyUseMd).toContain("No automatic sending");
  });

  it("strips private email fields from parsed targets", async () => {
    const pkg = await parseWeeklyPackageFromDir(ENGINE_PACKAGE_DIR);
    const serialized = JSON.stringify(pkg.best25Targets);
    expect(serialized).not.toMatch(/"best_email"/);
    expect(serialized).not.toMatch(/"phone"/);
  });

  it("parses missing proof rows for the proof checklist", async () => {
    const pkg = await parseWeeklyPackageFromDir(MISSING_PROOF_FIXTURE_DIR);
    expect(pkg.missingProof.length).toBeGreaterThan(0);
    expect(pkg.missingProof[0]).toMatchObject({
      proofItem: expect.any(String),
      priority: expect.stringMatching(/high|medium|low/i),
    });
  });

  it("builds plain-English weekly plan lines", async () => {
    const pkg = await parseWeeklyPackageFromDir(ENGINE_PACKAGE_DIR);
    const lines = buildPlainEnglishWeeklyPlan(pkg);
    expect(lines.length).toBeGreaterThanOrEqual(3);
    expect(lines.join(" ")).toMatch(/check the link|recruiting board/i);
  });
});

describe("recruiting-board athlete csv builder", () => {
  it("creates engine-compatible CSV without private PII columns", () => {
    const csv = buildAthleteCsvContent(sampleIntake);
    expect(csv).toContain("athlete_id,athlete_name_optional,position");
    expect(csv).toContain("web-athlete-test");
    expect(csv).toContain("college_fbs,juco");
    expect(csv).not.toMatch(/parent_email|phone|home_address/i);
  });

  it("maps intake fields to snake_case row keys", () => {
    const row = intakeToCsvRow(sampleIntake);
    expect(row.athlete_id).toBe("web-athlete-test");
    expect(row.states_regions).toBe("TX,LA");
    expect(row.film_link_optional).toBe("https://example.com/film");
  });
});
