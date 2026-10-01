/**
 * Acceptance contracts for the public private-beta recruiting conversion.
 *
 * Covers discoverability, the removal of the blocked saving funnel, the manual
 * onboarding CTA, deterministic real-target results, and the honest
 * engine-unavailable fallback.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

import {
  PUBLIC_COLLEGE_OPPORTUNITIES,
  PUBLIC_COLLEGE_CATALOG_CHECKED_AT,
} from "@/lib/athlete-houze/public-college-opportunities";
import {
  PUBLIC_BOARD_COPY,
  PUBLIC_BOARD_DEFAULT_FILTERS,
  buildPublicBoardCards,
  filterPublicBoardOpportunities,
  filtersAreDefault,
  getPublicBoardCatalog,
  resetPublicBoardFilters,
} from "./public-board-view";
import {
  buildPublicPreview,
  PUBLIC_PREVIEW_TARGET_LIMIT,
} from "./public-preview-match";
import {
  MANUAL_BETA_CTA_LABEL,
  MANUAL_BETA_EXPLAINER,
  MANUAL_BETA_HEADLINE,
  MANUAL_BETA_MINOR_NOTICE,
  MANUAL_BETA_PRIVACY_NOTICE,
  buildManualBetaMailtoHref,
} from "./manual-beta-onboarding";
import { buildAuthEntryHref } from "@/lib/auth/safe-redirect";
import {
  PLACEHOLDER_PRIVACY_VERSION,
  PLACEHOLDER_TERMS_VERSION,
  isPrivateOnboardingLegalAllowed,
} from "@/lib/privacy/legal-documents";
import { buildFootballGamePlan } from "@/lib/football-lead-magnet/build-game-plan";

const root = process.cwd();

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

/** A fixed intake that must always produce real college targets in production. */
const DETERMINISTIC_FIXTURE = {
  position: "WR",
  gradYear: "2027",
  currentLevel: "high_school",
  desiredLevels: ["college_d2", "college_fcs"],
  statesRegions: ["TX"],
  countryPreference: "US" as const,
  footballType: "tackle",
  urgency: "medium",
};

describe("public header and homepage discoverability", () => {
  it("public header links Recruiting Board to /recruiting-board", () => {
    const source = read("src/components/athlete-houze/ProductChrome.tsx");
    expect(source).toMatch(
      /href:\s*"\/recruiting-board",\s*label:\s*"Recruiting Board"/,
    );
    // Must not be hidden below the sm breakpoint like the secondary links.
    expect(source).toContain("alwaysVisible");
  });

  it("homepage Recruiting Board CTA points at the public board", () => {
    const stack = read("src/lib/athlete-houze/system-stack.ts");
    expect(stack).toMatch(/name:\s*"Recruiting Board"/);
    expect(stack).not.toContain('href: "/dashboard/recruiting-board"');

    const hero = read("src/components/athlete-houze/ProductHero.tsx");
    expect(hero).toContain('href="/recruiting-board"');
    expect(hero).toContain("Open Recruiting Board");
  });

  it("no visible Recruiter Map copy remains on public surfaces", () => {
    const publicSources = [
      "src/components/athlete-houze/ProductHero.tsx",
      "src/components/athlete-houze/ProductChrome.tsx",
      "src/components/athlete-houze/visual/visual-data.ts",
      "src/components/athlete-houze/visual/LiveSignalFeed.tsx",
      "src/lib/athlete-houze/system-stack.ts",
      "src/lib/athlete-houze/ecosystem-data.ts",
    ];
    for (const rel of publicSources) {
      expect(read(rel), rel).not.toMatch(/Recruiter Map/i);
    }
  });

  it("legacy /dashboard/recruiter-map still redirects to the authenticated board", () => {
    const source = read("src/app/dashboard/recruiter-map/page.tsx");
    expect(source).toContain("redirect(");
    expect(source).toContain("buildRecruiterMapRedirectTarget");
  });
});

