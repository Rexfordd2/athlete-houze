import {
  FITMAP_PATH,
  RECRUITING_BOARD_START_PATH,
  RECRUITING_FITMAP_PATH,
} from "@/lib/athlete-houze/athlete-nav";

export const FITMAP_COMPARE_PATH = `${RECRUITING_FITMAP_PATH}/compare`;
export const FITMAP_SHORTLIST_PATH = `${RECRUITING_FITMAP_PATH}/shortlist`;
export const FITMAP_COLLEGES_PATH = `${RECRUITING_FITMAP_PATH}/colleges`;

export const FITMAP_PROGRAM_SECTIONS = [
  "overview",
  "history",
  "coaches",
  "system",
  "roster",
  "academics",
  "campus",
  "family",
] as const;

export type FitMapProgramSection = (typeof FITMAP_PROGRAM_SECTIONS)[number];

export const FITMAP_PROGRAM_SECTION_LABELS: Record<FitMapProgramSection, string> = {
  overview: "Overview",
  history: "Program History",
  coaches: "Coaches",
  system: "System & Style",
  roster: "Roster Opportunity",
  academics: "Academics & Cost",
  campus: "Campus & Lifestyle",
  family: "Family Decision",
};

export function isFitMapProgramSection(value: unknown): value is FitMapProgramSection {
  return (
    typeof value === "string" &&
    (FITMAP_PROGRAM_SECTIONS as readonly string[]).includes(value)
  );
}

export function fitMapProgramPath(programId: string, sessionId?: string | null): string {
  const base = `${RECRUITING_FITMAP_PATH}/programs/${encodeURIComponent(programId)}`;
  return sessionId ? `${base}?session=${encodeURIComponent(sessionId)}` : base;
}

export function withFitMapSession(path: string, sessionId?: string | null): string {
  if (!sessionId) return path;
  const join = path.includes("?") ? "&" : "?";
  return `${path}${join}session=${encodeURIComponent(sessionId)}`;
}

export const FITMAP_RELATED_LINKS = [
  {
    id: "athlete-graph",
    label: "Athlete Graph",
    href: "/dashboard",
    detail: "Proof and relationship context already on your overview.",
  },
  {
    id: "passport",
    label: "Passport",
    href: "/dashboard/passport",
    detail: "Share-safe proof card — not a recruiting prediction.",
  },
  {
    id: "autopilot",
    label: "Autopilot / weekly next action",
    href: "/dashboard",
    detail: "Autopilot carries the Recruiting FitMap next planning step — draft-only, no automatic contact.",
  },
  {
    id: "recruiting-board",
    label: "Recruiting Board",
    href: RECRUITING_BOARD_START_PATH,
    detail: "Source of Recruiting FitMap targets. Recruiting FitMap does not duplicate or re-rank the engine list.",
  },
  {
    id: "opportunity-graph",
    label: "Opportunity Graph",
    href: "/dashboard/journey",
    detail: "Journey pathways for keeping playing options open.",
  },
  {
    id: "parent-coach-summary",
    label: "Parent / coach summary",
    href: FITMAP_SHORTLIST_PATH,
    detail: "Family Decision Center can print a parent/coach-safe summary.",
  },
] as const;

export { FITMAP_PATH, RECRUITING_FITMAP_PATH };
