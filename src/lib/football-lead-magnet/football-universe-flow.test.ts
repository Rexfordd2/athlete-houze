import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { footballProgramMatchesLevelFilters } from "@/lib/college-universe/search";
import type { CollegeAthleticProgramRecord } from "@/lib/college-universe/types";

function program(
  governingBody: CollegeAthleticProgramRecord["governingBody"],
  division: string | null,
  subdivision: string | null = null,
): CollegeAthleticProgramRecord {
  return {
    governingBody,
    division,
    subdivision,
    sport: "football",
  } as CollegeAthleticProgramRecord;
}

describe("football universe navigation", () => {
  it("maps intake level keys to canonical football classifications", () => {
    expect(
      footballProgramMatchesLevelFilters(program("ncaa", "I", "FBS"), ["college_fbs"]),
    ).toBe(true);
    expect(
      footballProgramMatchesLevelFilters(program("ncaa", "I", "FCS"), ["college_fbs"]),
    ).toBe(false);
    expect(
      footballProgramMatchesLevelFilters(program("ncaa", "III"), ["college_d3"]),
    ).toBe(true);
    expect(footballProgramMatchesLevelFilters(program("naia", null), ["naia"])).toBe(true);
    expect(footballProgramMatchesLevelFilters(program("njcaa", null), ["juco"])).toBe(true);
    expect(footballProgramMatchesLevelFilters(program("cccaa", null), ["cccaa"])).toBe(true);
  });

  it("gives a newly built session precedence over an older URL session", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/components/football/FootballLeadMagnetPage.tsx"),
      "utf8",
    );
    expect(source).toContain(
      "builtSessionId || (forceIntake ? null : querySession || anonSessionId)",
    );
    expect(source).toContain("clearAnonymousFootballSessionId()");
    expect(source).toContain('nextUrl.searchParams.delete("session")');
    expect(source).toContain("window.history.replaceState(");
    expect(source).toContain("onStartNewIntake={startNewIntake}");
  });

  it("connects Best 25 to filtered and complete program-directory views", () => {
    const result = readFileSync(
      path.join(process.cwd(), "src/components/football/FootballGamePlanResultView.tsx"),
      "utf8",
    );
    const browse = readFileSync(
      path.join(process.cwd(), "src/components/fitmap/experience/BrowseAllCollegesClient.tsx"),
      "utf8",
    );
    const route = readFileSync(
      path.join(process.cwd(), "src/app/api/college-universe/search/route.ts"),
      "utf8",
    );
    expect(result).toContain("Explore all matching programs");
    expect(result).toContain("Browse the saved football directory");
    expect(result).toContain('params.set("states", states.join(","))');
    expect(result).toContain('params.set("levels", levels.join(","))');
    expect(browse).toContain("Applied from your intake");
    expect(browse).toContain(
      'searchParamsForRequest.set("states", statesParam.trim().toUpperCase())',
    );
    expect(browse).toContain(
      'searchParamsForRequest.set("levels", levelsParam.trim())',
    );
    expect(route).toContain('states: readList(url.searchParams.get("states"))');
    expect(route).toContain('levels: readList(url.searchParams.get("levels"))');
  });
});
