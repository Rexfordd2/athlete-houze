import type { SurfaceStatus } from "./types";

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

export interface AthleteNavItem {
  id: string;
  label: string;
  href: string;
  status: SurfaceStatus;
  /** Append ?session= when a board session is active */
  sessionAware?: boolean;
}

/** Athlete-facing destinations that are live enough to show in product nav. */
export const ATHLETE_PRODUCT_NAV: readonly AthleteNavItem[] = [
  {
    id: "overview",
    label: "Overview",
    href: "/dashboard",
    status: "live_beta",
  },
  {
    id: "recruiting-board",
    label: "Recruiting Board",
    href: RECRUITING_BOARD_START_PATH,
    status: "live_beta",
    sessionAware: true,
  },
  {
    id: "weekly-plan",
    label: "Weekly Plan",
    href: "/dashboard/recruiting-board/plan",
    status: "live_beta",
    sessionAware: true,
  },
  {
    id: "fitmap",
    label: "Recruiting FitMap",
    href: FITMAP_PATH,
    status: "live_beta",
    sessionAware: true,
  },
  {
    id: "progress",
    label: "Progress",
    href: "/dashboard/progress",
    status: "live_beta",
  },
  {
    id: "intelligence",
    label: "Intelligence",
    href: "/dashboard/intelligence",
    status: "live_beta",
  },
  {
    id: "passport",
    label: "Passport",
    href: "/dashboard/passport",
    status: "demo",
  },
  {
    id: "athlete-journey",
    label: "Athlete Journey",
    href: "/dashboard/journey",
    status: "live_beta",
  },
  {
    id: "support-team",
    label: "Support Team",
    href: "/dashboard/support-team",
    status: "live_beta",
  },
] as const;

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

/** Session-aware href for athlete product nav links. */
export function athleteNavHref(item: AthleteNavItem, sessionId: string | null): string {
  if (!item.sessionAware || !sessionId) return item.href;
  return `${item.href}?session=${encodeURIComponent(sessionId)}`;
}
