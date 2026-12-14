/**
 * Pure filter / reset / label helpers for the public Recruiting Board.
 * Uses the static Football Opportunity Graph preview — public-source only.
 * Never invents athlete, school fit, or recruiter traction data.
 */

import {
  ATHLETE_READY_PREVIEW,
  FOOTBALL_OPPORTUNITY_GRAPH_DISCLAIMER,
  OPPORTUNITY_LEVEL_FILTERS,
  VERIFICATION_STATUS_LABELS,
  type ContactVerificationStatus,
  type FootballOpportunityPreview,
  type OpportunityLevelFilter,
} from "@/lib/athlete-houze/football-opportunity-graph";
import { PUBLIC_COLLEGE_OPPORTUNITIES } from "@/lib/athlete-houze/public-college-opportunities";
import {
  agePublicVerificationStatus,
  publicVerificationClaim,
} from "./public-verification-age";

export type PublicBoardFootballTypeFilter = "all" | "tackle" | "flag" | "both";
export type PublicBoardLevelFilter = OpportunityLevelFilter | "all";
export type PublicBoardVerificationFilter =
  | "all"
  | ContactVerificationStatus;

export type PublicBoardFilters = {
  level: PublicBoardLevelFilter;
  footballType: PublicBoardFootballTypeFilter;
  verification: PublicBoardVerificationFilter;
};

export const PUBLIC_BOARD_DEFAULT_FILTERS: PublicBoardFilters = {
  level: "all",
  footballType: "all",
  verification: "all",
};

export const PUBLIC_BOARD_DATA_LABEL = "Public source" as const;
export const PUBLIC_BOARD_UNKNOWN_LABEL = "Information needed" as const;
export const PUBLIC_BOARD_PROJECTION_LABEL = "Projection" as const;

export const PUBLIC_BOARD_COPY = {
  title: "Recruiting Board",
  subtitle:
    "Browse public-source football opportunities, understand why a path may fit, see what information is still needed, and take a clear next step — without automated outreach.",
  whatItDoes:
    "The Recruiting Board helps athletes and parents filter college and pathway opportunities from verified public sources, see honest fit notes, and run a short progressive intake for a session-only ranked preview from the same public registry.",
  disclaimer: FOOTBALL_OPPORTUNITY_GRAPH_DISCLAIMER,
  noOutreach:
    "Athlete Houze never emails or texts coaches for you. Draft-only or manual next steps stay under your control.",
  manualBeta:
    "Private beta onboarding is manual and human-reviewed. Request onboarding below when you are ready.",
  savingUnavailable:
    "Signed-out answers stay on this device only. Create an account to keep public board results, research saves, and your shortlist.",
  authenticatedPublicBoard:
    "This public-source board is saved to your signed-in account. Passport, private family notes, and athlete-owned Autopilot stay locked until legal setup and athlete ownership are complete.",
  buildsUnavailable:
    "Personalized preview matching is temporarily unavailable in this beta environment. You can still browse public-source opportunities below and request manual beta onboarding.",
  sessionOnly:
    "Signed-out answers are used for this browser session only. Sign in to keep this public board on your account.",
} as const;

export const PUBLIC_BOARD_LEVEL_OPTIONS: {
  value: PublicBoardLevelFilter;
  label: string;
}[] = [
  { value: "all", label: "All levels" },
  ...OPPORTUNITY_LEVEL_FILTERS.map((row) => ({
    value: row.id as PublicBoardLevelFilter,
    label: row.label,
  })),
];

export const PUBLIC_BOARD_FOOTBALL_TYPE_OPTIONS: {
  value: PublicBoardFootballTypeFilter;
  label: string;
}[] = [
  { value: "all", label: "All types" },
  { value: "tackle", label: "Tackle" },
  { value: "flag", label: "Flag" },
  { value: "both", label: "Tackle + Flag" },
];

export const PUBLIC_BOARD_VERIFICATION_OPTIONS: {
  value: PublicBoardVerificationFilter;
  label: string;
}[] = [
  { value: "all", label: "All statuses" },
  ...Object.entries(VERIFICATION_STATUS_LABELS).map(([value, meta]) => ({
    value: value as PublicBoardVerificationFilter,
    label: meta.label,
  })),
];

export type PublicBoardOpportunityCard = {
  id: string;
  organizationName: string;
  levelLabel: string;
  footballTypeLabel: string;
  contactPathLabel: string;
  verificationLabel: string;
  confidenceLabel: string;
  sourceUrl: string | null;
  notes: string;
  /** Human-readable caution text, or null when there is nothing meaningful to say. */
  warnings: string | null;
  nextAction: string;
  dataLabel: typeof PUBLIC_BOARD_DATA_LABEL;
  /** Athlete-readable descriptions of what is still unknown — never field names. */
  unknownFields: string[];
  fitSummary: string;
  /** Division / governing body, when the registry records one. */
  divisionLabel: string | null;
  locationLabel: string | null;
  lastVerifiedLabel: string | null;
};

/**
 * What an athlete would actually need to look up, phrased for a reader.
 * Internal property names must never reach the UI.
 */
const UNKNOWN_FIELD_LABELS = {
  notes: "Why this program may fit",
  warnings: "Cautions to check",
  sourceUrl: "Official public source link",
  contactPath: "Best contact path",
  lastVerified: "Source verification date",
} as const;

function levelLabel(level: OpportunityLevelFilter): string {
  return (
    OPPORTUNITY_LEVEL_FILTERS.find((row) => row.id === level)?.label ??
    PUBLIC_BOARD_UNKNOWN_LABEL
  );
}

