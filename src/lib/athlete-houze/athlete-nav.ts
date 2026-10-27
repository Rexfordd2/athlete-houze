import type { SurfaceStatus } from "./types";
import { recruitingBoardSupportsSport } from "@/lib/recruiting-board/sport-support";

export const RECRUITING_BOARD_START_PATH = "/dashboard/recruiting-board";
/** Public Recruiting Board surface (anonymous browse + progressive intake). */
export const RECRUITING_BOARD_ALIAS_PATH = "/recruiting-board";
export const RECRUITER_MAP_LEGACY_PATH = "/dashboard/recruiter-map";
export const DEMO_CONTACT_TOOLS_PATH = "/demo/contact-tools";
/** Legacy FitMap bookmark — redirects to the production Recruiting FitMap. */
export const FITMAP_LEGACY_PATH = "/dashboard/fitmap";
/** Production Recruiting FitMap inside the Athlete Houze dashboard shell. */
export const RECRUITING_FITMAP_PATH = "/dashboard/recruiting-fitmap";
/** Derived college-fit view over the current Recruiting Board session. */
export const FITMAP_PATH = RECRUITING_FITMAP_PATH;
/** Owned Best 25 board document. Needs a validated `?session=`. */
export const RECRUITING_BOARD_DOCUMENT_PATH = "/dashboard/recruiting-board/board";
export const HIGHLIGHT_LIBRARY_PATH = "/dashboard/highlights";

/**
 * Capabilities a signed-in athlete workspace can expose. Registry entries
 * without a capability are always discoverable; the customer decision keeps
 * every core tool directly reachable.
 */
export type AthleteNavCapability = "highlights";

export interface AthleteNavItem {
  id: string;
  label: string;
  href: string;
  status: SurfaceStatus;
  /** Append ?session= when a board session is active */
  sessionAware?: boolean;
  /**
   * The canonical href only resolves with a validated board session. Without
   * one, navigation goes to `fallbackHref` (the existing resume/start path)
   * rather than to a document that would redirect.
   */
  sessionRequired?: boolean;
  fallbackHref?: string;
  /** Dashboard chrome title/subtitle, so menus and headers cannot drift. */
  title?: string;
  subtitle?: string;
  /** One line of context for the mobile drawer. */
  detail?: string;
  /**
   * Extra path prefixes owned by this destination. Board and FitMap keep
   * disjoint prefixes so their selected states never collide.
   */
  activePrefixes?: readonly string[];
  /**
   * Path prefixes this destination must not claim even when a broader
   * fallback or prefix would otherwise match. Used so Message Studio can
   * live under `/dashboard/recruiting-board/drafts` without highlighting Board.
   */
  excludePrefixes?: readonly string[];
  requiresCapability?: AthleteNavCapability;
  /** Acts only on a Recruiting Board, which exists only for supported sports. */
  boardSportOnly?: boolean;
  /** Public football film. Hidden when the active athlete's sport is not football. */
  footballFilmOnly?: boolean;
  /**
   * The athlete resource this destination's page guard checks, or `null` when
   * it needs no athlete record.
   *
   * Declared here so the menu and the guard cannot drift: a destination is
   * offered exactly when the viewer's relationship can read the resource the
   * page will demand. Widening a ceiling to light up a menu item is the wrong
   * repair — the item is hidden instead, and the URL still fails closed.
   */
  readResource?: string | null;
}

export interface AthleteNavGroup {
  id: string;
  label: string;
  items: readonly AthleteNavItem[];
}

/**
 * The single customer tool registry.
 *
 * Home plus the core tools, in the order they appear in the sidebar and the
 * mobile drawer. This is the only place a customer destination is declared:
 * navigation, drawer, chrome titles, and link validation all read from here so
 * a second tool menu cannot drift out of sync.
 */
