import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ATHLETE_NAV_FUTURE,
  ATHLETE_NAV_GROUPS,
  ATHLETE_NAV_PRESERVED,
  ATHLETE_PRODUCT_NAV,
  DEMO_CONTACT_TOOLS_PATH,
  FITMAP_PATH,
  RECRUITER_MAP_LEGACY_PATH,
  RECRUITING_BOARD_ALIAS_PATH,
  RECRUITING_BOARD_START_PATH,
  athleteNavHref,
  buildRecruiterMapRedirectTarget,
  buildRecruitingBoardAliasTarget,
  isAthleteNavPathActive,
  projectAthleteNavGroups,
  projectAthleteTools,
  toolIdsForSport,
} from "./athlete-nav";

const rootDir = process.cwd();

describe("athlete recruiting navigation", () => {
  it("redirect preserves session and new, drops unsafe params", () => {
    expect(
      buildRecruiterMapRedirectTarget({
        session: "sess-123",
        new: "1",
        junk: "drop-me",
        athleteId: "should-not-forward",
      }),
    ).toBe(`${RECRUITING_BOARD_START_PATH}?session=sess-123&new=1`);

    expect(buildRecruiterMapRedirectTarget(new URLSearchParams("session=abc&token=x"))).toBe(
      `${RECRUITING_BOARD_START_PATH}?session=abc`,
    );

    expect(buildRecruiterMapRedirectTarget({})).toBe(RECRUITING_BOARD_START_PATH);
  });

  it("session-aware nav hrefs append only a validated session selector", () => {
    const fitmap = ATHLETE_PRODUCT_NAV.find((i) => i.id === "fitmap")!;
    const home = ATHLETE_PRODUCT_NAV.find((i) => i.id === "home")!;
    const board = ATHLETE_PRODUCT_NAV.find((i) => i.id === "recruiting-board")!;

    expect(athleteNavHref(fitmap, "s1")).toContain(
      "/dashboard/recruiting-fitmap?session=s1",
    );
    expect(athleteNavHref(home, "s1")).toBe("/dashboard");
    expect(athleteNavHref(fitmap, null)).toBe(FITMAP_PATH);
    expect(isAthleteNavPathActive(home, "/dashboard")).toBe(true);
    expect(isAthleteNavPathActive(home, "/dashboard/profile")).toBe(false);

    // The board document needs a session. Without one, navigation goes to the
    // existing resume/start path rather than a document that would redirect.
    expect(athleteNavHref(board, null)).toBe(RECRUITING_BOARD_START_PATH);
    expect(athleteNavHref(board, "s1")).toBe(
      "/dashboard/recruiting-board/board?session=s1",
    );
  });

  it("Recruiting Board and Recruiting FitMap keep distinct selected states", () => {
    const fitmap = ATHLETE_PRODUCT_NAV.find((i) => i.id === "fitmap")!;
    const board = ATHLETE_PRODUCT_NAV.find((i) => i.id === "recruiting-board")!;

    const studio = ATHLETE_PRODUCT_NAV.find((i) => i.id === "message-studio")!;

    for (const boardPath of [
      "/dashboard/recruiting-board",
      "/dashboard/recruiting-board/board",
      "/dashboard/recruiting-board/plan",
    ]) {
      expect(isAthleteNavPathActive(board, boardPath)).toBe(true);
      expect(isAthleteNavPathActive(fitmap, boardPath)).toBe(false);
      expect(isAthleteNavPathActive(studio, boardPath)).toBe(false);
    }

    expect(isAthleteNavPathActive(studio, "/dashboard/recruiting-board/drafts")).toBe(
      true,
    );
    expect(isAthleteNavPathActive(board, "/dashboard/recruiting-board/drafts")).toBe(
      false,
    );
    expect(isAthleteNavPathActive(fitmap, "/dashboard/recruiting-board/drafts")).toBe(
      false,
    );

    for (const fitmapPath of [
      "/dashboard/recruiting-fitmap",
      "/dashboard/recruiting-fitmap/colleges",
      "/dashboard/recruiting-fitmap/shortlist",
      "/dashboard/fitmap",
    ]) {
      expect(isAthleteNavPathActive(fitmap, fitmapPath)).toBe(true);
      expect(isAthleteNavPathActive(board, fitmapPath)).toBe(false);
    }
  });

  it("customer nav exposes each retained tool once, with no Recruiter Map", () => {
    const labels = ATHLETE_PRODUCT_NAV.map((i) => i.label);
    const hrefs = ATHLETE_PRODUCT_NAV.map((i) => i.href);

    // Both recruiting tools are directly discoverable; Board is no longer
    // collapsed into FitMap.
    expect(labels).toContain("Recruiting FitMap");
    expect(labels).toContain("Recruiting Board");
    expect(labels).not.toContain("Recruiter Map");
    expect(hrefs.some((h) => h.includes("recruiter-map"))).toBe(false);
    expect(new Set(labels).size).toBe(labels.length);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(ATHLETE_NAV_GROUPS.map((g) => g.label)).toEqual([
      "Athlete Houze",
      "Recruiting",
      "Team",
      "Account",
    ]);
    expect(ATHLETE_NAV_GROUPS.find((g) => g.id === "core")?.items.map((i) => i.id)).toEqual(
      ["home", "athlete-graph", "connected-apps", "intelligence", "autopilot", "passport"],
    );
    expect(
      ATHLETE_NAV_GROUPS.find((g) => g.id === "recruiting")?.items.map((i) => i.id),
    ).toEqual(["recruiting-board", "message-studio", "fitmap"]);
  });

  it("athlete nav excludes founder and operator tools", () => {
    const serialized = JSON.stringify(ATHLETE_PRODUCT_NAV);
    expect(serialized).not.toMatch(/demand-crm|founder|pilot-proof|gtm-proof|deployment|Opportunity Profile/i);
  });

  it("future destinations are not in live athlete nav", () => {
    const liveIds = new Set(ATHLETE_PRODUCT_NAV.map((i) => i.id));
    for (const item of ATHLETE_NAV_FUTURE) {
      expect(liveIds.has(item.id)).toBe(false);
      expect(item.status).toBe("future");
    }
  });

  it("bookmarked Recruiter Map page still exists and redirects", () => {
    const pagePath = path.join(rootDir, "src/app/dashboard/recruiter-map/page.tsx");
    expect(existsSync(pagePath)).toBe(true);
    const source = readFileSync(pagePath, "utf8");
    expect(source).toContain("buildRecruiterMapRedirectTarget");
    expect(source).toContain("redirect(");
    expect(source).not.toContain("RecruiterMapValueExperience");
  });

  it("tool nav is a persistent sidebar plus a keyboard-operable compact drawer", () => {
    const navPath = path.join(rootDir, "src/components/athlete-houze/AthleteToolNav.tsx");
    const source = readFileSync(navPath, "utf8");

    /*
     * One registry still drives both presentations, but each now renders the
     * authorized projection of it rather than the raw live list — a coach must
     * not be offered `journey` destinations their ceiling withholds.
     */
    expect(source).toContain("projectAthleteNavGroups");
    expect(source).not.toContain("ATHLETE_TOOL_NAV_LIVE");
    expect(source).toContain("export function AthleteToolSidebar");
    expect(source).toContain("export function AthleteToolDrawer");
    expect(source).toContain('aria-label="Athlete tools"');

    /*
     * Breakpoint-specific rendering is now required, superseding the earlier
     * assertion that navigation must contain no breakpoint class. The
     * 2026-09-06 product-cleanup decision replaced the single hamburger with a
     * persistent labeled sidebar plus a compact drawer; see the authorized
     * narrow refactor in docs/FOOTBALL_BETA_DEVELOPMENT_RULES.md. Only this
     * presentation assertion changed — the ownership, query-filtering, and
     * no-operator-leak assertions in this file are unchanged.
     */
    expect(source).toContain("hidden w-56 shrink-0 py-6 lg:block");
    expect(source).toContain('allBreakpoints ? undefined : "lg:hidden"');

    expect(source).toContain("aria-expanded");
    expect(source).toContain("aria-current");
    expect(source).toContain('aria-modal="true"');
    expect(source).toContain("focus-visible:ring");
    expect(source).toContain("min-h-11");
    expect(source).toContain("Escape");

    /*
     * Dismissing the dialog returns focus to the trigger, which sits in the
     * background the dialog marks `inert`. An inert element cannot take
     * focus, so the request is recorded and honored by the teardown, after
     * `inert` is lifted — focusing inside `closeDrawer` silently did nothing.
     */
    expect(source).toContain("returnFocusRef");
    expect(source).toMatch(/restoreInert\(\);[\s\S]*trigger\?\.focus\(\)/);
    expect(source).toMatch(
      /closeDrawer = useCallback\(\(\) => \{\s*returnFocusRef\.current = true;\s*setOpenForPath\(null\);\s*\}, \[\]\);/,
    );

    // The Best 25 document GET stays inside the Worker CPU budget: no
    // search-params Suspense boundary and no link prefetching in nav.
    expect(source).not.toContain("useSearchParams(");
    expect(source).not.toContain("prefetch={true}");
    expect(source).toContain("prefetch={false}");

    // Only a validated session selector is ever forwarded.
    expect(source).toContain("normalizeRecruitingSessionId");

    expect(source).not.toContain("Recruiter Map");
    expect(source).not.toContain("/dashboard/recruiter-map");
    expect(source).not.toContain("guided-demo");
    expect(source).not.toContain("placeholder-v1");
  });

  it("an unresolved projection shows the whole menu; an empty one shows none", () => {
    /*
     * Null and empty are different answers, and conflating them was a defect:
     * a signed-out request or an unavailable gateway used to send an empty
     * array, which erased a signed-in athlete's whole menu on a transient
     * failure. Null now means "not established" and falls back to the live
     * registry, because the page guards — not the chrome — fail closed.
     */
    expect(projectAthleteTools(null).length).toBeGreaterThan(1);
    expect(projectAthleteTools([])).toEqual([]);
    expect(projectAthleteTools(["highlights"]).map((item) => item.id)).toEqual([
      "highlights",
    ]);
    expect(projectAthleteNavGroups(["highlights"]).map((group) => group.id)).toEqual([
      "team",
      "account",
    ]);

    const context = readFileSync(
      path.join(rootDir, "src/lib/athlete-houze/workspace-context.ts"),
      "utf8",
    );
    const types = readFileSync(
      path.join(rootDir, "src/lib/athlete-houze/workspace-context-types.ts"),
      "utf8",
    );
    expect(types).toContain("allowedToolIds: string[] | null");
    expect(context).toContain("allowedToolIds: null");
    expect(context).not.toContain("allowedToolIds: [],");
  });

  it("the Best 25 document keeps minimal chrome but still reaches every tool", () => {
    const chrome = readFileSync(
      path.join(rootDir, "src/components/athlete-houze/DashboardChrome.tsx"),
      "utf8",
    );
    expect(chrome).toContain("isBoardDocumentPath");
    expect(chrome).toContain("BoardDocumentToolDrawer");
    expect(chrome).not.toContain("<AthleteToolDrawer allBreakpoints");
    // No sidebar and no extra data work on that document path.
    expect(chrome).not.toContain("useSearchParams(");
  });

  it("SystemNav has no Recruiter Map and no duplicate recruiting product name", () => {
    const navPath = path.join(rootDir, "src/components/athlete-houze/SystemNav.tsx");
    const source = readFileSync(navPath, "utf8");
    expect(source).not.toContain("Recruiter Map");
    expect(source).not.toContain("/dashboard/recruiter-map");
    expect(source).toContain("Recruiting Board");
    expect(source.match(/Recruiting Board/g)?.length).toBe(1);
  });

  it("dashboard layout hides operator/founder tools from athlete chrome", () => {
    const layoutPath = path.join(rootDir, "src/app/dashboard/layout.tsx");
    const chromePath = path.join(
      rootDir,
      "src/components/athlete-houze/DashboardChrome.tsx",
    );
    const headerPath = path.join(
      rootDir,
      "src/components/athlete-houze/DashboardHeader.tsx",
    );
    const navPath = path.join(
      rootDir,
      "src/components/athlete-houze/AthleteToolNav.tsx",
    );
    const layout = readFileSync(layoutPath, "utf8");
    const chrome = readFileSync(chromePath, "utf8");
    const header = readFileSync(headerPath, "utf8");
    const nav = readFileSync(navPath, "utf8");
    expect(layout).toContain("DashboardChrome");
    for (const source of [layout, chrome, header, nav]) {
      expect(source).not.toContain("FOUNDER_TOOLS_LINK");
      expect(source).not.toContain("pilot-proof");
      expect(source).not.toContain("gtm-proof");
      expect(source).not.toContain("/dashboard/deployment");
      expect(source).not.toContain("/dashboard/demo");
    }
  });

  it("demo contact-tools page is labeled Demo and is internal", () => {
    expect(DEMO_CONTACT_TOOLS_PATH).toBe("/demo/contact-tools");
    const pagePath = path.join(rootDir, "src/app/demo/contact-tools/page.tsx");
    expect(existsSync(pagePath)).toBe(true);
    const source = readFileSync(pagePath, "utf8");
    expect(source).toMatch(/\bDemo\b/);
    expect(source).toContain("fictional");
    expect(source).toContain("RecruiterMapValueExperience");
    expect(source).toContain(RECRUITING_BOARD_START_PATH);
  });

  it("legacy path constant matches bookmark route", () => {
    expect(RECRUITER_MAP_LEGACY_PATH).toBe("/dashboard/recruiter-map");
  });

  it("public recruiting-board is a real page; durable handoff still targets the working board", () => {
    expect(RECRUITING_BOARD_ALIAS_PATH).toBe("/recruiting-board");
    expect(
      buildRecruitingBoardAliasTarget({
        session: "sess-9",
        athleteId: "drop",
      }),
    ).toBe(`${RECRUITING_BOARD_START_PATH}?session=sess-9`);

    const aliasPage = path.join(rootDir, "src/app/recruiting-board/page.tsx");
    expect(existsSync(aliasPage)).toBe(true);
    const source = readFileSync(aliasPage, "utf8");
    expect(source).toContain("PublicRecruitingBoardPage");
    expect(source).toContain("force-dynamic");
    expect(source).not.toContain("redirect(");

    const siteChrome = readFileSync(
      path.join(rootDir, "src/components/layout/SiteChrome.tsx"),
      "utf8",
    );
    expect(siteChrome).toContain('href="/recruiting-board"');
    expect(siteChrome).toContain("Recruiting Board");
    expect(siteChrome).not.toContain("Recruiter Map");
  });

  it("legacy recruiter-map target resolves to the shared board", () => {
    expect(buildRecruiterMapRedirectTarget({})).toBe(RECRUITING_BOARD_START_PATH);
    expect(
      buildRecruiterMapRedirectTarget({ session: "abc", junk: "x" }),
    ).toBe(`${RECRUITING_BOARD_START_PATH}?session=abc`);
  });

  it("athlete nav includes Intelligence and excludes Recruiter Map, demo, and operator tools", () => {
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "intelligence")?.href).toBe(
      "/dashboard/intelligence",
    );
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "intelligence")?.label).toBe(
      "Intelligence",
    );
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "intelligence")?.status).toBe(
      "live_beta",
    );
    const hrefs = ATHLETE_PRODUCT_NAV.map((i) => i.href);
    expect(hrefs).not.toContain("/dashboard/demo");
    expect(hrefs).not.toContain("/dashboard/deployment");
    expect(hrefs).not.toContain("/dashboard/pilot-proof");
    expect(hrefs).not.toContain("/dashboard/gtm-proof");
    expect(hrefs).not.toContain("/ecosystem-demo");
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "athlete-graph")?.href).toBe(
      "/dashboard/athlete-graph",
    );
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "intelligence")?.href).not.toMatch(
      /recruiting|fitmap/i,
    );
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "athlete-graph")?.href).not.toMatch(
      /recruiting|fitmap/i,
    );
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "autopilot")?.href).not.toMatch(
      /recruiting|fitmap/i,
    );
  });

  it("every retained tool is a direct destination; nested workflows stay live", () => {
    // Home plus the retained tools. Athlete Houze core precedes recruiting domain.
    expect(ATHLETE_PRODUCT_NAV.filter((i) => i.id !== "settings").map((i) => i.id)).toEqual([
      "home",
      "athlete-graph",
      "connected-apps",
      "intelligence",
      "autopilot",
      "passport",
      "recruiting-board",
      "message-studio",
      "fitmap",
      "support-team",
      "highlights",
    ]);
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "message-studio")?.href).toBe(
      "/dashboard/recruiting-board/drafts",
    );
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "message-studio")?.sessionAware).toBe(
      true,
    );
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "highlights")?.label).toBe(
      "Highlight Library",
    );
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "highlights")?.href).toBe(
      "/dashboard/highlights",
    );
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "passport")?.label).toBe(
      "Athlete Passport",
    );
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "support-team")?.label).toBe(
      "Parent/Coach Board",
    );

    // Preserved nested workflows and bookmarks are not promoted, not deleted.
    expect(ATHLETE_NAV_PRESERVED.find((i) => i.id === "build-board")?.href).toBe(
      RECRUITING_BOARD_START_PATH,
    );
    expect(ATHLETE_NAV_PRESERVED.find((i) => i.id === "weekly-plan")?.href).toBe(
      "/dashboard/recruiting-board/plan",
    );
    expect(ATHLETE_NAV_PRESERVED.find((i) => i.id === "progress")?.href).toBe(
      "/dashboard/progress",
    );
    expect(ATHLETE_NAV_PRESERVED.find((i) => i.id === "athlete-journey")?.href).toBe(
      "/dashboard/journey",
    );
    expect(ATHLETE_NAV_PRESERVED.find((i) => i.id === "parent-summary")?.href).toBe(
      "/dashboard/parent-summary",
    );
    const promotedIds = new Set(ATHLETE_PRODUCT_NAV.map((i) => i.id));
    for (const item of ATHLETE_NAV_PRESERVED) {
      expect(promotedIds.has(item.id)).toBe(false);
    }

    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "fitmap")?.label).toBe("Recruiting FitMap");
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "fitmap")?.status).toBe("live_beta");
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "fitmap")?.href).toBe(FITMAP_PATH);
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "fitmap")?.sessionAware).toBe(true);
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "home")?.href).toBe("/dashboard");
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "athlete-graph")?.href).toBe(
      "/dashboard/athlete-graph",
    );
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "autopilot")?.href).toBe(
      "/dashboard/autopilot",
    );
    expect(ATHLETE_PRODUCT_NAV.find((i) => i.id === "settings")?.href).toBe(
      "/dashboard/settings",
    );
  });

  it("support-team, progress, and fitmap pages still exist after nav cleanup", () => {
    expect(existsSync(path.join(rootDir, "src/app/dashboard/support-team/page.tsx"))).toBe(
      true,
    );
    expect(existsSync(path.join(rootDir, "src/app/dashboard/progress/page.tsx"))).toBe(true);
    expect(existsSync(path.join(rootDir, "src/app/dashboard/fitmap/page.tsx"))).toBe(true);
    expect(
      existsSync(path.join(rootDir, "src/app/dashboard/recruiting-fitmap/page.tsx")),
    ).toBe(true);
    expect(existsSync(path.join(rootDir, "src/app/dashboard/athlete-graph/page.tsx"))).toBe(
      true,
    );
    expect(existsSync(path.join(rootDir, "src/app/dashboard/autopilot/page.tsx"))).toBe(true);
    expect(existsSync(path.join(rootDir, "src/app/dashboard/settings/page.tsx"))).toBe(true);
    expect(ATHLETE_PRODUCT_NAV.map((item) => item.href)).not.toContain(
      "/dashboard/fitmap-research",
    );
  });

  it("Home stays a concise command center without internal wording", () => {
    const home = readFileSync(
      path.join(rootDir, "src/app/dashboard/page.tsx"),
      "utf8",
    );
    const overview = readFileSync(
      path.join(rootDir, "src/components/athlete-houze/AthleteOverviewHome.tsx"),
      "utf8",
    );
    const form = readFileSync(
      path.join(rootDir, "src/components/auth/CanonicalSetupForm.tsx"),
      "utf8",
    );
    const surface = readFileSync(
      path.join(rootDir, "src/components/athlete-houze/AthleteSurfaceState.tsx"),
      "utf8",
    );
    const middleware = readFileSync(path.join(rootDir, "src/middleware.ts"), "utf8");
    expect(home).not.toContain("guided-demo");
    expect(home).not.toContain("placeholder-v1");
    expect(home).not.toContain("FEATURE_READINESS");
    expect(overview).not.toContain("guided-demo");
    expect(overview).not.toContain("placeholder-v1");
    expect(form).toContain('kind="legal"');
    expect(form).not.toContain("LEGAL_CONFIGURATION_ERROR_CODE}");
    expect(surface).toContain('data-surface-kind={kind}');
    expect(surface).toContain("border-gold/40");
    expect(surface).toContain("border-electric/25");
    expect(surface).toContain("border-amber-500/40");
    expect(surface).toContain("border-rose-500/40");
    expect(surface).toContain("border-white/10");
    expect(middleware).toContain("/dashboard/athlete-graph");
    expect(middleware).toContain("/dashboard/autopilot");
    expect(middleware).toContain("/dashboard/settings");
  });
});

describe("sport-scoped navigation", () => {
  const ids = ["home", "recruiting-board", "message-studio", "fitmap", "support-team"];

  it("keeps Message Studio for football and for profiles without a sport", () => {
    expect(toolIdsForSport(ids, "football")).toEqual(ids);
    expect(toolIdsForSport(ids, null)).toEqual(ids);
  });

  it("drops Message Studio and the football film library for other sports", () => {
    const withFilm = [...ids, "highlights"];
    for (const sport of ["basketball", "soccer", "volleyball", "track-and-field"]) {
      expect(toolIdsForSport(withFilm, sport)).toEqual([
        "home",
        "recruiting-board",
        "fitmap",
        "support-team",
      ]);
    }
    expect(toolIdsForSport(withFilm, "football")).toEqual(withFilm);
  });
});
