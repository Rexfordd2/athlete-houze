import {
  FITMAP_PATH,
  RECRUITING_BOARD_START_PATH,
  RECRUITING_FITMAP_PATH,
} from "@/lib/athlete-houze/athlete-nav";
import { fitMapProgramHref } from "./program-route";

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
  return fitMapProgramHref(programId, sessionId);
}

export function withFitMapSession(path: string, sessionId?: string | null): string {
  if (!sessionId) return path;
  const join = path.includes("?") ? "&" : "?";
  return `${path}${join}session=${encodeURIComponent(sessionId)}`;
}

export const FITMAP_RELATED_LINKS = [
  {
    id: "best-25",
    label: "Best 25",
    href: "/dashboard/recruiting-board/board",
    detail: "Verify source links on the ranked board Recruiting FitMap uses.",
  },
  {
    id: "weekly-plan",
    label: "Weekly Plan",
    href: "/dashboard/recruiting-board/plan",
    detail: "Simple recruiting steps for this week.",
  },
  {
    id: "message-studio",
    label: "Message Studio",
    href: "/dashboard/recruiting-board/drafts",
    detail: "Write and copy one school message at a time. Draft only.",
  },
  {
    id: "build-board",
    label: "Build board",
    href: RECRUITING_BOARD_START_PATH,
    detail: "Create or refresh the board that feeds Recruiting FitMap. FitMap does not re-rank it.",
  },
  {
    id: "athlete-graph",
    label: "Athlete Graph",
    href: "/dashboard/athlete-graph",
    detail: "Proof and relationship context for this athlete.",
  },
  {
    id: "autopilot",
    label: "Autopilot",
    href: "/dashboard/autopilot",
    detail: "Weekly next actions — draft-only, no automatic contact.",
  },
] as const;

export { FITMAP_PATH, RECRUITING_FITMAP_PATH };
