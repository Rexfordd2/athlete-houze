/**
 * Source-contract tests for the public Recruiting Board page
 * (no React Testing Library in this repo).
 */
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

describe("public Recruiting Board contracts", () => {
  it("/recruiting-board renders the public page (not a redirect)", () => {
    const pagePath = path.join(root, "src/app/recruiting-board/page.tsx");
    expect(existsSync(pagePath)).toBe(true);
    const source = read("src/app/recruiting-board/page.tsx");
    expect(source).toContain("PublicRecruitingBoardPage");
    expect(source).toContain("force-dynamic");
    expect(source).not.toContain("redirect(");
    expect(source).not.toContain("buildRecruitingBoardAliasTarget");
  });

  it("explains the board, exposes reset and labeled controls", () => {
    const source = read(
      "src/components/recruiting-board/public/PublicRecruitingBoardPage.tsx",
    );
    expect(source).toContain("PUBLIC_BOARD_COPY");
    expect(source).toContain("Reset filters");
    expect(source).toContain('aria-pressed');
    expect(source).toContain("focus-visible:ring");
    expect(source).toContain("PUBLIC_BOARD_DATA_LABEL");
    expect(source).toContain("Start progressive intake");
    expect(source).toContain("Manual beta pathway");
  });

  it("renders loading, empty, and failure branches with a way forward", () => {
    const source = read(
      "src/components/recruiting-board/public/PublicRecruitingBoardPage.tsx",
    );
    expect(source).toMatch(/Loading your recruiting preview|Loading Recruiting Board/i);
    expect(source).toMatch(/No public-source opportunities match/i);
    expect(source).toMatch(/Could not load preview/i);
    expect(source).toMatch(/Retry progressive intake|Browse public opportunities/i);
    expect(source).toContain("buildsUnavailableMessage");
  });

  it("contains no mailto/sms/tel and links only to real routes", () => {
    const source = read(
      "src/components/recruiting-board/public/PublicRecruitingBoardPage.tsx",
    );
    expect(source).not.toMatch(/mailto:|sms:|tel:/i);
    expect(source).toContain('href="/sign-in"');
    expect(source).toContain("RECRUITING_BOARD_START_PATH");
    expect(source).toContain("buildRecruitingBoardAliasTarget");
    expect(source).toContain("RecruitingIntakeForm");
    expect(source).toContain("FootballGamePlanResultView");
    expect(source).toContain("useFootballGamePlan");
  });

  it("authenticated board exposes a real Reset filters control", () => {
    const source = read(
      "src/components/recruiting-board/RecruitingBoardPage.tsx",
    );
    expect(source).toContain("Reset filters");
    expect(source).toContain("onResetFilters");
  });

  it("dashboard overview ends with a Recruiting Board CTA", () => {
    const source = read(
      "src/components/athlete-houze/AthleteOverviewHome.tsx",
    );
    expect(source).toContain('href="/dashboard/recruiting-board"');
    expect(source).toContain("Recruiting Board");
  });
});
