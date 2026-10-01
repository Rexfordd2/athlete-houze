/**
 * Acceptance tests for the public recruiting-board conversion flow.
 *
 * Proves intake → local matcher → ranked results without private persistence,
 * without depending on an external engine, and without fabricating school facts.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

import {
  PUBLIC_COLLEGE_OPPORTUNITIES,
} from "@/lib/athlete-houze/public-college-opportunities";
import {
  PLACEHOLDER_PRIVACY_VERSION,
  PLACEHOLDER_TERMS_VERSION,
  isPrivateOnboardingLegalAllowed,
} from "@/lib/privacy/legal-documents";
import { buildManualBetaMailtoHref } from "./manual-beta-onboarding";
import { buildAuthEntryHref } from "@/lib/auth/safe-redirect";
import {
  buildPublicPreview,
  PUBLIC_PREVIEW_SCORE_WEIGHTS,
  PUBLIC_PREVIEW_TARGET_LIMIT,
} from "./public-preview-match";
import { PUBLIC_BOARD_COPY } from "./public-board-view";

const root = process.cwd();

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

const FIXTURE = {
  position: "WR",
  gradYear: "2027",
  currentLevel: "high_school",
  desiredLevels: ["college_d2", "college_fcs"],
  statesRegions: ["TX"],
  footballType: "tackle",
} as const;

const catalogIds = new Set(PUBLIC_COLLEGE_OPPORTUNITIES.map((row) => row.id));

describe("public conversion flow · matcher acceptance", () => {
  it("1. representative five-step intake produces non-zero ranked results", () => {
    const result = buildPublicPreview(FIXTURE);
    expect(result.mode).toBe("preview");
    expect(result.targets.length).toBeGreaterThan(0);
    expect(result.diagnostics.programsEntering).toBe(
      PUBLIC_COLLEGE_OPPORTUNITIES.length,
    );
    expect(result.diagnostics.survivingHardFilters).toBeGreaterThan(0);
    expect(result.diagnostics.receivingScores).toBe(
      result.diagnostics.survivingHardFilters,
    );
    expect(result.diagnostics.displayed).toBe(result.targets.length);
    expect(result.targets.length).toBeLessThanOrEqual(PUBLIC_PREVIEW_TARGET_LIMIT);
  });

  it("2. identical inputs produce identical rankings", () => {
    const a = buildPublicPreview(FIXTURE);
    const b = buildPublicPreview(FIXTURE);
    expect(a.targets.map((t) => t.id)).toEqual(b.targets.map((t) => t.id));
    expect(a.targets.map((t) => t.fitScore)).toEqual(
      b.targets.map((t) => t.fitScore),
    );
    expect(a.summary).toBe(b.summary);
  });

  it("3. changing a meaningful input changes scores or order", () => {
    const tx = buildPublicPreview(FIXTURE);
    const ca = buildPublicPreview({ ...FIXTURE, statesRegions: ["CA"] });
    expect(tx.targets.map((t) => t.id)).not.toEqual(ca.targets.map((t) => t.id));
    // At least one displayed score or top school should differ.
    const txTop = tx.targets[0];
    const caTop = ca.targets[0];
    expect(
      txTop.id !== caTop.id || txTop.fitScore !== caTop.fitScore,
    ).toBe(true);
  });

  it("4. all displayed programs originate from the validated catalog", () => {
    const result = buildPublicPreview(FIXTURE);
    for (const target of result.targets) {
      expect(catalogIds.has(target.id), target.id).toBe(true);
      expect(target.sourceUrl).toMatch(/^https:\/\//);
    }
  });

  it("5. unknown data produces Information needed, not fabricated claims", () => {
    const result = buildPublicPreview(FIXTURE);
    const text = JSON.stringify(result);
    expect(text).not.toMatch(/Perfect fit|Guaranteed opportunity|Coach is interested|Scholarship available/i);
    for (const target of result.targets) {
      expect(target.stillUnknown).toMatch(/Information needed/i);
      expect(target.whyItMayFit.length).toBeGreaterThan(20);
      expect(target.fitTierLabel.length).toBeGreaterThan(0);
      expect(target.fitScore).toBeGreaterThanOrEqual(0);
      expect(target.fitScore).toBeLessThanOrEqual(100);
    }
  });

  it("6. unavailable optional engine is irrelevant — local matcher still ranks", () => {
    // Pure function: no engine import, no network. Catalog alone is enough.
    const source = read("src/lib/recruiting-board/public-preview-match.ts");
    expect(source).not.toMatch(/syncExternalEngine|recruiting-engine-adapter|fetch\(/);
    const result = buildPublicPreview(FIXTURE);
    expect(result.mode).toBe("preview");
    expect(result.targets.length).toBeGreaterThan(0);
  });

  it("7. flow does not end on Engine unavailable when catalog loads", () => {
    const result = buildPublicPreview(FIXTURE);
    expect(JSON.stringify(result)).not.toMatch(/Engine unavailable/i);
    expect(result.mode).toBe("preview");
    const page = read(
      "src/components/recruiting-board/public/PublicRecruitingBoardPage.tsx",
    );
    // Public conversion uses the preview override — not the engine build path.
    expect(page).toContain("onSubmitOverride={submitPublicPreview}");
    expect(page).toContain("/api/recruiting-board/public-preview");
  });

  it("8. empty results explain restrictive filters and provide recovery", () => {
    const result = buildPublicPreview({
      ...FIXTURE,
      desiredLevels: ["semi_pro"],
      statesRegions: ["AK"],
      footballType: "flag",
    });
    expect(result.mode).toBe("empty");
    expect(result.targets).toHaveLength(0);
    expect(result.emptyStateMessage).toMatch(/Restrictive filters applied/i);
    expect(result.emptyRecoveryAction).toMatch(/Revise intake/i);
  });

  it("9. reset language and controls exist on explore and result surfaces", () => {
    const page = read(
      "src/components/recruiting-board/public/PublicRecruitingBoardPage.tsx",
    );
    expect(page).toContain("Reset filters");
    expect(page).toContain("Reset to public board");
    const results = read(
      "src/components/recruiting-board/public/PublicPreviewResultView.tsx",
    );
    expect(results).toContain("Reset filters");
  });

  it("10. revising intake is wired to recalculate (returns to intake phase)", () => {
    const page = read(
      "src/components/recruiting-board/public/PublicRecruitingBoardPage.tsx",
    );
    expect(page).toContain("Revise intake answers");
    expect(page).toContain("onReviseIntake={startIntake}");
    const results = read(
      "src/components/recruiting-board/public/PublicPreviewResultView.tsx",
    );
    expect(results).toContain("onReviseIntake");
  });

  it("11. no private-saving API or database mutation occurs on preview route", () => {
    const route = read("src/app/api/recruiting-board/public-preview/route.ts");
    expect(route).not.toMatch(/createSession|getOwnershipStore|claimToken/);
    expect(route).not.toMatch(/withDbTimeout|DATABASE_URL/);
    expect(route).not.toMatch(/saveIntakeExtras|persist|upsert|insert\(/i);
    expect(route).toContain("no-store");
  });

  it("12. intake values are not placed in durable browser storage on public board", () => {
    const page = read(
      "src/components/recruiting-board/public/PublicRecruitingBoardPage.tsx",
    );
    // Strip comments so prose about storage policy does not trip the assertion.
    const code = page
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    expect(code).not.toMatch(/\blocalStorage\b|\bsessionStorage\b/);
    expect(code).not.toContain("writeAnonymousFootballSessionId");
    expect(code).not.toContain("readAnonymousFootballSessionId");
  });

  it("13. placeholder legal versions are absent from the public flow", () => {
    const result = JSON.stringify(buildPublicPreview(FIXTURE));
    expect(result).not.toContain(PLACEHOLDER_PRIVACY_VERSION);
    expect(result).not.toContain(PLACEHOLDER_TERMS_VERSION);
    expect(PUBLIC_BOARD_COPY.sessionOnly).not.toContain(PLACEHOLDER_PRIVACY_VERSION);
  });

  it("14. manual conversion CTA resolves to a valid destination", () => {
    const href = buildManualBetaMailtoHref();
    expect(href).toBe(buildAuthEntryHref("sign-up", "/football"));
    expect(href.startsWith("/sign-up")).toBe(true);
    expect(href).not.toMatch(/^mailto:/i);
  });

  it("15. no automated outreach becomes enabled", () => {
    for (const rel of [
      "src/app/api/recruiting-board/public-preview/route.ts",
      "src/lib/recruiting-board/public-preview-match.ts",
      "src/components/recruiting-board/public/PublicRecruitingBoardPage.tsx",
    ]) {
      const source = read(rel);
      expect(source, rel).not.toMatch(/sendMail|nodemailer|sendgrid|twilio|smtp/i);
      expect(source, rel).not.toMatch(/sendEmail|sendSms/i);
    }
  });

  it("16. private-saving and legal feature flags remain disabled by default", () => {
    expect(isPrivateOnboardingLegalAllowed({ NODE_ENV: "production" })).toBe(false);
  });

  it("hard level filters exclude non-selected competition levels", () => {
    const result = buildPublicPreview(FIXTURE);
    for (const target of result.targets) {
      expect(target.matchedOnLevel).toBe(true);
      expect(target.divisionLabel).toMatch(/Division II|FCS/);
      expect(target.divisionLabel).not.toMatch(/FBS/);
    }
  });

  it("documents score weights and uses the name tie-breaker", () => {
    expect(PUBLIC_PREVIEW_SCORE_WEIGHTS.stateMatch).toBe(40);
    const source = read("src/lib/recruiting-board/public-preview-match.ts");
    expect(source).toContain("localeCompare");
    expect(source).toMatch(/Tie-breaker/i);
  });

  it("middleware allows signed-out public-preview requests", () => {
    const middleware = read("src/middleware.ts");
    expect(middleware).toContain('"/api/recruiting-board/public-preview"');
  });
});
