import type { FootballPositionId } from "../taxonomy-v1";
import { FOOTBALL_TAXONOMY_VERSION } from "../taxonomy-v1";

export const FOOTBALL_IDENTITY_PROFILE_VERSION = "football-identity-v1" as const;

export const FOOTBALL_IDENTITY_EVIDENCE_STATES = [
  "self_declared",
  "coach_confirmed",
  "film_observed",
  "verified",
] as const;

export type FootballIdentityEvidenceState =
  (typeof FOOTBALL_IDENTITY_EVIDENCE_STATES)[number];

export const FOOTBALL_IDENTITY_RATING_VALUES = [0, 1, 2, 3, 4, 5] as const;
export type FootballIdentityRatingValue = (typeof FOOTBALL_IDENTITY_RATING_VALUES)[number];

/**
 * 0 is UNKNOWN — not verified absence and not a poor-skill score.
 */
export const FOOTBALL_IDENTITY_SCALE = {
  0: {
    shortLabel: "Unknown",
    label: "Unknown / not enough exposure to answer",
  },
  1: {
    shortLabel: "Never",
    label: "Never / essentially not part of my role",
  },
  2: {
    shortLabel: "Limited",
    label: "Limited / situational or rarely used",
  },
  3: {
    shortLabel: "Regular",
    label: "Regular / meaningful part of my role",
  },
  4: {
    shortLabel: "Heavy",
    label: "Heavy / one of my primary responsibilities",
  },
  5: {
    shortLabel: "Identity",
    label: "Identity / foundational to how I am used",
  },
} as const;

export const FOOTBALL_IDENTITY_QUESTION_PROMPT =
  "How much has this been part of your actual game responsibility?";

export const FOOTBALL_IDENTITY_INTRO =
  "Football Identity records how you have actually been used — experience and responsibility, not talent, ability, or a scouting grade. 0 means unknown or not enough exposure to answer. Unknown is never treated as a weak skill.";

export type FootballIdentityOwner = {
  athleteId: string | null;
  sessionId: string | null;
};

export type FootballIdentityRating = {
  taxonomyKey: string;
  rating: FootballIdentityRatingValue;
  evidenceState: FootballIdentityEvidenceState;
  updatedAt: string;
};

export type FootballIdentityProfile = {
  id: string;
  athleteId: string | null;
  sessionId: string | null;
  primaryPosition: FootballPositionId | null;
  secondaryPositions: FootballPositionId[];
  includeSpecialTeams: boolean;
  taxonomyVersion: typeof FOOTBALL_TAXONOMY_VERSION;
  profileVersion: typeof FOOTBALL_IDENTITY_PROFILE_VERSION;
  ratings: FootballIdentityRating[];
  createdAt: string;
  updatedAt: string;
};

export type FootballIdentityRatingPatch = {
  taxonomyKey: string;
  rating: FootballIdentityRatingValue;
  evidenceState?: FootballIdentityEvidenceState;
};

export type SaveFootballIdentityInput = {
  athleteId?: string | null;
  sessionId?: string | null;
  primaryPosition?: FootballPositionId | null;
  secondaryPositions?: FootballPositionId[];
  includeSpecialTeams?: boolean;
  ratings?: FootballIdentityRatingPatch[];
};

export function isFootballIdentityEvidenceState(
  value: unknown,
): value is FootballIdentityEvidenceState {
  return (
    typeof value === "string" &&
    (FOOTBALL_IDENTITY_EVIDENCE_STATES as readonly string[]).includes(value)
  );
}

export function isUnknownAthleteRating(rating: number | null | undefined): boolean {
  return rating == null || rating === 0;
}

export function parseFootballIdentityRating(value: unknown): FootballIdentityRatingValue | null {
  if (typeof value !== "number" || !Number.isInteger(value)) return null;
  if (value < 0 || value > 5) return null;
  return value as FootballIdentityRatingValue;
}
