/**
 * Deterministic public preview.
 *
 * Matches a public intake against the re-checked college registry projection.
 * Same input always produces the same output: no randomness, no clock, no
 * network, no database, no engine call. Nothing is invented — every target is a
 * real program with an official public source URL and a recorded check date.
 *
 * This is the normal production outcome for the signed-out preview. The engine
 * path stays available when it is configured; the engine-unavailable state is a
 * failure fallback, not the default.
 */

import {
  PUBLIC_COLLEGE_OPPORTUNITIES,
  PUBLIC_COLLEGE_CATALOG_CHECKED_AT,
} from "@/lib/athlete-houze/public-college-opportunities";
import type { FootballOpportunityPreview } from "@/lib/athlete-houze/football-opportunity-graph";

export const PUBLIC_PREVIEW_TARGET_LIMIT = 6;

/** Levels the deterministic preview can serve from real registry coverage. */
export const PUBLIC_PREVIEW_SUPPORTED_LEVELS = [
  "college_fbs",
  "college_fcs",
  "college_d2",
  "college_d3",
  "naia",
  "juco",
  "cccaa",
] as const;

export type PublicPreviewIntake = {
  desiredLevels?: string[] | null;
  statesRegions?: string[] | null;
  footballType?: string | null;
  position?: string | null;
  gradYear?: string | null;
  currentLevel?: string | null;
};

export type PublicPreviewTarget = {
  id: string;
  organizationName: string;
  divisionLabel: string;
  locationLabel: string;
  /** Why this program may fit, grounded in the athlete's own filters. */
  whyItMayFit: string;
  /** What the athlete still has to find out. Never empty. */
  stillUnknown: string;
  /** The one manual step to take next. */
  nextAction: string;
  contactPathLabel: string;
  verificationLabel: string;
  sourceUrl: string;
  sourceCheckedAt: string;
  matchedOnState: boolean;
  matchedOnLevel: boolean;
};

export type PublicPreviewResult = {
  mode: "preview" | "empty";
  targets: PublicPreviewTarget[];
  totalMatches: number;
  limit: number;
  /** Levels the athlete asked for that the registry cannot cover yet. */
  unsupportedLevels: string[];
  summary: string;
  emptyStateMessage: string | null;
  catalogCheckedAt: string;
  dataSourceLabel: string;
};

export const PUBLIC_PREVIEW_DATA_SOURCE_LABEL =
  "Public college program registry — official athletics sources, re-checked before release";

const LEVEL_LABELS: Record<string, string> = {
  college_fbs: "Division I (FBS)",
  college_fcs: "Division I (FCS)",
  college_d2: "Division II",
  college_d3: "Division III",
  naia: "NAIA",
  juco: "Junior college",
  cccaa: "California community college",
  flag: "Flag football",
  semi_pro: "Semi-pro",
  international: "International",
};

/** Maps a registry divisionLabel back to the intake level key. */
function levelKeyFor(row: FootballOpportunityPreview): string {
  switch (row.divisionLabel) {
    case "NCAA Division I FBS":
      return "college_fbs";
    case "NCAA Division I FCS":
      return "college_fcs";
    case "NCAA Division II":
      return "college_d2";
    case "NCAA Division III":
      return "college_d3";
    case "NAIA":
      return "naia";
    case "NJCAA (junior college)":
      return "juco";
    case "CCCAA (California community college)":
      return "cccaa";
    default:
      return "";
  }
}

function normalizeList(values: string[] | null | undefined): string[] {
  if (!Array.isArray(values)) return [];
  return values.map((v) => (typeof v === "string" ? v.trim() : "")).filter(Boolean);
}

function footballTypeMatches(row: FootballOpportunityPreview, requested: string): boolean {
  if (!requested || requested === "both") return true;
  return row.footballType === requested || row.footballType === "both";
}

function buildWhyItMayFit(
  row: FootballOpportunityPreview,
  matchedLevel: boolean,
  matchedState: boolean,
  position: string,
): string {
  const reasons: string[] = [];
  if (matchedLevel && row.divisionLabel) {
    reasons.push(`${row.divisionLabel} matches a level you selected`);
  } else if (row.divisionLabel) {
    reasons.push(`${row.divisionLabel} program`);
  }
  if (matchedState && row.state) {
    reasons.push(`located in ${row.state}, one of your selected states`);
  } else if (row.state) {
    reasons.push(`located in ${row.state}`);
  }
  if (row.conference) {
    reasons.push(`competes in the ${row.conference}`);
  }
  reasons.push(
    row.bestContactPathType === "recruiting_questionnaire"
      ? "publishes a recruiting questionnaire you can fill out yourself"
      : row.bestContactPathType === "staff_directory"
        ? "publishes an official football staff directory"
        : "has an official football program page",
  );
  const sentence = `${reasons.join(", ")}.`;
  return position
    ? `${sentence} Fit for ${position} is not scored — depth chart and position need are not in public data.`
    : sentence;
}

function buildStillUnknown(row: FootballOpportunityPreview, position: string): string {
  const unknowns: string[] = [];
  unknowns.push(
    position
      ? `whether this program is recruiting ${position} for your class`
      : "whether this program is recruiting your position for your class",
  );
  unknowns.push("current scholarship, roster, or walk-on availability");
  if (row.bestContactPathType !== "recruiting_questionnaire") {
    unknowns.push("which staff member handles recruiting in your region");
  }
  if (row.recheckNeeded) {
    unknowns.push("whether the published contact path is still current");
  }
  return `We do not know ${unknowns.join("; ")}.`;
}

