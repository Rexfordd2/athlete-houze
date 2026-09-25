/**
 * Session Athlete Command Center — deterministic acceptance tests.
 */
import { describe, expect, it, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

import { PUBLIC_COLLEGE_OPPORTUNITIES } from "@/lib/athlete-houze/public-college-opportunities";
import { isPrivateOnboardingLegalAllowed } from "@/lib/privacy/legal-documents";
import { buildManualBetaMailtoHref } from "@/lib/recruiting-board/manual-beta-onboarding";
import { PUBLIC_PREVIEW_TARGET_LIMIT } from "@/lib/recruiting-board/public-preview-match";

import {
  DOCUMENTED_INTAKE_FIXTURE,
  SESSION_PASSPORT_ONLY_LABEL,
  SESSION_STORE_PERSISTENCE_POLICY,
  UNCONNECTED_INTEGRATIONS,
  __resetSessionAthleteForTests,
  buildSessionSnapshot,
  clearSessionAthlete,
  commitSessionIntake,
  getSessionSnapshot,
  resolveEvidenceIds,
  scoutingGradeFromFitScore,
  statusColorFromGrade,
  statusColorFromFitTier,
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

beforeEach(() => {
  __resetSessionAthleteForTests();
});

describe("session athlete command center", () => {
  it("1. documented intake hard-filters TX D2/FCS matches and displays at most 25", () => {
    const snap = buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-08T00:00:00.000Z",
    });
    expect(PUBLIC_COLLEGE_OPPORTUNITIES.length).toBe(170);
    expect(snap.matching?.totalMatches).toBeGreaterThan(0);
    expect(snap.matching?.targets.length).toBe(
      Math.min(PUBLIC_PREVIEW_TARGET_LIMIT, snap.matching?.totalMatches ?? 0),
    );
    expect(snap.matching?.targets.every((row) => row.matchedOnState)).toBe(true);
    expect(snap.matching?.targets.length).toBeLessThanOrEqual(
      PUBLIC_PREVIEW_TARGET_LIMIT,
    );
  });

  it("2. Board and Command Center use one session athlete snapshot", () => {
    const snap = commitSessionIntake(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-08T00:00:00.000Z",
    });
    const boardPage = read(
      "src/components/recruiting-board/public/PublicRecruitingBoardPage.tsx",
    );
    const command = read(
      "src/components/session-athlete/CommandCenterPage.tsx",
    );
    expect(boardPage).toContain("useSessionAthlete");
    expect(boardPage).toContain("commitIntake");
    expect(command).toContain("useSessionAthlete");
    expect(command).toContain("commitIntake");
    expect(getSessionSnapshot().snapshotId).toBe(snap.snapshotId);
  });

  it("3. identical inputs produce identical Graph, Passport, Momentum, Autopilot and Board results", () => {
    const at = "2026-08-08T12:00:00.000Z";
    const a = buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, { calculatedAt: at });
    const b = buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, { calculatedAt: at });

    expect(a.matching?.targets.map((t) => t.id)).toEqual(
      b.matching?.targets.map((t) => t.id),
    );
    expect(a.matching?.targets.map((t) => t.fitScore)).toEqual(
      b.matching?.targets.map((t) => t.fitScore),
    );
    expect(a.evidence.items.map((i) => i.evidenceId)).toEqual(
      b.evidence.items.map((i) => i.evidenceId),
    );
    expect(a.passport.sections.map((s) => s.summary)).toEqual(
      b.passport.sections.map((s) => s.summary),
    );
    expect(a.momentum.overallValue).toBe(b.momentum.overallValue);
    expect(a.momentum.dimensions.map((d) => d.reasonCodes)).toEqual(
      b.momentum.dimensions.map((d) => d.reasonCodes),
    );
    expect(a.autopilot.actions.map((x) => x.id)).toEqual(
      b.autopilot.actions.map((x) => x.id),
    );
  });

  it("4. revising a meaningful input recalculates all dependent surfaces", () => {
    const at = "2026-08-08T12:00:00.000Z";
    const tx = buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, { calculatedAt: at });
    const ca = buildSessionSnapshot(
      { ...DOCUMENTED_INTAKE_FIXTURE, statesRegions: ["CA"] },
      { calculatedAt: at },
    );
    expect(tx.matching?.targets.map((t) => t.id)).not.toEqual(
      ca.matching?.targets.map((t) => t.id),
    );
    expect(tx.evidence.items.find((i) => i.evidenceId === "session:intake:region")?.value).toBe(
      "TX",
    );
    expect(ca.evidence.items.find((i) => i.evidenceId === "session:intake:region")?.value).toBe(
      "CA",
    );
    expect(tx.passport.sections.find((s) => s.id === "recruiting_preferences")?.summary).not.toBe(
      ca.passport.sections.find((s) => s.id === "recruiting_preferences")?.summary,
    );
    expect(tx.momentum.overallValue).not.toBeNull();
    expect(ca.parentView.whatAthleteEntered.join("|")).toContain("CA");
    expect(tx.autopilot.actions[0]?.supportingEvidenceIds).toBeTruthy();
  });

  it("5. Athlete Graph evidence IDs resolve to real session, derived or public-catalog evidence", () => {
    const snap = buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-08T00:00:00.000Z",
    });
    const ids = [
      "session:intake:position",
      "session:intake:grad-year",
      "derived:recruiting:summary",
      `catalog:program:${snap.matching!.targets[0].id}`,
      `derived:recruiting:match:${snap.matching!.targets[0].id}`,
    ];
    const resolved = resolveEvidenceIds(snap.evidence, ids);
    expect(resolved).toHaveLength(ids.length);
    for (const item of resolved) {
      expect(["session_intake", "public_catalog", "derived"]).toContain(item.sourceType);
    }
  });

  it('6. missing evidence is labeled "Information needed"', () => {
    const snap = buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-08T00:00:00.000Z",
    });
    const missing = snap.evidence.items.filter(
      (i) => i.confidence === "information_needed",
    );
    expect(missing.length).toBeGreaterThan(0);
    for (const item of missing) {
      expect(item.value).toMatch(/Information needed/i);
    }
    expect(JSON.stringify(snap.passport)).toMatch(/Information needed/i);
  });

  it("7. unconnected integrations remain unconnected", () => {
    const snap = buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-08T00:00:00.000Z",
    });
    for (const integration of UNCONNECTED_INTEGRATIONS) {
      const item = snap.evidence.items.find((i) => i.evidenceId === integration.id);
      expect(item?.value).toBe("Not connected");
      expect(item?.confidence).toBe("not_connected");
      expect(
        snap.graph.unconnectedSources.find((s) => s.id === integration.id)?.status,
      ).toBe("Not connected");
    }
  });

  it("8. Passport is labeled session-only and not saved", () => {
    const snap = buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-08T00:00:00.000Z",
    });
    expect(snap.passport.sessionOnlyLabel).toBe(SESSION_PASSPORT_ONLY_LABEL);
    expect(snap.passport.sessionOnlyLabel).toMatch(/not a saved athlete profile/i);
    const ui = read("src/components/session-athlete/CommandCenterPage.tsx");
    expect(ui).toContain("SESSION_PASSPORT_ONLY_LABEL");
  });

  it("9. Momentum contains deterministic reasons", () => {
    const snap = buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-08T00:00:00.000Z",
    });
    for (const dim of snap.momentum.dimensions) {
      expect(dim.reasonCodes.length).toBeGreaterThan(0);
      expect(dim.plainLanguageMeaning.length).toBeGreaterThan(20);
      expect(dim.actionThatCouldChangeIt.length).toBeGreaterThan(10);
    }
    const demo = snap.momentum.dimensions.find((d) => d.isDemonstration);
    expect(demo).toBeTruthy();
  });

  it("10. Autopilot actions cite valid evidence IDs", () => {
    const snap = buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-08T00:00:00.000Z",
    });
    const known = new Set(snap.evidence.items.map((i) => i.evidenceId));
    for (const action of snap.autopilot.actions) {
      expect(action.supportingEvidenceIds.length).toBeGreaterThan(0);
      for (const id of action.supportingEvidenceIds) {
        expect(known.has(id), id).toBe(true);
      }
      expect(action.explanation.length).toBeGreaterThan(10);
    }
  });

  it("11. Autopilot performs no external action", () => {
    const snap = buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-08T00:00:00.000Z",
    });
    expect(snap.autopilot.performsExternalAction).toBe(false);
    const source = read("src/lib/session-athlete/autopilot.ts");
    expect(source).not.toMatch(/sendMail|sendEmail|sendSms|twilio|nodemailer/i);
    expect(source).not.toMatch(/fetch\(|XMLHttpRequest/);
  });

  it("12. Parent View explains results without guarantees", () => {
    const snap = buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-08T00:00:00.000Z",
    });
    expect(snap.parentView.sessionNotice).toMatch(/browser session only/i);
    expect(snap.parentView.notScholarshipPrediction).toMatch(
      /not a scholarship prediction/i,
    );
    expect(snap.parentView.privateSavingUnavailable).toMatch(
      /Private profile saving is unavailable/i,
    );
    expect(snap.parentView.whatIsNotGuaranteed.join(" ")).toMatch(/does not guarantee/i);
  });

  it("13. no intake values enter localStorage or sessionStorage", () => {
    for (const rel of [
      "src/lib/session-athlete/session-store.ts",
      "src/lib/session-athlete/build-snapshot.ts",
      "src/components/session-athlete/CommandCenterPage.tsx",
      "src/hooks/useSessionAthlete.ts",
    ]) {
      const code = stripComments(read(rel));
      expect(code, rel).not.toMatch(/\blocalStorage\b|\bsessionStorage\b/);
    }
    expect(SESSION_STORE_PERSISTENCE_POLICY.allowsLocalStorage).toBe(false);
    expect(SESSION_STORE_PERSISTENCE_POLICY.allowsSessionStorage).toBe(false);
  });

  it("14. no private persistence endpoint is called from session surfaces", () => {
    for (const rel of [
      "src/components/session-athlete/CommandCenterPage.tsx",
      "src/lib/session-athlete/session-store.ts",
      "src/hooks/useSessionAthlete.ts",
    ]) {
      const source = read(rel);
      expect(source, rel).not.toMatch(
        /\/api\/passport\/|\/api\/ownership\/|claim-save|createSession/,
      );
    }
  });

  it("15. no raw athlete data enters URLs", () => {
    const command = read("src/components/session-athlete/CommandCenterPage.tsx");
    expect(command).not.toMatch(/searchParams|URLSearchParams|router\.push\(`.*position/);
    expect(command).not.toMatch(/\?position=|\?gradYear=/);
    const experience = read("src/app/experience/page.tsx");
    // Retired bookmark: a transition screen, not the session Command Center.
    expect(experience).not.toContain("CommandCenterPage");
    expect(experience).not.toMatch(/searchParams|URLSearchParams/);
    expect(experience).toContain("force-dynamic");
  });

  it("16. protected dashboard routes remain protected", () => {
    const middleware = read("src/middleware.ts");
    expect(middleware).toContain('"/dashboard"');
    expect(middleware).toContain('"/dashboard/intelligence(.*)"');
    expect(middleware).toContain('"/dashboard/passport(.*)"');
    // Experience is public — must not be listed as private athlete surface.
    expect(middleware).not.toMatch(/"\/experience/);
  });

  it("17. Recruiting Board filters and reset still work", () => {
    const page = read(
      "src/components/recruiting-board/public/PublicRecruitingBoardPage.tsx",
    );
    expect(page).toContain("Reset filters");
    expect(page).toContain("resetPublicBoardFilters");
    expect(page).toContain("Reset to public board");
    expect(page).toContain("resetSession");
  });

  it("18. existing public-preview fallback still works signed out", () => {
    const middleware = read("src/middleware.ts");
    expect(middleware).toContain('"/api/recruiting-board/public-preview"');
    const page = read(
      "src/components/recruiting-board/public/PublicRecruitingBoardPage.tsx",
    );
    expect(page).toContain("/api/recruiting-board/public-preview");
    expect(page).toContain("onSubmitOverride={submitPublicPreview}");
  });

  it("19. A–F grades and green/yellow/red statuses remain consistent", () => {
    expect(scoutingGradeFromFitScore(95)).toBe("A");
    expect(statusColorFromGrade("A")).toBe("green");
    expect(statusColorFromGrade("C")).toBe("yellow");
    expect(statusColorFromGrade("F")).toBe("red");
    expect(statusColorFromFitTier("strong_match")).toBe("green");
    expect(statusColorFromFitTier("solid_match")).toBe("yellow");
    expect(statusColorFromFitTier("exploratory_match")).toBe("red");
    const snap = buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-08T00:00:00.000Z",
    });
    expect(snap.passport.scoutingGradeSummary.grade).toMatch(/^[ABCDF]$/);
    expect(["green", "yellow", "red"]).toContain(
      snap.passport.scoutingGradeSummary.statusColor,
    );
  });

  it("20. empty and failure states give the user a recovery action", () => {
    const empty = buildSessionSnapshot({});
    expect(empty.surfaceStatus.overview).toBe("incomplete");
    expect(empty.autopilot.actions.some((a) => a.id === "action:complete-intake")).toBe(
      true,
    );
    const ui = read("src/components/session-athlete/SurfaceState.tsx");
    expect(ui).toContain("Start session intake");
    expect(ui).toContain("Reset experience");
    expect(ui).toContain("Information needed");
  });

  it("21. mobile layouts avoid fixed horizontal overflow traps", () => {
    const page = read("src/components/session-athlete/CommandCenterPage.tsx");
    expect(page).toContain("overflow-x-hidden");
    expect(page).toContain("overflow-x-auto");
    expect(page).toContain("min-h-11");
  });

  it("22. manual beta and Create Beta Account destinations resolve", () => {
    const href = buildManualBetaMailtoHref();
    expect(href.startsWith("/sign-up")).toBe(true);
    expect(href).not.toMatch(/^mailto:/i);
    const chrome = read("src/components/athlete-houze/ProductChrome.tsx");
    // Athlete-facing chrome enters the account flow through AuthEntryLinks and
    // no longer links the retired experience or investor surfaces.
    expect(chrome).toContain("AuthEntryLinks");
    expect(chrome).not.toMatch(/mailto:/i);
    expect(chrome).not.toContain('href: "/experience"');
    expect(chrome).not.toContain('href: "/investor-deck"');
    const hero = read("src/components/athlete-houze/ProductHero.tsx");
    expect(hero).toContain("Create Beta Account");
    expect(hero).toContain("buildManualBetaMailtoHref");
  });

  it("23. legal/private-saving/automated-outreach features remain disabled by default", () => {
    expect(isPrivateOnboardingLegalAllowed({ NODE_ENV: "production" })).toBe(false);
    const store = read("src/lib/session-athlete/session-store.ts");
    expect(store).not.toMatch(/sendEmail|sendSms|outreach.*send/i);
  });

  it("24. experience route exists and reset clears the in-memory session", () => {
    const page = read("src/app/experience/page.tsx");
    expect(page).toContain("ExperienceTransitionPage");
    expect(page).toContain('redirect("/dashboard")');
    commitSessionIntake(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-08T00:00:00.000Z",
    });
    expect(getSessionSnapshot().intakeCompletionStatus).toBe("complete");
    clearSessionAthlete();
    expect(getSessionSnapshot().intakeCompletionStatus).toBe("empty");
    expect(getSessionSnapshot().matching).toBeNull();
  });
});