function footballTypeLabel(
  type: FootballOpportunityPreview["footballType"],
): string {
  if (type === "tackle") return "Tackle";
  if (type === "flag") return "Flag";
  if (type === "both") return "Tackle + Flag";
  return PUBLIC_BOARD_UNKNOWN_LABEL;
}

function presentOrUnknown(value: string): string {
  const trimmed = value.trim();
  return trimmed || PUBLIC_BOARD_UNKNOWN_LABEL;
}

/**
 * Map a public-source preview row into a display card.
 * Unknown / empty fields surface as "Information needed" — never invented.
 */
export function toPublicBoardOpportunityCard(
  row: FootballOpportunityPreview,
  now: Date = new Date(),
): PublicBoardOpportunityCard {
  const effectiveStatus = agePublicVerificationStatus(
    row.verificationStatus,
    row.lastVerifiedAt,
    now,
  );
  const verificationClaim = publicVerificationClaim(
    row.lastVerifiedLabel,
    row.verificationStatus,
    effectiveStatus,
    row.lastVerifiedAt,
  );
  // "Cautions to check" is only unknown when a row has no notes either — an
  // opportunity with a clean, verified path legitimately has nothing to warn about.
  const unknownFields: string[] = [];
  if (!row.notes.trim()) unknownFields.push(UNKNOWN_FIELD_LABELS.notes);
  if (!row.notes.trim() && !row.warnings.trim()) {
    unknownFields.push(UNKNOWN_FIELD_LABELS.warnings);
  }
  if (!row.sourceUrl.trim()) unknownFields.push(UNKNOWN_FIELD_LABELS.sourceUrl);
  if (!row.bestContactPathType.trim()) {
    unknownFields.push(UNKNOWN_FIELD_LABELS.contactPath);
  }
  if (!verificationClaim.trim()) {
    unknownFields.push(UNKNOWN_FIELD_LABELS.lastVerified);
  }

  const verificationMeta = VERIFICATION_STATUS_LABELS[effectiveStatus];
  const fitParts = [
    row.notes.trim() || null,
    row.contactType.trim() ? `Contact path: ${row.contactType.trim()}` : null,
    verificationClaim.trim() ? `Source check: ${verificationClaim.trim()}` : null,
  ].filter(Boolean);

  const locationLabel =
    [row.state?.trim(), row.conference?.trim()].filter(Boolean).join(" · ") || null;

  return {
    id: row.id,
    organizationName: presentOrUnknown(row.organizationName),
    levelLabel: levelLabel(row.opportunityLevel),
    footballTypeLabel: footballTypeLabel(row.footballType),
    contactPathLabel: presentOrUnknown(
      row.bestContactPathType.replace(/_/g, " "),
    ),
    verificationLabel: verificationMeta?.label ?? PUBLIC_BOARD_UNKNOWN_LABEL,
    confidenceLabel: row.confidenceLabel || PUBLIC_BOARD_UNKNOWN_LABEL,
    sourceUrl: row.sourceUrl.trim() || null,
    notes: presentOrUnknown(row.notes),
    warnings: row.warnings.trim() || null,
    nextAction:
      row.recheckNeeded || effectiveStatus === "needs_recheck"
        ? "Recheck the official public source before any individual outreach."
        : "Open the official public source, then decide if this path belongs on your shortlist.",
    dataLabel: PUBLIC_BOARD_DATA_LABEL,
    unknownFields,
    fitSummary: fitParts.join(" · ") || PUBLIC_BOARD_UNKNOWN_LABEL,
    divisionLabel: row.divisionLabel?.trim() || null,
    locationLabel,
    lastVerifiedLabel: verificationClaim.trim() || null,
  };
}

export function resetPublicBoardFilters(): PublicBoardFilters {
  return { ...PUBLIC_BOARD_DEFAULT_FILTERS };
}

export function filtersAreDefault(filters: PublicBoardFilters): boolean {
  return (
    filters.level === PUBLIC_BOARD_DEFAULT_FILTERS.level &&
    filters.footballType === PUBLIC_BOARD_DEFAULT_FILTERS.footballType &&
    filters.verification === PUBLIC_BOARD_DEFAULT_FILTERS.verification
  );
}

export function filterPublicBoardOpportunities(
  rows: readonly FootballOpportunityPreview[],
  filters: PublicBoardFilters,
  now: Date = new Date(),
): FootballOpportunityPreview[] {
  return rows.filter((row) => {
    if (filters.level !== "all" && row.opportunityLevel !== filters.level) {
      return false;
    }
    if (
      filters.footballType !== "all" &&
      row.footballType !== filters.footballType
    ) {
      return false;
    }
    if (
      filters.verification !== "all" &&
      agePublicVerificationStatus(row.verificationStatus, row.lastVerifiedAt, now) !==
        filters.verification
    ) {
      return false;
    }
    return true;
  });
}

/**
 * Athlete-ready public-source rows used as the public board catalog:
 * the hand-maintained pathway rows plus every re-checked college program from
 * the generated registry projection.
 */
export function getPublicBoardCatalog(): FootballOpportunityPreview[] {
  const seen = new Set<string>();
  return [...ATHLETE_READY_PREVIEW, ...PUBLIC_COLLEGE_OPPORTUNITIES].filter((row) => {
    if (
      row.verificationStatus === "do_not_use" ||
      row.verificationStatus === "stale"
    ) {
      return false;
    }
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}

export function buildPublicBoardCards(
  filters: PublicBoardFilters,
  catalog: readonly FootballOpportunityPreview[] = getPublicBoardCatalog(),
  now: Date = new Date(),
): PublicBoardOpportunityCard[] {
  return filterPublicBoardOpportunities(catalog, filters, now).map((row) =>
    toPublicBoardOpportunityCard(row, now),
  );
}
