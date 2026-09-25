/**
 * Session NILRoster Portfolio Preview — deterministic acceptance tests.
 */
import { describe, expect, it, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

import { PUBLIC_COLLEGE_OPPORTUNITIES } from "@/lib/athlete-houze/public-college-opportunities";
import { readGuardianAccountFlags } from "@/lib/guardian-account/feature-flags";
import { isPrivateOnboardingLegalAllowed } from "@/lib/privacy/legal-documents";
import { buildManualBetaMailtoHref } from "@/lib/recruiting-board/manual-beta-onboarding";
import { PUBLIC_PREVIEW_TARGET_LIMIT } from "@/lib/recruiting-board/public-preview-match";

import {
  DOCUMENTED_INTAKE_FIXTURE,
  PORTFOLIO_NOTICES,
  PORTFOLIO_PRODUCT_LABEL,
  SESSION_STORE_PERSISTENCE_POLICY,
  UNCONNECTED_INTEGRATIONS,
  __resetSessionAthleteForTests,
  buildPortfolioPreview,
  buildSessionSnapshot,
  clearSessionAthlete,
  commitSessionIntake,
  getSessionSnapshot,
  resolveEvidenceIds,
  sourceLabelForEvidence,
} from "./index";

const root = process.cwd();

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

const PORTFOLIO_APP_FILES = [
  "src/lib/session-athlete/portfolio-preview.ts",
  "src/components/session-athlete/PortfolioPreviewPage.tsx",
  "src/app/portfolio-preview/page.tsx",
] as const;

beforeEach(() => {
  __resetSessionAthleteForTests();
});

describe("session NILRoster portfolio preview", () => {
  it("1. portfolio consumes the existing session athlete snapshot", () => {
    const snap = commitSessionIntake(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-09T00:00:00.000Z",
    });
    const portfolio = buildPortfolioPreview(getSessionSnapshot());
    expect(portfolio.snapshotId).toBe(snap.snapshotId);
    expect(portfolio.hasSessionAthlete).toBe(true);
    const page = read("src/components/session-athlete/PortfolioPreviewPage.tsx");
    expect(page).toContain("useSessionAthlete");
    expect(page).toContain("buildPortfolioPreview");
  });

  it("2. does not create a second intake or athlete store", () => {
    const page = read("src/components/session-athlete/PortfolioPreviewPage.tsx");
    expect(page).toContain("useSessionAthlete");
    expect(page).not.toMatch(/useState\(\{[\s\S]*position/);
    expect(page).not.toMatch(/createSession|new Map\(|IndexedDB/);
    expect(page).not.toContain("RecruitingIntakeForm");
    const lib = read("src/lib/session-athlete/portfolio-preview.ts");
    expect(lib).toContain("SessionAthleteSnapshot");
    expect(lib).not.toMatch(/buildPublicPreview\(/);
  });

  it("3. documented fixture hard-filters TX matches and displays at most 25", () => {
    const snap = buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-09T00:00:00.000Z",
    });
    const portfolio = buildPortfolioPreview(snap);
    expect(PUBLIC_COLLEGE_OPPORTUNITIES.length).toBe(170);
    expect(snap.matching?.totalMatches).toBeGreaterThan(0);
    expect(snap.matching?.targets.length).toBe(
      Math.min(PUBLIC_PREVIEW_TARGET_LIMIT, snap.matching?.totalMatches ?? 0),
    );
    expect(portfolio.recruitingSummary.numberScored).toBe(snap.matching?.totalMatches);
    expect(portfolio.recruitingSummary.numberDisplayed).toBe(snap.matching?.targets.length);
    expect(portfolio.recruitingSummary.numberDisplayed).toBeLessThanOrEqual(
      PUBLIC_PREVIEW_TARGET_LIMIT,
    );
  });

  it("4. identical inputs produce identical portfolio output", () => {
    const at = "2026-08-09T12:00:00.000Z";
    const a = buildPortfolioPreview(
      buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, { calculatedAt: at }),
    );
    const b = buildPortfolioPreview(
      buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, { calculatedAt: at }),
    );
    expect(a.header).toEqual(b.header);
    expect(a.athleticSnapshot).toEqual(b.athleticSnapshot);
    expect(a.recruitingSummary).toEqual(b.recruitingSummary);
    expect(a.readinessPlan.map((c) => c.id)).toEqual(b.readinessPlan.map((c) => c.id));
    expect(a.readinessPlan.map((c) => c.status)).toEqual(
      b.readinessPlan.map((c) => c.status),
    );
    expect(a.nextActions.map((x) => x.id)).toEqual(b.nextActions.map((x) => x.id));
    expect(a.parentExplanation.notices).toEqual(b.parentExplanation.notices);
  });

  it("5. meaningful intake revisions recalculate portfolio and other derived surfaces", () => {
    const at = "2026-08-09T12:00:00.000Z";
    const txSnap = buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: at,
    });
    const caSnap = buildSessionSnapshot(
      { ...DOCUMENTED_INTAKE_FIXTURE, statesRegions: ["CA"] },
      { calculatedAt: at },
    );
    const tx = buildPortfolioPreview(txSnap);
    const ca = buildPortfolioPreview(caSnap);
    expect(tx.recruitingSummary.currentFilters.join("|")).toContain("TX");
    expect(ca.recruitingSummary.currentFilters.join("|")).toContain("CA");
    expect(tx.header.targetRegions).toBe("TX");
    expect(ca.header.targetRegions).toBe("CA");
    expect(txSnap.matching?.targets.map((t) => t.id)).not.toEqual(
      caSnap.matching?.targets.map((t) => t.id),
    );
    expect(tx.recruitingSummary.fitReasons).not.toEqual(ca.recruitingSummary.fitReasons);
    expect(txSnap.passport.sections.find((s) => s.id === "recruiting_preferences")?.summary).not.toBe(
      caSnap.passport.sections.find((s) => s.id === "recruiting_preferences")?.summary,
    );
  });

  it("6. reset clears the portfolio", () => {
    commitSessionIntake(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-09T00:00:00.000Z",
    });
    expect(buildPortfolioPreview(getSessionSnapshot()).hasSessionAthlete).toBe(true);
    clearSessionAthlete();
    const cleared = buildPortfolioPreview(getSessionSnapshot());
    expect(cleared.hasSessionAthlete).toBe(false);
    expect(cleared.header.position).toMatch(/Information needed/i);
    expect(getSessionSnapshot().matching).toBeNull();
  });

  it("7. refresh does not restore athlete information (module policy)", () => {
    expect(SESSION_STORE_PERSISTENCE_POLICY.refreshClearsSession).toBe(true);
    expect(SESSION_STORE_PERSISTENCE_POLICY.allowsLocalStorage).toBe(false);
    expect(SESSION_STORE_PERSISTENCE_POLICY.allowsSessionStorage).toBe(false);
    const store = read("src/lib/session-athlete/session-store.ts");
    expect(store).toMatch(/Refreshing or closing the tab clears it/i);
  });

  it("8. every displayed claim cites valid evidence", () => {
    const snap = buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-09T00:00:00.000Z",
    });
    const portfolio = buildPortfolioPreview(snap);
    const known = new Set(snap.evidence.items.map((i) => i.evidenceId));
    for (const claim of portfolio.athleticSnapshot) {
      expect(claim.evidenceIds.length).toBeGreaterThan(0);
      for (const id of claim.evidenceIds) {
        expect(known.has(id), id).toBe(true);
      }
      expect(resolveEvidenceIds(snap.evidence, claim.evidenceIds)).toHaveLength(
        claim.evidenceIds.length,
      );
    }
    for (const cat of portfolio.readinessPlan) {
      for (const id of cat.supportingEvidenceIds) {
        expect(known.has(id), id).toBe(true);
      }
    }
    for (const proof of portfolio.performanceProof) {
      for (const id of proof.evidenceIds) {
        expect(known.has(id), id).toBe(true);
      }
    }
  });

  it('9. missing proof is labeled "Information needed"', () => {
    const portfolio = buildPortfolioPreview(
      buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, {
        calculatedAt: "2026-08-09T00:00:00.000Z",
      }),
    );
    const missingClaims = portfolio.athleticSnapshot.filter(
      (c) => c.sourceLabel === "Information needed",
    );
    expect(missingClaims.length).toBeGreaterThan(0);
    for (const claim of missingClaims) {
      expect(claim.value).toMatch(/Information needed/i);
    }
    expect(
      portfolio.performanceProof.some((p) => p.status === "Information needed"),
    ).toBe(true);
  });

  it("10. demo evidence is visibly labeled", () => {
    const snap = buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-09T00:00:00.000Z",
    });
    const portfolio = buildPortfolioPreview(snap);
    const demo = portfolio.athleticSnapshot.find((c) =>
      c.evidenceIds.includes("demo:readiness:session-completeness"),
    );
    expect(demo?.sourceLabel).toBe("Demo");
    const item = snap.evidence.items.find(
      (i) => i.evidenceId === "demo:readiness:session-completeness",
    );
    expect(item).toBeTruthy();
    expect(sourceLabelForEvidence(item!)).toBe("Demo");
  });

  it('11. unconnected systems remain "Not connected"', () => {
    const portfolio = buildPortfolioPreview(
      buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, {
        calculatedAt: "2026-08-09T00:00:00.000Z",
      }),
    );
    for (const integration of UNCONNECTED_INTEGRATIONS) {
      const claim = portfolio.athleticSnapshot.find((c) =>
        c.evidenceIds.includes(integration.id),
      );
      expect(claim?.value).toBe("Not connected");
      expect(claim?.sourceLabel).toBe("Not connected");
    }
    expect(portfolio.notices.join(" ")).toMatch(/NILRoster is not connected/i);
  });

  it("12. derived recruiting conclusions are not represented as verified facts", () => {
    const portfolio = buildPortfolioPreview(
      buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, {
        calculatedAt: "2026-08-09T00:00:00.000Z",
      }),
    );
    const derived = portfolio.athleticSnapshot.filter(
      (c) => c.sourceLabel === "Athlete Houze derived",
    );
    expect(derived.length).toBeGreaterThan(0);
    expect(portfolio.recruitingSummary.fitReasons.join(" ")).toMatch(
      /not verified coach interest/i,
    );
    expect(portfolio.parentExplanation.derived.join(" ")).toMatch(
      /not verified/i,
    );
    const ui = read("src/components/session-athlete/PortfolioPreviewPage.tsx");
    expect(ui).toMatch(/Athlete Houze derived, not verified/i);
  });

  it("13. no name, email, phone, DOB, address, exact school, or social-handle field is requested", () => {
    const joined = PORTFOLIO_APP_FILES.map((rel) => read(rel)).join("\n");
    expect(joined).not.toMatch(
      /legalName|dateOfBirth|date of birth|homeAddress|phoneNumber|socialHandle|instagram|twitter|@gmail|email address/i,
    );
    expect(joined).not.toMatch(/type=["']email["']|type=["']tel["']|type=["']file["']/i);
    expect(joined).toContain(PORTFOLIO_PRODUCT_LABEL);
  });

  it("14. no upload control exists", () => {
    const ui = read("src/components/session-athlete/PortfolioPreviewPage.tsx");
    expect(ui).not.toMatch(/type=["']file["']/i);
    expect(ui).not.toMatch(/<input[^>]+accept=/i);
    expect(ui).not.toMatch(/\b(onUpload|handleUpload|fileUpload|uploadFile)\b/);
    expect(ui).toMatch(/No upload controls are provided/i);
  });

  it("15. no save, publish, share, outreach, checkout, or NIL-execution control exists", () => {
    const ui = stripComments(
      read("src/components/session-athlete/PortfolioPreviewPage.tsx"),
    );
    expect(ui).not.toMatch(
      /Save profile|Publish profile|Share link|Send outreach|Checkout|Execute NIL|Create account/i,
    );
    expect(ui).toMatch(/does not send messages/i);
    const lib = read("src/lib/session-athlete/portfolio-preview.ts");
    expect(lib).toContain(PORTFOLIO_NOTICES.notSaved);
    expect(lib).toContain(PORTFOLIO_NOTICES.notPublished);
  });

  it("16. no athlete data enters browser storage", () => {
    for (const rel of [
      ...PORTFOLIO_APP_FILES,
      "src/lib/session-athlete/session-store.ts",
      "src/hooks/useSessionAthlete.ts",
    ]) {
      const code = stripComments(read(rel));
      expect(code, rel).not.toMatch(/\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/i);
    }
  });

  it("17. no athlete data enters URLs", () => {
    const ui = read("src/components/session-athlete/PortfolioPreviewPage.tsx");
    expect(ui).not.toMatch(/searchParams|URLSearchParams|\?position=|\?gradYear=/);
    expect(ui).toContain('router.push("/recruiting-board")');
    expect(ui).not.toMatch(/router\.push\(`.*\$\{/);
  });

  it("18. no athlete data enters analytics, errors, or logs", () => {
    for (const rel of PORTFOLIO_APP_FILES) {
      const code = stripComments(read(rel));
      expect(code, rel).not.toMatch(
        /\bconsole\.(log|info|debug|error|warn)\b|\banalytics\b|trackEvent|trackFootball/,
      );
    }
  });

  it("19. no private persistence endpoint is called", () => {
    for (const rel of PORTFOLIO_APP_FILES) {
      const source = read(rel);
      expect(source, rel).not.toMatch(
        /\/api\/passport\/|\/api\/ownership\/|claim-save|createSession|fetch\(/,
      );
    }
  });

  it("20. parent notices are present", () => {
    const portfolio = buildPortfolioPreview(
      buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, {
        calculatedAt: "2026-08-09T00:00:00.000Z",
      }),
    );
    const notices = portfolio.parentExplanation.notices.join(" ");
    expect(notices).toContain(PORTFOLIO_NOTICES.sessionOnly);
    expect(notices).toContain(PORTFOLIO_NOTICES.notVisible);
    expect(notices).toContain(PORTFOLIO_NOTICES.notGuarantee);
    const ui = read("src/components/session-athlete/PortfolioPreviewPage.tsx");
    expect(ui).toContain("Parent explanation");
    expect(ui).toContain("Who can see this preview?");
  });

  it("21. portfolio provides a recovery path when no session exists", () => {
    const empty = buildPortfolioPreview(buildSessionSnapshot({}));
    expect(empty.hasSessionAthlete).toBe(false);
    const ui = read("src/components/session-athlete/PortfolioPreviewPage.tsx");
    expect(ui).toContain("Continue to session intake");
    expect(ui).toContain("No session athlete yet");
    // Session intake now lives on the public Recruiting Board; /experience is retired.
    expect(ui).toContain('href="/recruiting-board"');
    expect(ui).not.toContain('href="/experience"');
  });

  it("22. existing Recruiting Board filters and reset remain intact", () => {
    const page = read(
      "src/components/recruiting-board/public/PublicRecruitingBoardPage.tsx",
    );
    expect(page).toContain("Reset filters");
    expect(page).toContain("resetPublicBoardFilters");
    expect(page).toContain("Reset to public board");
    expect(page).toContain("resetSession");
    // Demo-only Portfolio Preview is no longer promoted from the athlete board.
    expect(page).not.toContain("/portfolio-preview");
  });

  it("23. Command Center remains session-only", () => {
    const command = read("src/components/session-athlete/CommandCenterPage.tsx");
    expect(command).toContain("useSessionAthlete");
    expect(command).toContain("/portfolio-preview");
    expect(command).toMatch(/browser tab only|session-safe/i);
    expect(command).not.toMatch(/\blocalStorage\b|\bsessionStorage\b/);
  });

  it("24. protected dashboard routes remain protected", () => {
    const middleware = read("src/middleware.ts");
    expect(middleware).toContain('"/dashboard"');
    expect(middleware).toContain('"/dashboard/passport(.*)"');
    expect(middleware).not.toMatch(/"\/portfolio-preview/);
    expect(middleware).not.toMatch(/"\/experience/);
  });

  it("25. restricted feature flags remain false or fail-closed", () => {
    const flags = readGuardianAccountFlags({});
    expect(flags.PRIVATE_PROFILE_SAVING_ENABLED).toBe(false);
    expect(flags.PUBLIC_ATHLETE_PROFILES_ENABLED).toBe(false);
    expect(flags.SPONSOR_DISCOVERY_ENABLED).toBe(false);
    expect(flags.PROFILE_UPLOADS_ENABLED).toBe(false);
    expect(flags.COACH_SHARING_ENABLED).toBe(false);
    expect(flags.RECRUITER_SHARING_ENABLED).toBe(false);
    expect(flags.AUTOMATED_OUTREACH_ENABLED).toBe(false);
    expect(flags.NIL_DEAL_EXECUTION_ENABLED).toBe(false);
    expect(isPrivateOnboardingLegalAllowed({ NODE_ENV: "production" })).toBe(false);
  });

  it("26. desktop and mobile layouts have no horizontal overflow traps", () => {
    const ui = read("src/components/session-athlete/PortfolioPreviewPage.tsx");
    expect(ui).toContain("overflow-x-hidden");
    expect(ui).toContain("min-h-11");
    expect(ui).toContain("flex-wrap");
    expect(ui).toContain("break-all");
  });

  it("27. keyboard navigation and accessibility affordances are present", () => {
    const ui = read("src/components/session-athlete/PortfolioPreviewPage.tsx");
    expect(ui).toContain("focus-visible:outline-none");
    expect(ui).toContain("focus-visible:ring-2");
    expect(ui).toContain("<h1");
    expect(ui).toContain("<h2");
    const a11y = read("e2e/a11y/public-surfaces.spec.ts");
    expect(a11y).toContain('/portfolio-preview');
  });

  it("28. existing session athlete tests remain intact (fixture contract)", () => {
    const sessionTests = read("src/lib/session-athlete/session-athlete.test.ts");
    expect(sessionTests).toContain("hard-filters TX D2/FCS matches and displays at most 25");
    expect(sessionTests).not.toMatch(/\.skip\(|xit\(|xdescribe\(/);
  });

  it("29. manual beta and Create Beta Account destinations still resolve", () => {
    const href = buildManualBetaMailtoHref();
    expect(href.startsWith("/sign-up")).toBe(true);
    expect(href).not.toMatch(/^mailto:/i);
    const chrome = read("src/components/athlete-houze/ProductChrome.tsx");
    expect(chrome).toContain("AuthEntryLinks");
    // Athlete-facing chrome no longer surfaces demo-only or retired surfaces.
    expect(chrome).not.toContain('href: "/portfolio-preview"');
    expect(chrome).not.toContain("Portfolio Preview");
    expect(chrome).not.toContain('href="/experience"');
    expect(chrome).not.toContain("Enter experience");
    const hero = read("src/components/athlete-houze/ProductHero.tsx");
    expect(hero).toContain("Create Beta Account");
  });

  it("30. no production migration or database write occurs", () => {
    for (const rel of PORTFOLIO_APP_FILES) {
      const source = read(rel);
      expect(source, rel).not.toMatch(
        /drizzle|db\.insert|db\.update|sql`|postgres\(|neon\(/i,
      );
    }
    const route = read("src/app/portfolio-preview/page.tsx");
    expect(route).toContain("force-dynamic");
    expect(route).toContain("PortfolioPreviewPage");
  });
});
