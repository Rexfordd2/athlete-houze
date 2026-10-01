import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  FOOTBALL_IDENTITY_INTRO,
  FOOTBALL_IDENTITY_QUESTION_PROMPT,
  FOOTBALL_IDENTITY_SCALE,
} from "./types";

function read(rel: string) {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

describe("football identity UI contract", () => {
  it("asks about actual game responsibility and explains 0–5 without scouting language", () => {
    expect(FOOTBALL_IDENTITY_QUESTION_PROMPT).toBe(
      "How much has this been part of your actual game responsibility?",
    );
    expect(FOOTBALL_IDENTITY_SCALE[0].label).toContain("Unknown");
    expect(FOOTBALL_IDENTITY_INTRO).toContain("not talent, ability, or a scouting grade");
    expect(FOOTBALL_IDENTITY_INTRO.toLowerCase()).not.toContain("how good are you");

    const ui = read("src/components/fitmap/experience/FootballIdentityClient.tsx");
    expect(ui).toContain("FOOTBALL_IDENTITY_QUESTION_PROMPT");
    expect(ui).toContain("FOOTBALL_IDENTITY_SCALE");
    expect(ui).toContain('data-identity-layout="desktop-matrix"');
    expect(ui).toContain('data-identity-layout="mobile-cards"');
    expect(ui).toContain("hidden md:block");
    expect(ui).toContain("md:hidden");
    expect(ui).toContain('role="radiogroup"');
    expect(ui).toContain("min-h-11");
    expect(ui).not.toMatch(/how good are you/i);
    expect(ui).not.toContain("How good are you?");
    expect(ui.toLowerCase()).toContain("not a scouting grade");
    expect(ui).toContain("Primary position");
    expect(ui).toContain("Secondary position");
  });

  it("ships an owned session API and FitMap identity route", () => {
    const route = read(
      "src/app/api/recruiting-board/[sessionId]/fitmap/football-identity/route.ts",
    );
    expect(route).toContain("requireApiOwnedSession");
    expect(route).toContain("assertRecruitingBoardAthleteMutationsAllowed");
    expect(route).not.toContain("evaluateFitMapForBoardV2");

    const page = read("src/app/dashboard/recruiting-fitmap/identity/page.tsx");
    expect(page).toContain("FootballIdentityClient");
    expect(page).toContain("force-dynamic");

    const shell = read("src/components/fitmap/experience/RecruitingFitMapShell.tsx");
    expect(shell).toContain("FITMAP_IDENTITY_PATH");
    expect(shell).toContain('label: "Identity"');
  });
});