describe("public board filters and reset", () => {
  it("filters narrow the catalog and reset restores it", () => {
    const catalog = getPublicBoardCatalog();
    const all = buildPublicBoardCards(PUBLIC_BOARD_DEFAULT_FILTERS);
    expect(all.length).toBe(catalog.length);

    const college = filterPublicBoardOpportunities(catalog, {
      ...PUBLIC_BOARD_DEFAULT_FILTERS,
      level: "college",
    });
    expect(college.length).toBeGreaterThan(0);
    expect(college.length).toBeLessThan(catalog.length);

    const reset = resetPublicBoardFilters();
    expect(filtersAreDefault(reset)).toBe(true);
    expect(buildPublicBoardCards(reset).length).toBe(catalog.length);
  });

  it("exposes materially more college programs than the two legacy entries", () => {
    const college = filterPublicBoardOpportunities(getPublicBoardCatalog(), {
      ...PUBLIC_BOARD_DEFAULT_FILTERS,
      level: "college",
    });
    expect(college.length).toBeGreaterThan(50);

    const names = new Set(college.map((row) => row.organizationName));
    expect(names.size).toBeGreaterThan(50);
    // The legacy pair must no longer be the whole college catalog.
    expect(names.size).toBeGreaterThan(2);
  });

  it("every shipped opportunity has an official https source and a check date", () => {
    for (const row of getPublicBoardCatalog()) {
      expect(row.sourceUrl, row.id).toMatch(/^https:\/\//);
      expect(row.sourceUrl, row.id).not.toMatch(/example\.(com|edu|org)/);
      expect(row.lastVerifiedAt, row.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(row.verificationStatus, row.id).not.toBe("do_not_use");
      expect(row.verificationStatus, row.id).not.toBe("stale");
    }
  });

  it("generated college registry carries no personal contact data", () => {
    const generated = read(
      "src/lib/athlete-houze/public-college-catalog.generated.ts",
    );
    expect(generated).not.toMatch(/@[a-z0-9.-]+\.(com|edu|org|net)/i);
    expect(generated).not.toMatch(/mailto:/i);
    expect(generated).not.toMatch(/\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/);
    expect(generated).not.toMatch(/coach_name|approved_public_recruiting_email/i);
    expect(PUBLIC_COLLEGE_OPPORTUNITIES.length).toBeGreaterThan(50);
    expect(PUBLIC_COLLEGE_CATALOG_CHECKED_AT).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("deterministic public intake preview", () => {
  it("a fixed public intake fixture returns real college targets", () => {
    const result = buildPublicPreview(DETERMINISTIC_FIXTURE);

    expect(result.mode).toBe("preview");
    expect(result.targets.length).toBeGreaterThan(0);
    expect(result.targets.length).toBeLessThanOrEqual(PUBLIC_PREVIEW_TARGET_LIMIT);

    for (const target of result.targets) {
      expect(target.organizationName.length).toBeGreaterThan(0);
      expect(target.sourceUrl).toMatch(/^https:\/\//);
      expect(target.sourceCheckedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      // Every target must explain fit, unknowns, and the next manual action.
      expect(target.whyItMayFit.length).toBeGreaterThan(20);
      expect(target.stillUnknown).toMatch(/Information needed/i);
      expect(target.nextAction.length).toBeGreaterThan(20);
    }
  });

  it("is deterministic — the same intake always produces the same targets", () => {
    const a = buildPublicPreview(DETERMINISTIC_FIXTURE);
    const b = buildPublicPreview(DETERMINISTIC_FIXTURE);
    expect(a.targets.map((t) => t.id)).toEqual(b.targets.map((t) => t.id));
    expect(a.summary).toBe(b.summary);
  });

  it("honours the athlete's own level and state filters", () => {
    const result = buildPublicPreview(DETERMINISTIC_FIXTURE);
    for (const target of result.targets) {
      expect(target.matchedOnLevel || target.matchedOnState).toBe(true);
    }
    expect(result.targets.some((t) => t.matchedOnState)).toBe(true);
  });

  it("returns an honest empty state rather than inventing schools", () => {
    const result = buildPublicPreview({
      ...DETERMINISTIC_FIXTURE,
      desiredLevels: ["semi_pro"],
      statesRegions: ["AK"],
    });
    expect(result.mode).toBe("empty");
    expect(result.targets).toHaveLength(0);
    expect(result.emptyStateMessage).toMatch(/will not invent schools/i);
    expect(result.emptyStateMessage).toMatch(/Revise your answers|Widen your level/i);
    expect(result.emptyRecoveryAction).toMatch(/Revise intake/i);
  });

  it("promises no offers, replies, or guaranteed outcomes", () => {
    const result = buildPublicPreview(DETERMINISTIC_FIXTURE);
    const text = JSON.stringify(result);
    expect(text).not.toMatch(/guaranteed|will get you|promise an offer/i);
  });

  it("the preview endpoint stores nothing and cannot activate private saving", () => {
    const source = read("src/app/api/recruiting-board/public-preview/route.ts");
    expect(source).not.toMatch(/createSession|getOwnershipStore|claimToken/);
    expect(source).not.toMatch(/withDbTimeout|DATABASE_URL/);
    expect(source).not.toMatch(/saveIntakeExtras|persist|upsert|insert\(/i);
    expect(source).toContain("no-store");
  });

  it("engine-unavailable stays an honest, recoverable fallback", () => {
    const plan = buildFootballGamePlan({
      sessionId: "s1",
      status: "failed",
      stage: "queued",
      targets: [],
      intake: DETERMINISTIC_FIXTURE,
      publicError: "Engine unavailable.",
      privateSavingEnabled: false,
    });

    expect(plan.mode).toBe("engine_failed");
    expect(plan.targetPreview).toHaveLength(0);
    expect(plan.emptyStateMessage).toBeTruthy();
    // Recoverable: the athlete is still told what to do next.
    expect(plan.immediateActions.length).toBeGreaterThan(0);
  });
});

describe("blocked saving funnel is absent while the gate is closed", () => {
  it("private saving stays disabled in production by default", () => {
    expect(isPrivateOnboardingLegalAllowed({ NODE_ENV: "production" })).toBe(false);
  });

  it("the game plan drops every saving promise when the gate is closed", () => {
    const plan = buildFootballGamePlan({
      sessionId: "s1",
      status: "completed",
      stage: "done",
      targets: [
        {
          id: "t1",
          organizationName: "Real Program",
          opportunityLevel: "college_d2",
          targetRank: 1,
          verificationStatus: "verified",
          contactPriority: "primary",
        },
      ],
      intake: DETERMINISTIC_FIXTURE,
      privateSavingEnabled: false,
    });

    expect(plan.saveUnlocks).toEqual([]);
    const text = JSON.stringify(plan);
    expect(text).not.toMatch(/saving unlocks/i);
    expect(text).not.toMatch(/Save your board to unlock/i);
    expect(text).not.toMatch(/durable board/i);
    expect(text).not.toContain(PLACEHOLDER_PRIVACY_VERSION);
    expect(text).not.toContain(PLACEHOLDER_TERMS_VERSION);
  });

  it("the result view only mounts the save panel behind the server gate", () => {
    const source = read("src/components/football/FootballGamePlanResultView.tsx");
    expect(source).toContain("allowSaveBoard");
    expect(source).toMatch(
      /allowSaveBoard \?[\s\S]*FootballSaveBoardPanel[\s\S]*\) : \(/,
    );
    expect(source).toContain("Saving unavailable in this beta");
  });

  it("public routes resolve the gate on the server", () => {
    for (const rel of ["src/app/recruiting-board/page.tsx", "src/app/football/page.tsx"]) {
      const source = read(rel);
      expect(source, rel).toContain("isPrivateOnboardingLegalAllowed");
      expect(source, rel).toContain("privateSavingEnabled");
    }
  });

  it("board copy states plainly that signed-out saving stays on this device", () => {
    expect(PUBLIC_BOARD_COPY.savingUnavailable).toMatch(
      /signed-out answers stay on this device only/i,
    );
    expect(PUBLIC_BOARD_COPY.authenticatedPublicBoard).toMatch(/passport/i);
    expect(PUBLIC_BOARD_COPY.sessionOnly).toMatch(/session only/i);
    expect(PUBLIC_BOARD_COPY.manualBeta).not.toMatch(/durable/i);
  });
});

describe("manual beta onboarding conversion", () => {
  it("routes into the same-origin beta account sign-up flow", () => {
    const href = buildManualBetaMailtoHref();
    const expected = buildAuthEntryHref("sign-up", "/football");
    expect(href).toBe(expected);
    expect(href.startsWith("/sign-up")).toBe(true);
    expect(href).not.toMatch(/^mailto:/i);
    expect(MANUAL_BETA_CTA_LABEL).toBe("Create Beta Account");
    expect(MANUAL_BETA_HEADLINE).toMatch(/Private Beta/i);
    expect(MANUAL_BETA_EXPLAINER).toMatch(/Create an account/i);
  });

  it("carries no intake, email address, or private data in the link", () => {
    const href = decodeURIComponent(buildManualBetaMailtoHref());
    expect(href).not.toMatch(/@/);
    expect(href).not.toMatch(/mailto:/i);
    expect(href).not.toMatch(/\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/);
    expect(href).not.toMatch(/gpa\s*[:=]\s*\d/i);
    expect(href).not.toMatch(/hudl|maxpreps/i);
    expect(href).not.toMatch(
      /athleteName|academicGpa|filmLink|profileLink|phone|address/i,
    );
    expect(MANUAL_BETA_PRIVACY_NOTICE).toMatch(/No intake answers/i);
  });

  it("tells minors to involve a parent or guardian", () => {
    expect(MANUAL_BETA_MINOR_NOTICE).toMatch(/parent or legal guardian/i);
  });

  it("the CTA component builds its href from the fixed helper only", () => {
    const source = read(
      "src/components/recruiting-board/public/ManualBetaOnboardingCta.tsx",
    );
    expect(source).toContain("buildManualBetaMailtoHref()");
    // Nothing may be interpolated into the link, and no private field is read.
    expect(source).not.toMatch(/href=\{`/);
    expect(source).not.toMatch(
      /athleteName|academicGpa|filmLink|profileLink|phone|address/i,
    );
  });

  it("is reachable after the football result surface too", () => {
    const source = read("src/components/football/FootballLeadMagnetPage.tsx");
    expect(source).toContain("ManualBetaOnboardingCta");
  });
});

describe("legal and outreach boundaries stay in place", () => {
  it("no automated outreach is introduced by the public flow", () => {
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

  it("placeholder legal versions never reach the public preview output", () => {
    const result = JSON.stringify(buildPublicPreview(DETERMINISTIC_FIXTURE));
    expect(result).not.toContain(PLACEHOLDER_PRIVACY_VERSION);
    expect(result).not.toContain(PLACEHOLDER_TERMS_VERSION);
  });

  it("no legal migration is generated by this change", () => {
    const source = read("src/lib/recruiting-board/public-preview-match.ts");
    expect(source).not.toMatch(/drizzle|migration|CREATE TABLE/i);
  });
});
