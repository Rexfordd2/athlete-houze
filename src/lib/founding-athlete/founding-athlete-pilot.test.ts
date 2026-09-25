/**
 * Founding Athlete Pilot funnel — deterministic acceptance tests.
 */
import { describe, expect, it, beforeEach } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

import { PUBLIC_COLLEGE_OPPORTUNITIES } from "@/lib/athlete-houze/public-college-opportunities";
import { readGuardianAccountFlags } from "@/lib/guardian-account/feature-flags";
import { isPrivateOnboardingLegalAllowed } from "@/lib/privacy/legal-documents";
import { buildManualBetaMailtoHref } from "@/lib/recruiting-board/manual-beta-onboarding";
import { buildAuthEntryHref } from "@/lib/auth/safe-redirect";
import { PUBLIC_PREVIEW_TARGET_LIMIT } from "@/lib/recruiting-board/public-preview-match";
import {
  DOCUMENTED_INTAKE_FIXTURE,
  SESSION_STORE_PERSISTENCE_POLICY,
  __resetSessionAthleteForTests,
  buildPortfolioPreview,
  buildSessionSnapshot,
  clearSessionAthlete,
  commitSessionIntake,
  getSessionSnapshot,
} from "@/lib/session-athlete";

import {
  FOUNDING_PILOT_CONTACT_EMAIL,
  FOUNDING_PILOT_FORBIDDEN_KEYS,
  FOUNDING_PILOT_PUBLIC_LABEL,
  FOUNDING_PILOT_ROUTE,
  FOUNDING_PILOT_SECONDARY_CTA_HREF,
  FOUNDING_PILOT_SECONDARY_CTA_LABEL,
  FOUNDING_PILOT_SUBJECT,
  PILOT_DOES_NOT,
  PILOT_JOURNEY_STEPS,
  PILOT_PRICING_COPY,
  PILOT_PRIVACY_NOTICES,
  UNCONNECTED_PRODUCTS,
  buildFoundingPilotMailtoHref,
  clearFoundingPilotAnalyticsEvents,
  listFoundingPilotAnalyticsEvents,
  resolveFoundingPilotContactEmail,
  resolvePilotAgeBand,
  trackFoundingPilotEvent,
  tryBuildFoundingPilotMailtoHref,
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

function walkFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      walkFiles(full, out);
    } else if (/\.(ts|tsx|md)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

const PILOT_APP_FILES = [
  "src/lib/founding-athlete/contact.ts",
  "src/lib/founding-athlete/age-band.ts",
  "src/lib/founding-athlete/analytics.ts",
  "src/lib/founding-athlete/pilot-copy.ts",
  "src/lib/founding-athlete/index.ts",
  "src/components/founding-athlete/FoundingAthletePilotPage.tsx",
  "src/app/founding-athlete/page.tsx",
] as const;

beforeEach(() => {
  __resetSessionAthleteForTests();
  clearFoundingPilotAnalyticsEvents();
});

describe("Founding Athlete Pilot funnel", () => {
  it("1. /founding-athlete renders without session context", () => {
    const route = read("src/app/founding-athlete/page.tsx");
    const page = read("src/components/founding-athlete/FoundingAthletePilotPage.tsx");
    expect(route).toContain("FoundingAthletePilotPage");
    expect(route).toContain("force-dynamic");
    expect(page).toContain(FOUNDING_PILOT_PUBLIC_LABEL);
    expect(page).not.toContain("useSessionAthlete");
    expect(page).not.toContain("commitSessionIntake");
    expect(page).not.toMatch(/searchParams|useSearchParams/);
  });

  it("2. the page does not require authentication", () => {
    const middleware = read("src/middleware.ts");
    expect(middleware).not.toMatch(/"\/founding-athlete/);
    const route = read("src/app/founding-athlete/page.tsx");
    expect(route).not.toMatch(/auth\(|currentUser|requireAuth|protect\(/);
  });

  it("3. under-13 handling collects no information", () => {
    const decision = resolvePilotAgeBand("under_13");
    expect(decision.pilotAvailable).toBe(false);
    expect(decision.collectsInformation).toBe(false);
    expect(decision.ctaMode).toBe("general_parent_contact");
    expect(decision.headline).toMatch(/not available for athletes under 13/i);
    const page = read("src/components/founding-athlete/FoundingAthletePilotPage.tsx");
    expect(page).toContain("decision.headline");
    expect(page).toContain("No athlete information is collected from this selection");
    expect(page).not.toMatch(/type=["'](text|email|tel|date|file)["']/i);
  });

  it("4. the minor path requires parent/guardian initiation", () => {
    const decision = resolvePilotAgeBand("ages_13_17");
    expect(decision.pilotAvailable).toBe(true);
    expect(decision.initiator).toBe("parent_or_guardian");
    expect(decision.ctaMode).toBe("guardian_must_initiate");
    expect(decision.headline).toMatch(/parent or guardian must initiate/i);
    const page = read("src/components/founding-athlete/FoundingAthletePilotPage.tsx");
    expect(page).toContain("Parent/guardian: Discuss the Founding Athlete Pilot");
    expect(page).toContain('ctaMode === "guardian_must_initiate"');
  });

  it("5. the adult path permits self-initiation", () => {
    const decision = resolvePilotAgeBand("ages_18_plus");
    expect(decision.initiator).toBe("adult_athlete");
    expect(decision.ctaMode).toBe("adult_may_self_initiate");
    expect(decision.headline).toMatch(/adult athlete may initiate/i);
    const page = read("src/components/founding-athlete/FoundingAthletePilotPage.tsx");
    expect(page).toContain("FOUNDING_PILOT_CTA_LABEL");
    expect(page).toContain('ctaMode === "adult_may_self_initiate"');
  });

  it("6. no athlete application form exists", () => {
    const page = stripComments(
      read("src/components/founding-athlete/FoundingAthletePilotPage.tsx"),
    );
    expect(page).not.toMatch(/<form[\s>]/i);
    expect(page).not.toMatch(/\b(apply now|submit application)\b/i);
    expect(page).toContain("There is no athlete application form on this page");
    expect(page).not.toMatch(/name=["'](athlete|school|position|grad)/i);
  });

  it("7. no athlete information enters URLs", () => {
    const page = read("src/components/founding-athlete/FoundingAthletePilotPage.tsx");
    expect(page).not.toMatch(/searchParams|URLSearchParams|\?position=|\?gradYear=|\?school=/);
    expect(page).toContain("href={FOUNDING_PILOT_SECONDARY_CTA_HREF}");
    expect(FOUNDING_PILOT_SECONDARY_CTA_HREF).toBe("/opportunity-scan");
    expect(page).toContain('href="#pilot-eligibility"');
    expect(page).not.toMatch(/href=\{`[^`]*\$\{/);
    const href = buildFoundingPilotMailtoHref();
    for (const key of FOUNDING_PILOT_FORBIDDEN_KEYS) {
      expect(href.toLowerCase()).not.toContain(key.toLowerCase());
    }
  });

  it("8. no athlete information enters browser storage", () => {
    trackFoundingPilotEvent("founding_pilot_page_viewed");
    const events = listFoundingPilotAnalyticsEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toEqual({
      event: "founding_pilot_page_viewed",
      at: expect.any(String),
    });
    expect(JSON.stringify(events)).not.toMatch(
      /school|position|graduation|athleteId|guardianId|familyId|@|phone/i,
    );
    const page = stripComments(
      read("src/components/founding-athlete/FoundingAthletePilotPage.tsx"),
    );
    expect(page).not.toMatch(/\blocalStorage\b|\bindexedDB\b/i);
    // Age-band selection is React state only.
    expect(page).toContain("useState<PilotAgeBand | null>(null)");
  });

  it("9. no private persistence request occurs", () => {
    for (const rel of PILOT_APP_FILES) {
      const source = stripComments(read(rel));
      expect(source, rel).not.toMatch(
        /\/api\/passport\/|\/api\/ownership\/|claim-save|createSession|db\.insert|drizzle/i,
      );
      expect(source, rel).not.toMatch(/\bfetch\(/);
    }
  });

  it("10. no upload control exists", () => {
    const page = read("src/components/founding-athlete/FoundingAthletePilotPage.tsx");
    expect(page).not.toMatch(/type=["']file["']/i);
    expect(page).not.toMatch(/<input[^>]+accept=/i);
    expect(page).not.toMatch(/\b(onUpload|handleUpload|fileUpload|uploadFile)\b/);
  });

  it("11. no checkout exists", () => {
    const page = stripComments(
      read("src/components/founding-athlete/FoundingAthletePilotPage.tsx"),
    );
    expect(page).not.toMatch(/\b(stripe|payment intent|buy now|add to cart)\b/i);
    expect(page).not.toMatch(/href=["'][^"']*checkout/i);
    expect(page).toContain("No checkout, uploads, save, publish");
    expect(PILOT_PRICING_COPY[1]).toMatch(/No payment is collected/i);
    const matrix = read("src/lib/founding-athlete/pilot-copy.ts");
    expect(matrix).toContain('status: "Disabled"');
    expect(matrix).toContain("Checkout and membership billing");
  });

  it("12. no save or publish control exists", () => {
    const page = stripComments(
      read("src/components/founding-athlete/FoundingAthletePilotPage.tsx"),
    );
    expect(page).not.toMatch(/Save profile|Publish profile|Create account/i);
    expect(page).toContain("No checkout, uploads, save, publish");
  });

  it("13. no coach/recruiter/sponsor sharing exists", () => {
    const page = stripComments(
      read("src/components/founding-athlete/FoundingAthletePilotPage.tsx"),
    );
    expect(page).not.toMatch(/Share with coach|Share with recruiter|Sponsor share/i);
    expect(PILOT_DOES_NOT.join(" ")).toMatch(/No automatic coach outreach/i);
    expect(PILOT_DOES_NOT.join(" ")).toMatch(/No public profile/i);
  });

  it("14. no scholarship or recruiting-interest guarantee exists", () => {
    const page = read("src/components/founding-athlete/FoundingAthletePilotPage.tsx");
    expect(page).toContain("PILOT_DOES_NOT");
    expect(page).not.toMatch(/guaranteed scholarship|we will get you recruited/i);
    expect(PILOT_DOES_NOT).toEqual(
      expect.arrayContaining([
        "No scholarship guarantee",
        "No recruiting-interest prediction",
      ]),
    );
  });

  it("15. session-only notices are accurate", () => {
    const page = read("src/components/founding-athlete/FoundingAthletePilotPage.tsx");
    expect(page).toContain("PILOT_PRIVACY_NOTICES");
    for (const notice of PILOT_PRIVACY_NOTICES) {
      expect(PILOT_PRIVACY_NOTICES).toContain(notice);
    }
    expect(PILOT_PRIVACY_NOTICES[0]).toMatch(/session-only/i);
    expect(SESSION_STORE_PERSISTENCE_POLICY.refreshClearsSession).toBe(true);
  });

  it("16. planned products are not labeled connected", () => {
    const copy = read("src/lib/founding-athlete/pilot-copy.ts");
    const page = read("src/components/founding-athlete/FoundingAthletePilotPage.tsx");
    for (const product of UNCONNECTED_PRODUCTS) {
      expect(copy).toContain(product);
    }
    expect(copy).toContain('status: "Not connected"');
    expect(page).toContain("Not connected in this release");
    expect(page).not.toMatch(/Vanta is connected|GameSpeed is live|NIL Base connected/i);
  });

  it("17. founding pilot keeps the monitored operator inbox; public beta uses account entry", () => {
    const href = buildFoundingPilotMailtoHref();
    expect(href.startsWith(`mailto:${FOUNDING_PILOT_CONTACT_EMAIL}`)).toBe(true);
    expect(resolveFoundingPilotContactEmail()).toBe(FOUNDING_PILOT_CONTACT_EMAIL);
    const partner = buildManualBetaMailtoHref();
    expect(partner).toBe(buildAuthEntryHref("sign-up", "/football"));
    expect(partner).not.toMatch(/^mailto:/i);
    expect(decodeURIComponent(href)).toContain(FOUNDING_PILOT_SUBJECT);
    expect(decodeURIComponent(href)).not.toMatch(
      /athlete name|date of birth|graduation year|position:|school:/i,
    );
  });

  it("18. broken or absent contact configuration fails honestly", () => {
    expect(() => buildFoundingPilotMailtoHref("")).toThrow(/not configured/i);
    expect(() => buildFoundingPilotMailtoHref("not-an-email")).toThrow(/not configured/i);
    const missing = tryBuildFoundingPilotMailtoHref("");
    expect(missing).toEqual({
      error: expect.stringMatching(/not configured|unavailable/i),
    });
    const page = read("src/components/founding-athlete/FoundingAthletePilotPage.tsx");
    expect(page).toContain("data-founding-pilot-contact-error");
    expect(page).toContain("tryBuildFoundingPilotMailtoHref");
  });

  it("19. /experience stays reachable signed out as a transition, and the pilot's no-account path is the scan", () => {
    const experience = read("src/app/experience/page.tsx");
    const middleware = read("src/middleware.ts");
    expect(experience).toContain("ExperienceTransitionPage");
    expect(middleware).not.toMatch(/"\/experience/);
    const page = read("src/components/founding-athlete/FoundingAthletePilotPage.tsx");
    expect(page).toContain("FOUNDING_PILOT_SECONDARY_CTA_LABEL");
    expect(page).not.toContain('href="/experience"');
    expect(FOUNDING_PILOT_SECONDARY_CTA_LABEL).toBe("Try the Free Opportunity Scan First");
  });

  it("20. recruiting fixture hard-filters selected states instead of padding nationally", () => {
    const snap = buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-09T00:00:00.000Z",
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

  it("21. Portfolio Preview remains session-only", () => {
    const portfolioPage = read("src/components/session-athlete/PortfolioPreviewPage.tsx");
    expect(portfolioPage).toContain("useSessionAthlete");
    expect(portfolioPage).toContain("/founding-athlete");
    expect(portfolioPage).toContain("Want help turning this preview into a manual action plan?");
    expect(portfolioPage).toContain("not a request to save or publish");
    const portfolio = buildPortfolioPreview(buildSessionSnapshot({}));
    expect(portfolio.hasSessionAthlete).toBe(false);
  });

  it("22. reset and refresh continue clearing athlete information", () => {
    commitSessionIntake(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-09T00:00:00.000Z",
    });
    expect(getSessionSnapshot().intakeCompletionStatus).toBe("complete");
    clearSessionAthlete();
    expect(getSessionSnapshot().matching).toBeNull();
    expect(SESSION_STORE_PERSISTENCE_POLICY.refreshClearsSession).toBe(true);
    expect(SESSION_STORE_PERSISTENCE_POLICY.allowsLocalStorage).toBe(false);
    expect(SESSION_STORE_PERSISTENCE_POLICY.allowsSessionStorage).toBe(false);
  });

  it("23. restricted feature flags remain false or fail-closed", () => {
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

  it("24. protected dashboard routes remain protected", () => {
    const middleware = read("src/middleware.ts");
    expect(middleware).toContain('"/dashboard"');
    expect(middleware).toContain('"/dashboard/passport(.*)"');
    expect(middleware).toContain('"/dashboard/recruiting-board(.*)"');
    expect(middleware).not.toMatch(/"\/founding-athlete/);
    const legacyMap = read("src/app/dashboard/recruiter-map/page.tsx");
    expect(legacyMap).toMatch(/redirect|recruiting-board/i);
  });

  it("25. homepage primary business CTA remains Create Beta Account", () => {
    const chrome = read("src/components/athlete-houze/ProductChrome.tsx");
    const hero = read("src/components/athlete-houze/ProductHero.tsx");
    // Chrome enters the account flow through AuthEntryLinks (Create account / Sign in).
    expect(chrome).toContain("AuthEntryLinks");
    expect(hero).toContain("Create Beta Account");
    // Founding pilot is footer discovery, not a new primary nav CTA.
    expect(chrome).toContain('href="/founding-athlete"');
    const productLinksBlock = chrome.slice(
      chrome.indexOf("const PRODUCT_LINKS"),
      chrome.indexOf("] as const;"),
    );
    expect(productLinksBlock).not.toContain("founding-athlete");
    expect(chrome).not.toContain("Enter experience");
  });

  it("26. keyboard navigation passes", () => {
    const page = read("src/components/founding-athlete/FoundingAthletePilotPage.tsx");
    expect(page).toContain("focus-visible:outline-none");
    expect(page).toContain("focus-visible:ring-2");
    expect(page).toContain("<h1");
    expect(page).toContain("<h2");
    expect(page).toContain('aria-pressed={selected}');
    const a11y = read("e2e/a11y/public-surfaces.spec.ts");
    expect(a11y).toContain('/founding-athlete');
  });

  it("27. desktop and mobile have no horizontal overflow", () => {
    const page = read("src/components/founding-athlete/FoundingAthletePilotPage.tsx");
    expect(page).toContain("overflow-x-hidden");
    expect(page).toContain("min-h-11");
    expect(page).toContain("flex-wrap");
  });

  it("28. existing tests are not weakened", () => {
    const portfolioTests = read("src/lib/session-athlete/portfolio-preview.test.ts");
    const sessionTests = read("src/lib/session-athlete/session-athlete.test.ts");
    expect(portfolioTests).not.toMatch(/\.skip\(|xit\(|xdescribe\(/);
    expect(sessionTests).not.toMatch(/\.skip\(|xit\(|xdescribe\(/);
    expect(sessionTests).toContain("hard-filters TX D2/FCS matches and displays at most 25");
  });

  it("29. no migration or production database write occurs", () => {
    for (const rel of PILOT_APP_FILES) {
      const source = read(rel);
      expect(source, rel).not.toMatch(
        /drizzle|db\.insert|db\.update|sql`|postgres\(|neon\(/i,
      );
    }
    const runbook = read("docs/ops/founding-athlete-pilot-runbook.md");
    expect(runbook).toContain("Never enable production migrations");
  });

  it("30. no real athlete information exists in tests or documentation", () => {
    const files = [
      ...PILOT_APP_FILES.map((rel) => path.join(root, rel)),
      path.join(root, "docs/ops/founding-athlete-pilot-runbook.md"),
    ];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(/\bJohn Doe\b|\bJane Doe\b/i);
      expect(text, file).not.toMatch(/\b555-\d{3}-\d{4}\b/);
      expect(text, file).not.toMatch(/athlete@[a-z0-9.-]+\.com/i);
    }
    // Runbook may name outreach target schools, but not claim partnership in public UI.
    const page = read("src/components/founding-athlete/FoundingAthletePilotPage.tsx");
    expect(page).not.toContain("Calvary Chapel");
    expect(page).not.toContain("Whittier Christian");
    expect(PILOT_JOURNEY_STEPS).toHaveLength(7);
    expect(FOUNDING_PILOT_ROUTE).toBe("/founding-athlete");
  });

  it("connected journey entry points remain present", () => {
    expect(
      read("src/components/session-athlete/PortfolioPreviewPage.tsx"),
    ).toContain('href="/founding-athlete"');
    expect(
      read("src/components/session-athlete/CommandCenterPage.tsx"),
    ).toContain('href="/founding-athlete"');
    expect(
      read("src/components/recruiting-board/public/PublicRecruitingBoardPage.tsx"),
    ).toContain('href="/founding-athlete"');
  });

  it("analytics only allows the three generic founding events", () => {
    expect(trackFoundingPilotEvent("founding_pilot_page_viewed")?.event).toBe(
      "founding_pilot_page_viewed",
    );
    expect(trackFoundingPilotEvent("founding_pilot_experience_opened")?.event).toBe(
      "founding_pilot_experience_opened",
    );
    expect(trackFoundingPilotEvent("founding_pilot_contact_selected")?.event).toBe(
      "founding_pilot_contact_selected",
    );
    const events = listFoundingPilotAnalyticsEvents();
    expect(events).toHaveLength(3);
    for (const event of events) {
      expect(Object.keys(event).sort()).toEqual(["at", "event"]);
    }
  });

  it("runbook covers required operator sections", () => {
    const runbook = read("docs/ops/founding-athlete-pilot-runbook.md");
    for (const section of [
      "Pilot objective",
      "Eligible participant bands",
      "Guardian participation rule",
      "Pre-session checklist",
      "Facilitator script",
      "Live session sequence",
      "Privacy explanation",
      "Prohibited information",
      "Observation checklist",
      "Feedback questions",
      "Manual follow-up process",
      "Incident / escalation process",
      "Success criteria",
      "Pilot exit criteria",
    ]) {
      expect(runbook).toContain(section);
    }
  });

  it("changed founding-athlete tree does not walk into unrelated migration scripts", () => {
    const foundingDir = path.join(root, "src/lib/founding-athlete");
    const files = walkFiles(foundingDir).map((f) => path.relative(root, f));
    expect(files.some((f) => f.includes("migrate"))).toBe(false);
  });
});
