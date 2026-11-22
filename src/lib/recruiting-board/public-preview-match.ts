/**
 * Deterministic public preview matcher.
 *
 * Matches a public intake against the re-checked college registry projection.
 * Same input always produces the same ranked targets: no randomness, no network,
 * no database, no engine call. Nothing is invented — every target is a real
 * program with an official public source URL and a recorded check date.
 * Ranking ignores the clock. The verification sentence uses the contact
 * policy windows so a stored "verified current" claim cannot outlive its date.
 *
 * This is the normal production outcome for the signed-out preview. An optional
 * external engine may still exist for authenticated builds; when it is
 * unavailable, this local matcher continues to serve the public beta.
 */

import {
  PUBLIC_COLLEGE_OPPORTUNITIES,
  PUBLIC_COLLEGE_CATALOG_CHECKED_AT,
} from "@/lib/athlete-houze/public-college-opportunities";
import type { FootballOpportunityPreview } from "@/lib/athlete-houze/football-opportunity-graph";
import {
  stratifiedSelectTop25,
  type Top25SelectionExplanation,
} from "@/lib/college-universe/stratified-top25";
import {
  PUBLIC_MATCHER_DATA_SOURCE_LABEL,
  type OperatorSourceMode,
} from "./source-mode";
import {
  agePublicVerificationStatus,
  publicVerificationClaim,
} from "./public-verification-age";

/** Initial ranked set shown after intake — best matches first. */
export const PUBLIC_PREVIEW_TARGET_LIMIT = 25;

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
  desiredLevels?: readonly string[] | null;
  statesRegions?: readonly string[] | null;
  footballType?: string | null;
  position?: string | null;
  gradYear?: string | null;
  currentLevel?: string | null;
};

export type PublicPreviewFitTier =
  | "strong_match"
  | "solid_match"
  | "exploratory_match";

export type PublicPreviewTarget = {
  id: string;
  organizationName: string;
  divisionLabel: string;
  locationLabel: string;
  /** Transparent 0–100 score from documented weighted factors. */
  fitScore: number;
  fitTier: PublicPreviewFitTier;
  fitTierLabel: string;
  /** Why this program may fit, grounded in the athlete's own filters. */
  whyItMayFit: string;
  /** Possible mismatch or caution — never invents interest or scholarships. */
  caution: string | null;
  /** What the athlete still has to find out. Never empty. */
  stillUnknown: string;
  /** The one manual step to take next. */
  nextAction: string;
  contactPathLabel: string;
  verificationLabel: string;
  sourceUrl: string;
  sourceCheckedAt: string;
  dataStatusLabel: string;
  matchedOnState: boolean;
  matchedOnLevel: boolean;
};

export type PublicPreviewDiagnostics = {
  programsEntering: number;
  survivingHardFilters: number;
  receivingScores: number;
  displayed: number;
  hardFiltersApplied: string[];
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
  /** One-action recovery copy when every program was filtered out. */
  emptyRecoveryAction: string | null;
  catalogCheckedAt: string;
  dataSourceLabel: string;
  sourceMode: OperatorSourceMode;
  selectionExplanation: Top25SelectionExplanation | null;
  diagnostics: PublicPreviewDiagnostics;
};

export const PUBLIC_PREVIEW_DATA_SOURCE_LABEL = PUBLIC_MATCHER_DATA_SOURCE_LABEL;

/**
 * Weighted scoring factors (documented for transparency).
 * Level match is a hard filter when levels are selected; scores differentiate
 * remaining programs. Tie-breaker: organizationName ascending (localeCompare).
 */
export const PUBLIC_PREVIEW_SCORE_WEIGHTS = {
  stateMatch: 40,
  questionnairePath: 15,
  staffDirectoryPath: 10,
  programPagePath: 5,
  confidenceHigh: 10,
  confidenceMedium: 5,
  conferenceKnown: 5,
  recheckPenalty: -10,
  baseLevelEligible: 30,
} as const;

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

