import { FITMAP_PATH, RECRUITING_FITMAP_PATH } from "@/lib/athlete-houze/athlete-nav";
import { fitMapProgramHref } from "./program-route";

export const FITMAP_COMPARE_PATH = `${RECRUITING_FITMAP_PATH}/compare`;
export const FITMAP_SHORTLIST_PATH = `${RECRUITING_FITMAP_PATH}/shortlist`;
export const FITMAP_COLLEGES_PATH = `${RECRUITING_FITMAP_PATH}/colleges`;
export const FITMAP_IDENTITY_PATH = `${RECRUITING_FITMAP_PATH}/identity`;

/**
 * The promotional hub keeps a stable URL for anyone who bookmarked it, but it
 * is no longer the FitMap landing surface or part of the tab row.
 */
export const FITMAP_OVERVIEW_PATH = `${RECRUITING_FITMAP_PATH}/overview`;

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

export { FITMAP_PATH, RECRUITING_FITMAP_PATH };