export const ATHLETE_TOOL_NAV: readonly AthleteNavItem[] = [
  {
    id: "home",
    readResource: "journey",
    label: "Home",
    href: "/dashboard",
    status: "live_beta",
    title: "Home",
    subtitle: "Your suggested next action",
    detail: "One next action with the reason behind it.",
  },
  {
    id: "athlete-graph",
    readResource: "journey",
    label: "Athlete Graph",
    href: "/dashboard/athlete-graph",
    status: "live_beta",
    title: "Athlete Graph",
    subtitle: "Saved identity, sources, evidence, and progress",
    detail: "The durable athlete record and its evidence.",
    activePrefixes: ["/dashboard/profile", "/dashboard/progress"],
  },
  {
    id: "connected-apps",
    readResource: "journey",
    label: "Connected Apps",
    href: "/dashboard/connected-apps",
    status: "live_beta",
    title: "Connected Apps",
    subtitle: "Source connections for the selected athlete",
    detail: "Which apps are paired, connected, or still planned.",
    activePrefixes: ["/dashboard/connected-apps"],
  },
  {
    id: "intelligence",
    readResource: "journey",
    label: "Intelligence",
    href: "/dashboard/intelligence",
    status: "live_beta",
    title: "Intelligence",
    subtitle: "Current state, cross-source findings, and next actions",
    detail: "What changed and what needs attention.",
  },
  {
    id: "autopilot",
    readResource: "journey",
    label: "AI Autopilot",
    href: "/dashboard/autopilot",
    status: "live_beta",
    title: "AI Autopilot",
    subtitle: "Suggested next step and task queue",
    detail: "Suggested next step and your task queue.",
  },
  {
    id: "passport",
    readResource: "journey",
    label: "Athlete Passport",
    href: "/dashboard/passport",
    status: "live_beta",
    title: "Athlete Passport",
    subtitle: "Your saved portfolio and sharing controls",
    detail: "Your portfolio preview, editing, and sharing.",
  },
  {
    id: "recruiting-board",
    readResource: "recruiting_board",
    label: "Recruiting Board",
    href: RECRUITING_BOARD_DOCUMENT_PATH,
    fallbackHref: RECRUITING_BOARD_START_PATH,
    sessionRequired: true,
    status: "live_beta",
    title: "Recruiting Board",
    subtitle: "School targets, filters, and source verification",
    detail: "Ranked school targets with filters and verification.",
    activePrefixes: [RECRUITING_BOARD_START_PATH],
    excludePrefixes: ["/dashboard/recruiting-board/drafts"],
  },
  {
    id: "message-studio",
    readResource: "recruiting_board",
    label: "Message Studio",
    href: "/dashboard/recruiting-board/drafts",
    status: "live_beta",
    sessionAware: true,
    boardSportOnly: true,
    title: "Message Studio",
    subtitle: "Write, review, and copy one school message at a time",
    detail: "Write and copy one school message at a time. Draft only.",
    activePrefixes: ["/dashboard/recruiting-board/drafts"],
  },
  {
    id: "fitmap",
    readResource: "recruiting_board",
    label: "Recruiting FitMap",
    href: RECRUITING_FITMAP_PATH,
    sessionAware: true,
    status: "live_beta",
    title: "Recruiting FitMap",
    subtitle: "Search programs, shortlist, and compare",
    detail: "Search the college universe and compare programs.",
    activePrefixes: [RECRUITING_FITMAP_PATH, FITMAP_LEGACY_PATH],
  },
  {
    id: "support-team",
    // Mirrors SUPPORT_BOARD_READ_RESOURCE, which lives in a server-only
    // module this client-safe registry cannot import. A test pins them equal.
    readResource: "coach_relevant",
    label: "Parent/Coach Board",
    href: "/dashboard/support-team",
    status: "live_beta",
    title: "Parent/Coach Board",
    subtitle: "Reviews, tasks, and team members",
    detail: "Reviews, tasks, and who supports this athlete.",
    activePrefixes: ["/dashboard/parent-summary"],
  },
  {
    id: "highlights",
    readResource: null,
    label: "Highlight Library",
    href: HIGHLIGHT_LIBRARY_PATH,
    status: "live_beta",
    title: "Highlight Library",
    subtitle: "Curated football film from public sources",
    detail: "Curated public football highlights you can watch.",
    requiresCapability: "highlights",
    footballFilmOnly: true,
  },
] as const;