const FIT_TIER_LABELS: Record<PublicPreviewFitTier, string> = {
  strong_match: "Strong match",
  solid_match: "Solid match",
  exploratory_match: "Exploratory match",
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

function normalizeList(values: readonly string[] | null | undefined): string[] {
  if (!Array.isArray(values)) return [];
  return values.map((v) => (typeof v === "string" ? v.trim() : "")).filter(Boolean);
}

function footballTypeHardMatch(
  row: FootballOpportunityPreview,
  requested: string,
): boolean {
  if (!requested || requested === "both") return true;
  return row.footballType === requested || row.footballType === "both";
}

function scoreProgram(
  row: FootballOpportunityPreview,
  matchedState: boolean,
): number {
  let score = PUBLIC_PREVIEW_SCORE_WEIGHTS.baseLevelEligible;
  if (matchedState) score += PUBLIC_PREVIEW_SCORE_WEIGHTS.stateMatch;
  if (row.bestContactPathType === "recruiting_questionnaire") {
    score += PUBLIC_PREVIEW_SCORE_WEIGHTS.questionnairePath;
  } else if (row.bestContactPathType === "staff_directory") {
    score += PUBLIC_PREVIEW_SCORE_WEIGHTS.staffDirectoryPath;
  } else {
    score += PUBLIC_PREVIEW_SCORE_WEIGHTS.programPagePath;
  }
  if (row.confidenceLabel === "high") {
    score += PUBLIC_PREVIEW_SCORE_WEIGHTS.confidenceHigh;
  } else if (row.confidenceLabel === "medium") {
    score += PUBLIC_PREVIEW_SCORE_WEIGHTS.confidenceMedium;
  }
  if (row.conference) score += PUBLIC_PREVIEW_SCORE_WEIGHTS.conferenceKnown;
  if (row.recheckNeeded) score += PUBLIC_PREVIEW_SCORE_WEIGHTS.recheckPenalty;
  return Math.max(0, Math.min(100, score));
}

function fitTierFor(score: number, matchedState: boolean): PublicPreviewFitTier {
  if (score >= 80 && matchedState) return "strong_match";
  if (score >= 55) return "solid_match";
  return "exploratory_match";
}

function buildWhyItMayFit(
  row: FootballOpportunityPreview,
  matchedLevel: boolean,
  matchedState: boolean,
  position: string,
): string {
  const reasons: string[] = [];
  if (matchedLevel && row.divisionLabel) {
    reasons.push(`Matches your selected competition level (${row.divisionLabel})`);
  } else if (row.divisionLabel) {
    reasons.push(`${row.divisionLabel} program`);
  }
  if (matchedState && row.state) {
    reasons.push(`located in ${row.state}, one of your selected regions`);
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
  const sentence = `${reasons.join("; ")}.`;
  return position
    ? `${sentence} Fit for ${position} is not scored — depth chart and position need are not in public data.`
    : sentence;
}

function buildStillUnknown(
  row: FootballOpportunityPreview,
  position: string,
  now: Date,
): string {
  const unknowns: string[] = [];
  unknowns.push(
    position
      ? `whether this program is recruiting ${position} for your class`
      : "whether this program is recruiting your position for your class",
  );
  unknowns.push("roster or academic-fit information still needs verification");
  unknowns.push("current scholarship, roster, or walk-on availability");
  if (row.bestContactPathType !== "recruiting_questionnaire") {
    unknowns.push("which staff member handles recruiting in your region");
  }
  const effective = agePublicVerificationStatus(
    row.verificationStatus,
    row.lastVerifiedAt,
    now,
  );
  if (row.recheckNeeded || effective === "needs_recheck") {
    unknowns.push("whether the published contact path is still current");
  }
  return `Information needed: ${unknowns.join("; ")}.`;
}

function buildCaution(
  row: FootballOpportunityPreview,
  matchedState: boolean,
  statesSelected: boolean,
  now: Date,
): string | null {
  const cautions: string[] = [];
  if (statesSelected && !matchedState) {
    cautions.push("Outside your selected regions — kept as a level match only.");
  }
  const effective = agePublicVerificationStatus(
    row.verificationStatus,
    row.lastVerifiedAt,
    now,
  );
  if (row.recheckNeeded || effective === "needs_recheck") {
    const checked = row.lastVerifiedAt.trim();
    cautions.push(
      checked
        ? `Source checked ${checked}. Recheck the official page before relying on this path.`
        : "Published contact path may need a fresh check before you rely on it.",
    );
  }
  if (row.confidenceLabel === "low") {
    cautions.push("Source confidence is lower than other programs in this set.");
  }
  return cautions.length > 0 ? cautions.join(" ") : null;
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
 * Rank deterministically: higher fit score first, then state match, then name.
 * Documented tie-breaker: organizationName localeCompare (ascending).
 */
function compareScored(
  a: { score: number; state: boolean; row: FootballOpportunityPreview },
  b: { score: number; state: boolean; row: FootballOpportunityPreview },
): number {
  if (a.score !== b.score) return b.score - a.score;
  if (a.state !== b.state) return a.state ? -1 : 1;
  return a.row.organizationName.localeCompare(b.row.organizationName);
}

export function buildPublicPreview(
  intake: PublicPreviewIntake,
  catalog: readonly FootballOpportunityPreview[] = PUBLIC_COLLEGE_OPPORTUNITIES,
  now: Date = new Date(),
): PublicPreviewResult {
  const desiredLevels = normalizeList(intake.desiredLevels);
  const states = normalizeList(intake.statesRegions).map((s) => s.toUpperCase());
  const footballType = (intake.footballType ?? "").trim();
  const position = (intake.position ?? "").trim().toUpperCase();

  const supported = new Set<string>(PUBLIC_PREVIEW_SUPPORTED_LEVELS);
  const requestedSupported = desiredLevels.filter((level) => supported.has(level));
  const unsupportedLevels = desiredLevels.filter((level) => !supported.has(level));

  const hardFiltersApplied: string[] = [];
  const programsEntering = catalog.length;

  // Hard exclusions only when the athlete selected them.
  let pool = catalog.slice();
  if (footballType && footballType !== "both") {
    hardFiltersApplied.push(`football_type=${footballType}`);
    pool = pool.filter((row) => footballTypeHardMatch(row, footballType));
  }
  if (requestedSupported.length > 0) {
    hardFiltersApplied.push(`desired_levels=${requestedSupported.join(",")}`);
    pool = pool.filter((row) => requestedSupported.includes(levelKeyFor(row)));
  } else if (desiredLevels.length > 0 && requestedSupported.length === 0) {
    hardFiltersApplied.push("desired_levels=unsupported_only");
    pool = [];
  }

  const excludedByLevel = programsEntering - (footballType && footballType !== "both" ? pool.length : programsEntering);
  const beforeState = pool.length;
  if (states.length > 0) {
    hardFiltersApplied.push(`states=${states.join(",")}`);
    pool = pool.filter((row) => Boolean(row.state) && states.includes(String(row.state).toUpperCase()));
  }
  const excludedByState = beforeState - pool.length;

  const survivingHardFilters = pool.length;

  const scored = pool.map((row) => {
    const levelKey = levelKeyFor(row);
    const matchedLevel =
      requestedSupported.length === 0 || requestedSupported.includes(levelKey);
    const matchedState =
      states.length > 0 && Boolean(row.state) && states.includes(row.state as string);
    const score = scoreProgram(row, matchedState);
    return { row, level: matchedLevel, state: matchedState, score };
  });

  scored.sort(compareScored);
  const stratified = stratifiedSelectTop25(
    scored.map((item) => ({
      row: item.row,
      score: item.score,
      matchedState: item.state,
      matchedLevel: item.level,
      levelKey: item.row.divisionLabel ? levelKeyFor(item.row) : "unknown",
      stateKey: (item.row.state ?? "unknown").toUpperCase(),
    })),
    intake,
  );
  const selected = stratified.selected;
  stratified.explanation.excludedByState = excludedByState;
  stratified.explanation.excludedByLevel = Math.max(0, excludedByLevel);

  const targets: PublicPreviewTarget[] = selected
    .map(({ row, matchedLevel: level, matchedState: state, score }) => {
      const tier = fitTierFor(score, state);
      return {
        id: row.id,
        organizationName: row.organizationName,
        divisionLabel: row.divisionLabel ?? "College football program",
        locationLabel:
          [row.state, row.conference].filter(Boolean).join(" · ") ||
          "Location not published",
        fitScore: score,
        fitTier: tier,
        fitTierLabel: FIT_TIER_LABELS[tier],
        whyItMayFit: buildWhyItMayFit(row, level, state, position),
        caution: buildCaution(row, state, states.length > 0, now),
        stillUnknown: buildStillUnknown(row, position, now),
        nextAction: buildNextAction(row),
        contactPathLabel: row.contactType,
        verificationLabel: publicVerificationClaim(
          row.lastVerifiedLabel,
          row.verificationStatus,
          agePublicVerificationStatus(row.verificationStatus, row.lastVerifiedAt, now),
          row.lastVerifiedAt,
        ),
        sourceUrl: row.sourceUrl,
        sourceCheckedAt: row.lastVerifiedAt,
        dataStatusLabel: PUBLIC_PREVIEW_DATA_SOURCE_LABEL,
        matchedOnState: state,
        matchedOnLevel: level,
      };
    });

  const unsupportedNote =
    unsupportedLevels.length > 0
      ? ` Public registry coverage is college-only right now, so ${unsupportedLevels
          .map((l) => LEVEL_LABELS[l] ?? l)
          .join(", ")} is not included in this preview.`
      : "";

  const diagnostics: PublicPreviewDiagnostics = {
    programsEntering,
    survivingHardFilters,
    receivingScores: scored.length,
    displayed: targets.length,
    hardFiltersApplied,
  };

  if (targets.length === 0) {
    const filterExplain =
      hardFiltersApplied.length > 0
        ? ` Restrictive filters applied: ${hardFiltersApplied.join("; ")}.`
        : "";
    return {
      mode: "empty",
      targets: [],
      totalMatches: 0,
      limit: PUBLIC_PREVIEW_TARGET_LIMIT,
      unsupportedLevels,
      summary: "",
      emptyStateMessage:
        `No real college programs in the public registry match these filters yet. We will not invent schools to fill the gap.${filterExplain}${unsupportedNote} Widen your level or football-type selection, revise your answers, or browse the full public board.`,
      emptyRecoveryAction: "Adjust selected states or competition levels, or revise intake",
      catalogCheckedAt: PUBLIC_COLLEGE_CATALOG_CHECKED_AT,
      dataSourceLabel: PUBLIC_PREVIEW_DATA_SOURCE_LABEL,
      sourceMode: "completed_empty",
      selectionExplanation: stratified.explanation,
      diagnostics,
    };
  }

  const stateMatches = targets.filter((t) => t.matchedOnState).length;
  const summary =
    `${scored.length} real college football programs match your filters; showing ${targets.length}.` +
    (states.length > 0
      ? ` Selected states are a hard filter. ${stateMatches} displayed programs are in ${states.join(", ")}.`
      : " No region preference was set, so ranking uses level eligibility and public-source evidence.") +
    (stratified.explanation.stratified
      ? " Selection rotated through populated state and level buckets before filling remaining slots."
      : "") +
    (stratified.explanation.fewerThan25Reason ? ` ${stratified.explanation.fewerThan25Reason}` : "") +
    unsupportedNote;

  return {
    mode: "preview",
    targets,
    totalMatches: scored.length,
    limit: PUBLIC_PREVIEW_TARGET_LIMIT,
    unsupportedLevels,
    summary,
    emptyStateMessage: null,
    emptyRecoveryAction: null,
    catalogCheckedAt: PUBLIC_COLLEGE_CATALOG_CHECKED_AT,
    dataSourceLabel: PUBLIC_PREVIEW_DATA_SOURCE_LABEL,
    sourceMode: "public_matcher",
    selectionExplanation: stratified.explanation,
    diagnostics,
  };
}
