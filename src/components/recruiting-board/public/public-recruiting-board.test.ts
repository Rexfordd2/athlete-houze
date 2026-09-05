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

/** Source with comments removed, so assertions only see shippable copy. */
function readRendered(rel: string): string {
  return read(rel)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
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
    expect(source).toContain("ManualBetaOnboardingCta");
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

  it("keeps contact links out of the board itself and wires the real surfaces", () => {
    const source = read(
      "src/components/recruiting-board/public/PublicRecruitingBoardPage.tsx",
    );
    // The only contact affordance lives in the dedicated manual-onboarding CTA.
    expect(source).not.toMatch(/mailto:|sms:|tel:/i);
    expect(source).toContain("RecruitingIntakeForm");
    expect(source).toContain("PublicPreviewResultView");
    expect(source).toContain("onSubmitOverride={submitPublicPreview}");
    // Engine game-plan path is gated behind privateSavingEnabled only.
    expect(source).toContain("privateSavingEnabled && legacyPlan");
  });

  it("does not promise a durable or account-saved board while saving is gated off", () => {
    const source = readRendered(
      "src/components/recruiting-board/public/PublicRecruitingBoardPage.tsx",
    );
    expect(source).not.toMatch(/durable board/i);
    expect(source).not.toMatch(/Sign in to save|Create account to save/i);
    expect(source).not.toMatch(/Save board & continue/i);
    expect(source).toContain("savingUnavailable");
    // The save funnel is decided on the server, not hidden with CSS.
    expect(source).toContain("privateSavingEnabled");
    expect(source).not.toMatch(/hidden.*FootballSaveBoardPanel/i);
  });

  it("resolves the private-saving gate server-side on the route", () => {
    const source = read("src/app/recruiting-board/page.tsx");
    expect(source).toContain("isPrivateOnboardingLegalAllowed");
    expect(source).toContain("privateSavingEnabled");
  });

  it("reaches the manual beta CTA from board, intake and result phases", () => {
    const source = read(
      "src/components/recruiting-board/public/PublicRecruitingBoardPage.tsx",
    );
    for (const context of ["public-board", "intake", "result"]) {
      expect(source).toContain(`context="${context}"`);
    }
  });

  it("authenticated board exposes a real Reset filters control", () => {
    const source = read(
      "src/components/recruiting-board/RecruitingBoardPage.tsx",
    );
    expect(source).toContain("Reset filters");
    expect(source).toContain("onResetFilters");
  });

  it("dashboard Home ends with Recruiting FitMap shortcuts", () => {
    const source = read(
      "src/components/athlete-houze/AthleteOverviewHome.tsx",
    );
    expect(source).toContain("RECRUITING_FITMAP_PATH");
    expect(source).toContain("Recruiting FitMap");
    expect(source).not.toContain("Recruiting Board");
  });
});
