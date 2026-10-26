/**
 * Claim-path boundary regressions: ownership only, no engine/build work.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function read(rel: string): string {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

describe("Save Board claim boundary", () => {
  it("claim core excludes engine, datasets, ranking, and board package loaders", () => {
    const core = read("src/lib/auth/claim-and-save-board.ts");
    expect(core).not.toMatch(
      /recruiting-engine-client|startExternalJob|pollEngineStatus|rankTargets|loadBoardPackage|buildWeeklyPlan/i,
    );
    expect(core).not.toContain("@/lib/privacy/server");
    expect(core).not.toMatch(/from ["']node:fs["']/);
    expect(core).toContain("claimAnonymousAthleteBoard");
    expect(core).toContain("loadSessionIntakeForClaim");
    expect(core).not.toContain("ensureComplimentaryProofSprintCase");
  });

  it("claim API route stays ownership-only", () => {
    const route = read("src/app/api/ownership/claim-save/route.ts");
    expect(route).toContain("claimAndSaveFootballBoard");
    expect(route).not.toMatch(/status:\s*503/);
    expect(route).not.toMatch(
      /from ["']@\/lib\/recruiting-board\/recruiting-engine|getRecruitingEngineServiceUrl/i,
    );
  });

  it("Save Board panel initiates claim via API, not football server action", () => {
    const panel = read("src/components/football/FootballSaveBoardPanel.tsx");
    expect(panel).toContain("/api/ownership/claim-save");
    expect(panel).not.toContain("claimAndSaveFootballBoardAction");
  });

  it("memory consent helper never imports filesystem", () => {
    const consent = read("src/lib/privacy/consent-record-memory.ts");
    expect(consent).not.toMatch(/from ["']node:fs["']/);
    expect(consent).toContain("memory_only");
  });

  it("build initiation remains outside claim route", () => {
    const claimRoute = read("src/app/api/ownership/claim-save/route.ts");
    const buildRoute = read("src/app/api/recruiting-board/build/route.ts");
    expect(claimRoute).not.toContain("createAnonymousAthleteClaim");
    expect(buildRoute).toContain("createAnonymousAthleteClaim");
  });
});
