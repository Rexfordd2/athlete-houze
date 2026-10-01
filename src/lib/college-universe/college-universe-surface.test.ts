import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getExpectedMigrationHead, getMigrationJournalTags } from "@/lib/db/migration-journal";
import { FEATURE_READINESS } from "@/lib/athlete-houze/readiness-labels";
import { ATHLETE_PRODUCT_NAV } from "@/lib/athlete-houze/athlete-nav";
import { FITMAP_COLLEGES_PATH } from "@/lib/fitmap/experience/paths";
import { COLLEGE_UNIVERSE_BROWSE_PATH } from "./types";

const rootDir = process.cwd();

function read(rel: string) {
  return readFileSync(path.join(rootDir, rel), "utf8");
}

describe("college universe surface contracts", () => {
  it("registers additive migration 0025 without DROP TABLE", () => {
    const sql = read("src/db/migrations/0025_college_universe.sql");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS \"college_universe_institutions\"");
    expect(sql).toContain("college_universe_athletic_programs");
    expect(sql).toContain("college_universe_reconciliation_exceptions");
    expect(sql).toContain("country");
    expect(sql).toMatch(/Do not run on production without review/);
    expect(sql).not.toContain("DROP TABLE");
    expect(getMigrationJournalTags()).toContain("0025_college_universe");
    expect(getMigrationJournalTags()).toContain("0033_athlete_source_connections");
    expect(getExpectedMigrationHead()).toBe("0042_recruiting_revocation_receipts");
    expect(getMigrationJournalTags()).toContain("0038_unified_operating_system");
    expect(getMigrationJournalTags()).toContain("0039_recruiting_transfer_outbox");
    const transferSql = read("src/db/migrations/0039_recruiting_transfer_outbox.sql");
    expect(transferSql).toContain("recruiting_transfer_outbox");
    expect(transferSql).not.toContain("DROP TABLE");
    const coverageSql = read("src/db/migrations/0026_college_universe_coverage.sql");
    expect(coverageSql).toContain("college_universe_coverage_manifests");
    expect(coverageSql).toContain("DROP INDEX IF EXISTS \"college_universe_institutions_opeid_uidx\"");
    expect(coverageSql).not.toContain("DROP TABLE");
    expect(getMigrationJournalTags()).toContain("0026_college_universe_coverage");
    const correctionSql = read("src/db/migrations/0027_fitmap_workflow_correction.sql");
    expect(correctionSql).toContain("authenticated_owner_user_id");
    expect(correctionSql).toContain("college_universe_source_totals");
    expect(correctionSql).not.toContain("DROP TABLE");
    expect(getMigrationJournalTags()).toContain("0027_fitmap_workflow_correction");
    const footballIdentitySql = read("src/db/migrations/0028_college_football_program_identity.sql");
    expect(footballIdentitySql).toContain("program_name");
    expect(footballIdentitySql).toContain("source_program_key");
    expect(footballIdentitySql).not.toContain("DROP TABLE");
    expect(getMigrationJournalTags()).toContain("0028_college_football_program_identity");
    const footballSourcesSql = read("src/db/migrations/0029_college_football_program_sources.sql");
    expect(footballSourcesSql).toContain("college_universe_athletic_program_sources");
    expect(footballSourcesSql).toContain("source_program_key");
    expect(footballSourcesSql).toContain("athletic_program_id");
    expect(footballSourcesSql).not.toContain("DROP TABLE");
    expect(getMigrationJournalTags()).toContain("0029_college_football_program_sources");
    const backfillSql = read("src/db/migrations/0032_authenticated_athlete_link_backfill.sql");
    expect(backfillSql).toContain("backfill_0032_before");
    expect(backfillSql).toContain("backfill_0032_after");
    expect(backfillSql).toContain("INSERT INTO athlete_user_relationships");
    expect(backfillSql).toContain("NOT EXISTS");
    expect(backfillSql).toMatch(/RAISE NOTICE 'backfill_0032_before users=%/);
    expect(backfillSql).not.toContain("DROP TABLE");
    expect(backfillSql).not.toMatch(/DELETE FROM\s+(athletes|users)/i);
    expect(backfillSql).not.toContain("college-football-universe-import");
    expect(backfillSql).not.toContain("INSERT INTO college_universe_athletic_programs");
    expect(backfillSql).not.toContain("INSERT INTO college_universe_athletic_program_sources");
    expect(getMigrationJournalTags()).toContain("0032_authenticated_athlete_link_backfill");
  });

  it("ships Browse All Colleges inside the FitMap shell", () => {
    expect(FITMAP_COLLEGES_PATH).toBe(COLLEGE_UNIVERSE_BROWSE_PATH);
    expect(
      existsSync(path.join(rootDir, "src/app/dashboard/recruiting-fitmap/colleges/page.tsx")),
    ).toBe(true);
    expect(
      existsSync(
        path.join(rootDir, "src/app/dashboard/recruiting-fitmap/colleges/[publicKey]/page.tsx"),
      ),
    ).toBe(true);
    const page = read("src/app/dashboard/recruiting-fitmap/colleges/page.tsx");
    expect(page).toContain("force-dynamic");
    expect(page).toContain("BrowseAllCollegesClient");
    /*
     * The shell nav collapsed to Explore / Shortlist / Compare, so Explore is
     * now the entry point that owns the browse path.
     */
    const shell = read("src/components/fitmap/experience/RecruitingFitMapShell.tsx");
    expect(shell).toContain('label: "Explore"');
    expect(shell).toContain("FITMAP_COLLEGES_PATH");
    const root = read("src/app/dashboard/recruiting-fitmap/page.tsx");
    expect(root).toContain("RecruitingFitMapExploreClient");
  });

  it("Clerk-protects browse APIs and keeps coverage operator-only", () => {
    const middleware = read("src/middleware.ts");
    expect(middleware).toContain('"/api/college-universe/search(.*)"');
    expect(middleware).toContain('"/api/college-universe/institutions(.*)"');
    expect(middleware).toContain("isCollegeUniverseOperatorApi");
    expect(middleware).toContain('"/api/college-universe/coverage(.*)"');

    const search = read("src/app/api/college-universe/search/route.ts");
    expect(search).toContain("requireAuthenticatedIdentity");
    expect(search).toContain("searchCollegesPage");
    expect(search).not.toContain("clerkSubject");

    const coveragePage = read("src/app/dashboard/college-coverage/page.tsx");
    expect(coveragePage).toContain("requireOperatorUiPage");
    expect(ATHLETE_PRODUCT_NAV.map((item) => item.href)).not.toContain(
      "/dashboard/college-coverage",
    );

    const coverageApi = read("src/app/api/college-universe/coverage/route.ts");
    expect(coverageApi).toContain("requireApiOperator");
    expect(coverageApi).toContain("assertOperatorUiEnabled");
    expect(coverageApi).toContain("ownershipErrorResponse");
    expect(coverageApi).not.toContain("requireAuthenticatedIdentity");
    /*
     * Coverage is operator-only by design. A signed-in athlete is
     * existence-hidden (404), which is NORMAL_ATHLETE_OPERATOR_COVERAGE_DENIED
     * PASS — not a product defect. Do not expose this route to athletes.
     */
    const guards = read("src/lib/auth/api-guards.ts");
    expect(guards).toContain('NextResponse.json({ error: "Not found" }, { status: 404 })');
  });

  it("does not mark Recruiting FitMap Live", () => {
    expect(FEATURE_READINESS.fitmap).toBe("guided-demo");
    const limited = read("src/lib/recruiting-board/limited-claim-board.ts");
    expect(limited).toContain("catalog");
    const build = read("src/lib/recruiting-board/build-package.ts");
    expect(build).toContain("resolveCollegeCandidateCatalog");
    expect(read("src/lib/athlete-houze/public-college-catalog.generated.ts")).toContain(
      "PUBLIC_COLLEGE_CATALOG",
    );
  });

  it("keeps Scorecard keys server-only", () => {
    const ingest = read("src/lib/college-universe/ingest.ts");
    expect(ingest).not.toContain("NEXT_PUBLIC_COLLEGE_SCORECARD");
    const scorecard = read("src/lib/fitmap/research/college-scorecard.ts");
    expect(scorecard).toContain("COLLEGE_SCORECARD_API_KEY");
    expect(scorecard).not.toContain("NEXT_PUBLIC_COLLEGE_SCORECARD");
  });
});
