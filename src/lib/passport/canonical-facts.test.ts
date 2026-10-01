import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function read(relative: string): string {
  return readFileSync(path.join(process.cwd(), relative), "utf8");
}

/**
 * R6: a passport reported `athlete_profiles.archetype` as the athlete's
 * position and the highest-fit recruiting target as their current school, on a
 * document meant to be read by college coaches.
 */
describe("passport identity facts come from canonical records (R6)", () => {
  const generator = read("src/lib/passport/generate-athlete-passport.ts");

  it("takes primaryPosition from the canonical position code", () => {
    expect(generator).toMatch(/primaryPosition: canonicalPosition/);
    expect(generator).toMatch(/athlete\.positionCode/);
    expect(generator).not.toMatch(/primaryPosition: athleteGraph\.archetype/);
  });

  it("never derives the current school from recruiting targets", () => {
    expect(generator).toMatch(/schoolName: currentSchoolName/);
    expect(generator).not.toMatch(/schoolName: athleteGraph\.targetSchoolNames/);
  });

  it("resolves the current school only from the athlete's team record", () => {
    const resolver = read("src/lib/passport/resolve-current-school.ts");
    expect(resolver).toMatch(/from\(teams\)/);
    expect(resolver).toMatch(/innerJoin\(schools/);
    // No team record means unknown, not a guess.
    expect(resolver).toMatch(/if \(!teamId\) return null;/);
    expect(resolver).not.toMatch(/recruitingTargets/);
  });

  it("keeps target colleges in the recruiting section", () => {
    // The recruiting summary is where a target school is allowed to appear.
    expect(generator).toMatch(/recruitingFitSummary/);
    expect(generator).toMatch(/schoolFit\.output\.topSchool/);
  });
});

describe("passport edit copy matches what generation reads (R6)", () => {
  const workspace = read("src/components/passport/PassportWorkspace.tsx");

  it("does not promise that saved measurements reach the passport", () => {
    /*
     * The generator never reads `athlete_graph_observations`, so height,
     * weight and GPA band must not be advertised as passport inputs.
     */
    expect(workspace).toMatch(/not copied onto the passport/);
    expect(workspace).not.toMatch(
      /— height, weight, GPA band, position\s*$/m,
    );
  });

  it("names the identity fields a regenerated passport does pick up", () => {
    expect(workspace).toMatch(/name, position, class year, state, level and sport/);
    expect(workspace).toMatch(/Stated[\s\S]*strengths and development goals/);
  });
});