/**
 * Account and legal utility controls. Rendered apart from the tool list —
 * these are not products.
 */
export const ATHLETE_UTILITY_NAV: readonly AthleteNavItem[] = [
  {
    id: "settings",
    label: "Settings",
    href: "/dashboard/settings",
    status: "live_beta",
    title: "Settings",
    subtitle: "Account, privacy, and sign-out",
    detail: "Account, privacy, and sign-out.",
  },
] as const;

/**
 * Working surfaces that stay live for bookmarks and as nested workflows of a
 * retained tool. Kept out of the primary tool list. Never deleted, never
 * redirected away from.
 */
export const ATHLETE_NAV_COMPAT: readonly AthleteNavItem[] = [
  {
    id: "build-board",
    label: "Build board",
    href: RECRUITING_BOARD_START_PATH,
    status: "live_beta",
    sessionAware: true,
    detail: "Create or resume the board Recruiting FitMap uses.",
  },
  {
    id: "weekly-plan",
    label: "Weekly Plan",
    href: "/dashboard/recruiting-board/plan",
    status: "live_beta",
    sessionAware: true,
    detail: "Simple recruiting steps for this week.",
  },
  {
    id: "profile",
    label: "Profile",
    href: "/dashboard/profile",
    status: "live_beta",
    detail: "Profile fields now live in the Athlete Graph.",
  },
  {
    id: "progress",
    label: "Progress",
    href: "/dashboard/progress",
    status: "live_beta",
    detail: "Progress now lives in the Athlete Graph.",
  },
  {
    id: "parent-summary",
    label: "Family summary",
    href: "/dashboard/parent-summary",
    status: "live_beta",
    detail: "Printable family summary from the Parent/Coach Board.",
  },
  {
    id: "athlete-journey",
    label: "Athlete Journey",
    href: "/dashboard/journey",
    status: "live_beta",
    detail: "Eight-domain journey detail.",
  },
  {
    id: "proof-sprint",
    label: "Proof Sprint",
    href: "/dashboard/proof-sprint",
    status: "live_beta",
    detail: "Deliverables for an existing Proof Sprint case.",
  },
] as const;

/**
 * Capabilities enabled for every signed-in athlete workspace today.
 * A destination stays out of the menu until its route actually ships.
 */
export const ATHLETE_NAV_DEFAULT_CAPABILITIES: readonly AthleteNavCapability[] = [
  "highlights",
];

/** Filter the registry down to the destinations this workspace can open. */
export function visibleAthleteTools(
  capabilities: readonly AthleteNavCapability[] = ATHLETE_NAV_DEFAULT_CAPABILITIES,
): readonly AthleteNavItem[] {
  const enabled = new Set(capabilities);
  return ATHLETE_TOOL_NAV.filter(
    (item) => !item.requiresCapability || enabled.has(item.requiresCapability),
  );
}

/**
 * Drop football-only destinations when the active athlete's sport is not
 * football. The Recruiting Board entry stays: its page explains the limit and
 * links to college research. A missing sport stays treated as football, which
 * is the only sport older profiles could hold.
 */
export function toolIdsForSport(
  toolIds: readonly string[],
  primarySport: string | null | undefined,
): string[] {
  if (recruitingBoardSupportsSport(primarySport)) return [...toolIds];
  const footballOnly = new Set(
    ATHLETE_TOOL_NAV.filter((item) => item.boardSportOnly || item.footballFilmOnly).map(
      (item) => item.id,
    ),
  );
  return toolIds.filter((id) => !footballOnly.has(id));
}

/** Live customer tool list after capability filtering. */
export const ATHLETE_TOOL_NAV_LIVE: readonly AthleteNavItem[] = visibleAthleteTools();

/**
 * The athlete resource a destination's page guard will demand.
 *
 * `undefined` means the entry predates this declaration and is treated as
 * needing the default `journey` scope, which is the conservative answer: a
 * viewer who cannot read `journey` is not offered it.
 */