function buildNextAction(row: FootballOpportunityPreview): string {
  if (row.bestContactPathType === "recruiting_questionnaire") {
    return "Open the official questionnaire and complete it yourself — Athlete Houze does not submit it for you.";
  }
  if (row.bestContactPathType === "staff_directory") {
    return "Open the official staff directory and identify the recruiting coordinator or your position coach before writing anything.";
  }
  return "Open the official football page and look for a recruiting questionnaire or staff contact before reaching out.";
}

/**
 * Rank deterministically: level match, then state match, then evidence strength,
 * then name. No ties are broken by input order or randomness.
 */
function compareTargets(
  a: { row: FootballOpportunityPreview; level: boolean; state: boolean },
  b: { row: FootballOpportunityPreview; level: boolean; state: boolean },
): number {
  if (a.level !== b.level) return a.level ? -1 : 1;
  if (a.state !== b.state) return a.state ? -1 : 1;
  if (a.row.confidence !== b.row.confidence) return b.row.confidence - a.row.confidence;
  return a.row.organizationName.localeCompare(b.row.organizationName);
}

export function buildPublicPreview(
  intake: PublicPreviewIntake,
  catalog: readonly FootballOpportunityPreview[] = PUBLIC_COLLEGE_OPPORTUNITIES,
): PublicPreviewResult {
  const desiredLevels = normalizeList(intake.desiredLevels);
  const states = normalizeList(intake.statesRegions).map((s) => s.toUpperCase());
  const footballType = (intake.footballType ?? "").trim();
  const position = (intake.position ?? "").trim().toUpperCase();

  const supported = new Set<string>(PUBLIC_PREVIEW_SUPPORTED_LEVELS);
  const requestedSupported = desiredLevels.filter((level) => supported.has(level));
  const unsupportedLevels = desiredLevels.filter((level) => !supported.has(level));

  // An athlete who named levels we cannot cover has *not* matched on level;
  // only an athlete who stated no preference matches every level.
  const noLevelPreference = desiredLevels.length === 0;

  const scored = catalog
    .filter((row) => footballTypeMatches(row, footballType))
    .map((row) => {
      const levelKey = levelKeyFor(row);
      return {
        row,
        level: noLevelPreference || requestedSupported.includes(levelKey),
        state: states.length > 0 && Boolean(row.state) && states.includes(row.state as string),
      };
    })
    // A target must match at least one stated preference to be shown at all.
    .filter((entry) => entry.level || entry.state);

  scored.sort(compareTargets);

  const targets: PublicPreviewTarget[] = scored
    .slice(0, PUBLIC_PREVIEW_TARGET_LIMIT)
    .map(({ row, level, state }) => ({
      id: row.id,
      organizationName: row.organizationName,
      divisionLabel: row.divisionLabel ?? "College football program",
      locationLabel:
        [row.state, row.conference].filter(Boolean).join(" · ") || "Location not published",
      whyItMayFit: buildWhyItMayFit(row, level, state, position),
      stillUnknown: buildStillUnknown(row, position),
      nextAction: buildNextAction(row),
      contactPathLabel: row.contactType,
      verificationLabel: row.lastVerifiedLabel,
      sourceUrl: row.sourceUrl,
      sourceCheckedAt: row.lastVerifiedAt,
      matchedOnState: state,
      matchedOnLevel: level,
    }));

  const unsupportedNote =
    unsupportedLevels.length > 0
      ? ` Public registry coverage is college-only right now, so ${unsupportedLevels
          .map((l) => LEVEL_LABELS[l] ?? l)
          .join(", ")} is not included in this preview.`
      : "";

  if (targets.length === 0) {
    return {
      mode: "empty",
      targets: [],
      totalMatches: 0,
      limit: PUBLIC_PREVIEW_TARGET_LIMIT,
      unsupportedLevels,
      summary: "",
      emptyStateMessage:
        `No real college programs in the public registry match these filters yet. We will not invent schools to fill the gap.${unsupportedNote} Widen your level or state selection, browse the full public board, or request manual beta onboarding.`,
      catalogCheckedAt: PUBLIC_COLLEGE_CATALOG_CHECKED_AT,
      dataSourceLabel: PUBLIC_PREVIEW_DATA_SOURCE_LABEL,
    };
  }

  const stateMatches = targets.filter((t) => t.matchedOnState).length;
  const summary =
    `${scored.length} real college programs in the public registry match your filters; showing the top ${targets.length}.` +
    (stateMatches > 0
      ? ` ${stateMatches} of them are in a state you selected.`
      : " None are in a state you selected, so these are level matches only.") +
    unsupportedNote;

  return {
    mode: "preview",
    targets,
    totalMatches: scored.length,
    limit: PUBLIC_PREVIEW_TARGET_LIMIT,
    unsupportedLevels,
    summary,
    emptyStateMessage: null,
    catalogCheckedAt: PUBLIC_COLLEGE_CATALOG_CHECKED_AT,
    dataSourceLabel: PUBLIC_PREVIEW_DATA_SOURCE_LABEL,
  };
}
