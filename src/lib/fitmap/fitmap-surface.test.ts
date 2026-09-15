import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ATHLETE_PRODUCT_NAV,
  FITMAP_LEGACY_PATH,
  FITMAP_PATH,
  RECRUITER_MAP_LEGACY_PATH,
  RECRUITING_FITMAP_PATH,
  athleteNavHref,
  buildFitMapAliasTarget,
  buildRecruiterMapRedirectTarget,
} from "@/lib/athlete-houze/athlete-nav";
import { FEATURE_READINESS } from "@/lib/athlete-houze/readiness-labels";
import { SYSTEM_MODULES } from "@/lib/athlete-houze/system-stack";
import { containsBannedClaim } from "@/lib/athlete-houze/safety";

const rootDir = process.cwd();

function read(rel: string) {
  return readFileSync(path.join(rootDir, rel), "utf8");
}

describe("FitMap surface contracts", () => {
  it("ships an authenticated dashboard route that does not revive Recruiter Map", () => {
    expect(FITMAP_PATH).toBe(RECRUITING_FITMAP_PATH);
    expect(FITMAP_LEGACY_PATH).toBe("/dashboard/fitmap");
    expect(existsSync(path.join(rootDir, "src/app/dashboard/recruiting-fitmap/page.tsx"))).toBe(
      true,
    );
    expect(existsSync(path.join(rootDir, "src/app/dashboard/recruiting-fitmap/compare/page.tsx"))).toBe(
      true,
    );
    expect(existsSync(path.join(rootDir, "src/app/dashboard/recruiting-fitmap/shortlist/page.tsx"))).toBe(
      true,
    );
    expect(existsSync(path.join(rootDir, "src/app/dashboard/recruiting-fitmap/colleges/page.tsx"))).toBe(
      true,
    );
    expect(
      existsSync(
        path.join(rootDir, "src/app/dashboard/recruiting-fitmap/programs/[programId]/page.tsx"),
      ),
    ).toBe(true);
    /*
     * FitMap now opens on the program search. The promotional hub keeps a
     * stable nested URL instead of being the landing surface.
     */
    const page = read("src/app/dashboard/recruiting-fitmap/page.tsx");
    expect(page).toContain("force-dynamic");
    expect(page).toContain("RecruitingFitMapExploreClient");
    expect(page).not.toContain("RecruiterMapValueExperience");
    expect(page).not.toContain("DEMO_RECRUITER_TARGETS");

    expect(
      existsSync(path.join(rootDir, "src/app/dashboard/recruiting-fitmap/overview/page.tsx")),
    ).toBe(true);
    const overview = read("src/app/dashboard/recruiting-fitmap/overview/page.tsx");
    expect(overview).toContain("RecruitingFitMapHubClient");

    const legacy = read("src/app/dashboard/fitmap/page.tsx");
    expect(legacy).toContain("buildFitMapAliasTarget");
    expect(legacy).toContain("redirect(");
    expect(buildFitMapAliasTarget({ session: "abc" })).toBe(
      "/dashboard/recruiting-fitmap?session=abc",
    );

    const ui = read("src/components/fitmap/FitMapPage.tsx");
    expect(ui).toContain("CollegeFitShortlist");
    expect(ui).toContain("FitMapDecisionList");
    expect(ui).toContain("FitMapFactorPanel");
    expect(ui).toContain("CompareTopSchools");
    expect(ui).toContain("buildFitMapView");
    expect(ui).not.toContain("North Valley");
    expect(ui).not.toContain("Recruiter Map");
    expect(containsBannedClaim(ui)).toBe(false);
  });

  it("adds an owned FitMap decision API without a second fit_score table", () => {
    expect(existsSync(path.join(rootDir, "src/app/api/recruiting-board/[sessionId]/fitmap/route.ts"))).toBe(
      true,
    );
    const route = read("src/app/api/recruiting-board/[sessionId]/fitmap/route.ts");
    expect(route).toContain("requireApiOwnedSession");
    expect(route).toContain("assertRecruitingBoardAthleteMutationsAllowed");
    expect(route).toContain("upsertFitMapDecisionForBoard");
    expect(route).not.toContain("fit_score");
    expect(route).not.toContain("Recruiter Map");

    const sql = read("src/db/migrations/0021_recruiting_fitmap.sql");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS \"recruiting_fitmap_decisions\"");
    expect(sql).toMatch(/Do not run on production without review/);
    expect(sql).not.toContain("DROP TABLE");
    expect(sql).not.toContain("fit_score");

    const journal = read("src/db/migrations/meta/_journal.json");
    expect(journal).toContain("0021_recruiting_fitmap");
    expect(journal).toContain("0022_recruiting_fitmap_foundation");
    expect(journal).toContain("0023_recruiting_fitmap_research");
    expect(journal).toContain("0024_recruiting_fitmap_family");
    expect(journal).toContain("0025_college_universe");
    expect(journal).toContain("0026_college_universe_coverage");
  });

  it("adds versioned FitMap foundation tables without a fit_score or letter grade", () => {
    const sql = read("src/db/migrations/0022_recruiting_fitmap_foundation.sql");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS \"recruiting_fitmap_program_profiles\"");
    expect(sql).toContain("recruiting_fitmap_program_seasons");
    expect(sql).toContain("recruiting_fitmap_staff_tenures");
    expect(sql).toContain("recruiting_fitmap_system_evidence");
    expect(sql).toContain("recruiting_fitmap_preference_sets");
    expect(sql).toContain("recruiting_fitmap_shortlist_entries");
    expect(sql).toContain("recruiting_fitmap_evaluation_snapshots");
    expect(sql).toContain("guardian_approval_state");
    expect(sql).not.toContain("fit_score");
    expect(sql).not.toContain("DROP TABLE");
    expect(sql).toMatch(/Do not run on production without review/);

    const schema = read("src/db/schema/fitmap.ts");
    expect(schema).toContain("recruitingFitmapProgramProfiles");
    expect(schema).toContain("references(() => schools.id");
    expect(schema).toContain("references(() => athletes.id");
    expect(schema).not.toContain("fitScore");

    const evalRoute = read(
      "src/app/api/recruiting-board/[sessionId]/fitmap/evaluations/route.ts",
    );
    expect(evalRoute).toContain("requireApiOwnedSession");
    expect(evalRoute).toContain("evaluateFitMapForBoard");
    expect(evalRoute).toContain("persistFitMapSnapshots");
    expect(evalRoute).not.toContain("scoutingGrade");
  });

  it("preserves the Recruiter Map bookmark redirect to Recruiting Board", () => {
    expect(RECRUITER_MAP_LEGACY_PATH).toBe("/dashboard/recruiter-map");
    expect(buildRecruiterMapRedirectTarget({ session: "abc" })).toBe(
      "/dashboard/recruiting-board?session=abc",
    );
    const redirectPage = read("src/app/dashboard/recruiter-map/page.tsx");
    expect(redirectPage).toContain("buildRecruiterMapRedirectTarget");
    expect(redirectPage).toContain("redirect(");
    expect(redirectPage).not.toContain("FitMapPage");
  });

  it("lists FitMap in athlete nav as live_beta and session-aware", () => {
    const item = ATHLETE_PRODUCT_NAV.find((entry) => entry.id === "fitmap");
    expect(item?.label).toBe("Recruiting FitMap");
    expect(item?.href).toBe(FITMAP_PATH);
    expect(item?.status).toBe("live_beta");
    expect(item?.sessionAware).toBe(true);
    expect(athleteNavHref(item!, SESSION_PLACEHOLDER)).toContain(
      `session=${SESSION_PLACEHOLDER}`,
    );
    expect(ATHLETE_PRODUCT_NAV.map((entry) => entry.label)).not.toContain(
      "Recruiter Map",
    );
  });

  it("Clerk-protects /dashboard/fitmap without changing engine contracts", () => {
    const middleware = read("src/middleware.ts");
    expect(middleware).toContain('"/dashboard/fitmap"');
    expect(middleware).toContain('"/dashboard/recruiting-fitmap(.*)"');
    expect(middleware).not.toContain('"/dashboard/fitmap(.*)"');
    expect(middleware).toContain('"/api/recruiting-board/:sessionId/fitmap(.*)"');
    expect(middleware).not.toContain(
      '"/api/recruiting-board/:sessionId/fitmap/research"',
    );
    const lib = read("src/lib/fitmap/build-fitmap-view.ts");
    expect(lib).toContain("buildCollegeFitShortlist");
    expect(lib).not.toMatch(/run\.py|football-contact-engine ranking|matching/);
  });

  it("adds an operator research review surface without athlete nav or live scrapes", () => {
    expect(existsSync(path.join(rootDir, "src/app/dashboard/fitmap-research/page.tsx"))).toBe(
      true,
    );
    const page = read("src/app/dashboard/fitmap-research/page.tsx");
    expect(page).toContain("requireOperatorUiPage");
    expect(page).toContain("FitMapResearchReview");
    expect(ATHLETE_PRODUCT_NAV.map((entry) => entry.href)).not.toContain(
      "/dashboard/fitmap-research",
    );

    const sql = read("src/db/migrations/0023_recruiting_fitmap_research.sql");
    expect(sql).toContain("recruiting_fitmap_research_sources");
    expect(sql).toContain("recruiting_fitmap_research_facts");
    expect(sql).toContain("recruiting_fitmap_staff_change_events");
    expect(sql).toContain("recruiting_fitmap_verification_queue");
    expect(sql).not.toContain("fit_score");
    expect(sql).not.toContain("DROP TABLE");

    const scorecard = read("src/lib/fitmap/research/college-scorecard.ts");
    expect(scorecard).toContain("server-only");
    expect(scorecard).toContain("COLLEGE_SCORECARD_API_KEY");
    expect(scorecard).not.toContain("NEXT_PUBLIC_COLLEGE_SCORECARD");

    const official = read("src/lib/fitmap/research/curated-providers.ts");
    expect(official).not.toMatch(/fetch\(/);

    const api = read("src/app/api/fitmap/research/route.ts");
    expect(api).toContain("requireApiOperator");
    expect(api).toContain("assertOperatorUiEnabled");
    expect(api).not.toContain("requireApiOwnedSession");

    const middleware = read("src/middleware.ts");
    expect(middleware).toContain("/api/fitmap/research(.*)");
    expect(middleware).toContain("isFitMapResearchOperatorApi");
  });

  it("keeps the desktop intro in a growing column beside an auto-width section nav", () => {
    const shell = read("src/components/fitmap/experience/RecruitingFitMapShell.tsx");
    expect(shell).toContain("data-fitmap-header");
    expect(shell).toContain("data-fitmap-intro");
    expect(shell).toContain("data-fitmap-subnav-item");
    expect(shell).toContain("flex flex-col gap-3");
    expect(shell).toContain("lg:flex-row");
    expect(shell).toContain("lg:gap-6");
    expect(shell).toContain('className="min-w-0 flex-1"');
    expect(shell).toContain(
      'className="flex w-full gap-1 overflow-x-auto rounded-sm border border-white/10 bg-black/25 p-1 lg:w-auto lg:max-w-none lg:shrink-0"',
    );
    expect(shell).not.toContain("w-full max-w-full shrink-0");
  });

  it("registers Recruiting FitMap as Guided/Beta until persistence ownership is proven", () => {
    expect(FEATURE_READINESS.fitmap).toBe("guided-demo");
    expect(SYSTEM_MODULES.some((module) => module.id === "fitmap")).toBe(true);
    const fitmap = SYSTEM_MODULES.find((module) => module.id === "fitmap");
    expect(fitmap?.name).toBe("Recruiting FitMap");
    expect(fitmap?.href).toBe(FITMAP_PATH);
    expect(fitmap?.availability).toBe("mock");
  });
});

const SESSION_PLACEHOLDER = "22222222-2222-4222-8222-222222222222";