export function navResourceForItem(item: AthleteNavItem): string | null {
  return item.readResource === undefined ? "journey" : item.readResource;
}

/**
 * Project the live tool list down to the destinations a viewer may open.
 *
 * `allowedToolIds` comes from the server, computed with the same
 * `canReadAthleteResource` the page guards use. When it is null the caller has
 * no projection and the unprojected live list is used. The Best 25 document
 * never passes null: it starts empty while an authorized response hydrates.
 */
export function projectAthleteTools(
  allowedToolIds: readonly string[] | null,
): readonly AthleteNavItem[] {
  if (!allowedToolIds) return ATHLETE_TOOL_NAV_LIVE;
  const allowed = new Set(allowedToolIds);
  return ATHLETE_TOOL_NAV_LIVE.filter((item) => allowed.has(item.id));
}

/**
 * Backwards-compatible alias. Existing safety tests assert against the live
 * customer navigation through this name.
 */
export const ATHLETE_PRODUCT_NAV: readonly AthleteNavItem[] = [
  ...ATHLETE_TOOL_NAV_LIVE,
  ...ATHLETE_UTILITY_NAV,
];

/** Backwards-compatible alias for the preserved-but-unpromoted surfaces. */
export const ATHLETE_NAV_PRESERVED: readonly AthleteNavItem[] = ATHLETE_NAV_COMPAT;

function navItemById(id: string): AthleteNavItem {
  const item = ATHLETE_TOOL_NAV.find((entry) => entry.id === id);
  if (!item) {
    throw new Error(`Athlete nav is missing registry item "${id}".`);
  }
  return item;
}

/**
 * Grouping for the sidebar and drawer. Same registry as the flat tool list —
 * this is a view of Athlete Houze core vs recruiting domain, not a second menu.
 */
export const ATHLETE_NAV_GROUPS: readonly AthleteNavGroup[] = [
  {
    id: "core",
    label: "Athlete Houze",
    items: [
      navItemById("home"),
      navItemById("athlete-graph"),
      navItemById("connected-apps"),
      navItemById("intelligence"),
      navItemById("autopilot"),
      navItemById("passport"),
    ],
  },
  {
    id: "recruiting",
    label: "Recruiting",
    items: [
      navItemById("recruiting-board"),
      navItemById("message-studio"),
      navItemById("fitmap"),
    ],
  },
  {
    id: "team",
    label: "Team",
    items: [navItemById("support-team"), navItemById("highlights")],
  },
  { id: "account", label: "Account", items: ATHLETE_UTILITY_NAV },
];

/** Authorized projection of grouped nav. Empty groups are omitted. */
export function projectAthleteNavGroups(
  allowedToolIds: readonly string[] | null,
): readonly AthleteNavGroup[] {
  const allowed = new Set(projectAthleteTools(allowedToolIds).map((item) => item.id));
  return ATHLETE_NAV_GROUPS.map((group) => ({
    ...group,
    items:
      group.id === "account"
        ? group.items
        : group.items.filter((item) => allowed.has(item.id)),
  })).filter((group) => group.items.length > 0);
}

/** Future athlete destinations — not linked until a live route exists. */
export const ATHLETE_NAV_FUTURE: readonly AthleteNavItem[] = [] as const;

const SAFE_QUERY_KEYS = new Set(["session", "new"]);

function pickSafeBoardQuery(
  searchParams: URLSearchParams | Record<string, string | string[] | undefined | null>,
): URLSearchParams {
  const params = new URLSearchParams();

  if (searchParams instanceof URLSearchParams) {
    for (const key of SAFE_QUERY_KEYS) {
      const value = searchParams.get(key)?.trim();
      if (value) params.set(key, value);
    }
  } else {
    for (const key of SAFE_QUERY_KEYS) {
      const raw = searchParams[key];
      const value = Array.isArray(raw) ? raw[0] : raw;
      const trimmed = typeof value === "string" ? value.trim() : "";
      if (trimmed) params.set(key, trimmed);
    }
  }

  return params;
}

/**
 * Build Recruiting Board destination for legacy Recruiter Map bookmarks.
 * Preserves only safe session/query context (`session`, `new`).
 */
export function buildRecruiterMapRedirectTarget(
  searchParams: URLSearchParams | Record<string, string | string[] | undefined | null>,
): string {
  const params = pickSafeBoardQuery(searchParams);
  const qs = params.toString();
  return qs ? `${RECRUITING_BOARD_START_PATH}?${qs}` : RECRUITING_BOARD_START_PATH;
}

/**
 * Build destination for the public `/recruiting-board` alias.
 * Same safe query allowlist as the legacy Recruiter Map redirect.
 */
export function buildRecruitingBoardAliasTarget(
  searchParams: URLSearchParams | Record<string, string | string[] | undefined | null>,
): string {
  return buildRecruiterMapRedirectTarget(searchParams);
}

function firstQueryValue(
  searchParams: URLSearchParams | Record<string, string | string[] | undefined | null>,
  key: string,
): string {
  if (searchParams instanceof URLSearchParams) {
    return searchParams.get(key)?.trim() ?? "";
  }
  const raw = searchParams[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Build destination for legacy `/dashboard/fitmap` bookmarks.
 * Preserves safe session context and an optional program/target id.
 */
export function buildFitMapAliasTarget(
  searchParams: URLSearchParams | Record<string, string | string[] | undefined | null>,
): string {
  const params = pickSafeBoardQuery(searchParams);
  const program =
    firstQueryValue(searchParams, "program") ||
    firstQueryValue(searchParams, "target") ||
    firstQueryValue(searchParams, "programId");
  const qs = params.toString();
  if (program) {
    const path = `${RECRUITING_FITMAP_PATH}/programs/${encodeURIComponent(program)}`;
    return qs ? `${path}?${qs}` : path;
  }
  return qs ? `${RECRUITING_FITMAP_PATH}?${qs}` : RECRUITING_FITMAP_PATH;
}

/**
 * Session-aware href for a registry entry.
 *
 * Only the validated session selector travels through ordinary navigation —
 * never a token, athlete id, or `new=1`.
 */
export function athleteNavHref(item: AthleteNavItem, sessionId: string | null): string {
  const session = sessionId?.trim() || null;
  if (item.sessionRequired) {
    if (!session) return item.fallbackHref ?? item.href;
    return `${item.href}?session=${encodeURIComponent(session)}`;
  }
  if (!item.sessionAware || !session) return item.href;
  return `${item.href}?session=${encodeURIComponent(session)}`;
}

/** Alias kept for callers that use the tool-oriented name. */
export const athleteToolHref = athleteNavHref;

/**
 * Current-route highlighting. Home matches exactly; every other destination
 * owns its href plus any declared prefixes. Board and FitMap prefixes are
 * disjoint, so opening the board never highlights FitMap.
 */
export function isAthleteNavPathActive(item: AthleteNavItem, pathname: string): boolean {
  if (item.id === "home") return pathname === "/dashboard";
  if (
    (item.excludePrefixes ?? []).some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  ) {
    return false;
  }
  const owned = [item.href, ...(item.activePrefixes ?? [])];
  if (item.fallbackHref) owned.push(item.fallbackHref);
  return owned.some(
    (base) => pathname === base || pathname.startsWith(`${base}/`),
  );
}

/** Alias kept for callers that use the tool-oriented name. */
export const isAthleteToolActive = isAthleteNavPathActive;

/** Chrome title/subtitle for a pathname, sourced from the same registry. */
export function athleteNavRouteTitle(
  pathname: string,
): { title: string; subtitle: string } | null {
  for (const item of ATHLETE_PRODUCT_NAV) {
    if (!item.title) continue;
    if (isAthleteNavPathActive(item, pathname)) {
      return { title: item.title, subtitle: item.subtitle ?? "" };
    }
  }
  return null;
}
