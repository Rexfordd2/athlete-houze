import {
  FOOTBALL_TAXONOMY_VERSION,
  isFootballTaxonomyKey,
  parseFootballPositionId,
} from "../taxonomy-v1";
import { resolveFootballIdentityQuestions } from "./questions";
import {
  FOOTBALL_IDENTITY_PROFILE_VERSION,
  isFootballIdentityEvidenceState,
  parseFootballIdentityRating,
  type FootballIdentityOwner,
  type FootballIdentityProfile,
  type FootballIdentityRating,
  type FootballIdentityRatingPatch,
  type SaveFootballIdentityInput,
} from "./types";

export class FootballIdentityValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FootballIdentityValidationError";
  }
}

export class FootballIdentityOwnershipError extends Error {
  constructor(message = "Football Identity is not available for this athlete.") {
    super(message);
    this.name = "FootballIdentityOwnershipError";
  }
}

export function normalizeFootballIdentityOwner(input: {
  athleteId?: string | null;
  sessionId?: string | null;
}): FootballIdentityOwner {
  const athleteId = input.athleteId?.trim() || null;
  const sessionId = input.sessionId?.trim() || null;
  if (!athleteId && !sessionId) {
    throw new FootballIdentityValidationError(
      "Football Identity requires an athlete or recruiting session owner.",
    );
  }
  return { athleteId, sessionId };
}

export function ownersMatch(a: FootballIdentityOwner, b: FootballIdentityOwner): boolean {
  if (a.athleteId && b.athleteId) return a.athleteId === b.athleteId;
  if (a.athleteId || b.athleteId) return a.athleteId === b.athleteId;
  return Boolean(a.sessionId) && a.sessionId === b.sessionId;
}

export function assertFootballIdentityOwner(
  profile: FootballIdentityProfile,
  owner: FootballIdentityOwner,
): void {
  if (!ownersMatch({ athleteId: profile.athleteId, sessionId: profile.sessionId }, owner)) {
    throw new FootballIdentityOwnershipError();
  }
}

function uniquePositions(values: Array<string | null | undefined>, exclude?: string | null) {
  const out: NonNullable<ReturnType<typeof parseFootballPositionId>>[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    const parsed = parseFootballPositionId(value);
    if (!parsed || parsed === exclude || seen.has(parsed)) continue;
    seen.add(parsed);
    out.push(parsed);
  }
  return out;
}

export function parseFootballIdentityRatingPatch(
  patch: FootballIdentityRatingPatch,
  nowIso: string,
): FootballIdentityRating {
  if (!isFootballTaxonomyKey(patch.taxonomyKey)) {
    throw new FootballIdentityValidationError(`Unknown taxonomy key ${patch.taxonomyKey}`);
  }
  const rating = parseFootballIdentityRating(patch.rating);
  if (rating == null) {
    throw new FootballIdentityValidationError("Football Identity ratings must be integers 0–5.");
  }
  const evidenceState = patch.evidenceState ?? "self_declared";
  if (!isFootballIdentityEvidenceState(evidenceState)) {
    throw new FootballIdentityValidationError("Invalid Football Identity evidence state.");
  }
  return {
    taxonomyKey: patch.taxonomyKey,
    rating,
    evidenceState,
    updatedAt: nowIso,
  };
}

export function mergeFootballIdentityRatings(
  existing: FootballIdentityRating[],
  patches: FootballIdentityRatingPatch[],
  nowIso: string,
): FootballIdentityRating[] {
  const byKey = new Map(existing.map((row) => [row.taxonomyKey, row]));
  for (const patch of patches) {
    const next = parseFootballIdentityRatingPatch(patch, nowIso);
    const prev = byKey.get(next.taxonomyKey);
    byKey.set(next.taxonomyKey, {
      ...next,
      updatedAt: nowIso,
      evidenceState: patch.evidenceState ?? prev?.evidenceState ?? "self_declared",
    });
  }
  return [...byKey.values()].sort((a, b) => a.taxonomyKey.localeCompare(b.taxonomyKey));
}

export function emptyFootballIdentityProfile(
  owner: FootballIdentityOwner,
  nowIso = new Date().toISOString(),
): FootballIdentityProfile {
  return {
    id: globalThis.crypto.randomUUID(),
    athleteId: owner.athleteId,
    sessionId: owner.sessionId,
    primaryPosition: null,
    secondaryPositions: [],
    includeSpecialTeams: false,
    taxonomyVersion: FOOTBALL_TAXONOMY_VERSION,
    profileVersion: FOOTBALL_IDENTITY_PROFILE_VERSION,
    ratings: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function applyFootballIdentitySave(
  existing: FootballIdentityProfile | null,
  input: SaveFootballIdentityInput,
  now = new Date(),
): FootballIdentityProfile {
  const owner = normalizeFootballIdentityOwner(input);
  const nowIso = now.toISOString();
  if (existing) assertFootballIdentityOwner(existing, owner);

  const primaryPosition =
    input.primaryPosition === undefined
      ? (existing?.primaryPosition ?? null)
      : parseFootballPositionId(input.primaryPosition);

  if (typeof input.primaryPosition === "string" && input.primaryPosition.trim() && !primaryPosition) {
    throw new FootballIdentityValidationError("Unknown primary position.");
  }

  const secondaryPositions =
    input.secondaryPositions === undefined
      ? (existing?.secondaryPositions ?? [])
      : uniquePositions(input.secondaryPositions, primaryPosition);

  const includeSpecialTeams =
    input.includeSpecialTeams ?? existing?.includeSpecialTeams ?? false;

  const questions = resolveFootballIdentityQuestions({
    primaryPosition,
    secondaryPositions,
    includeSpecialTeams,
  });
  const allowedKeys = new Set(questions.concepts.map((concept) => concept.key));

  for (const patch of input.ratings ?? []) {
    if (primaryPosition && !allowedKeys.has(patch.taxonomyKey)) {
      throw new FootballIdentityValidationError(
        `Taxonomy key ${patch.taxonomyKey} is not applicable to the selected positions.`,
      );
    }
    if (!patch.taxonomyKey.includes(".")) {
      throw new FootballIdentityValidationError(`Unknown taxonomy key ${patch.taxonomyKey}`);
    }
  }

  const base = existing ?? emptyFootballIdentityProfile(owner, nowIso);
  return {
    ...base,
    athleteId: owner.athleteId ?? base.athleteId,
    sessionId: owner.sessionId ?? base.sessionId,
    primaryPosition,
    secondaryPositions,
    includeSpecialTeams,
    taxonomyVersion: FOOTBALL_TAXONOMY_VERSION,
    profileVersion: FOOTBALL_IDENTITY_PROFILE_VERSION,
    ratings: mergeFootballIdentityRatings(base.ratings, input.ratings ?? [], nowIso),
    updatedAt: nowIso,
  };
}

export function ratingMap(profile: FootballIdentityProfile): Map<string, FootballIdentityRating> {
  return new Map(profile.ratings.map((row) => [row.taxonomyKey, row]));
}

export function publicFootballIdentityView(profile: FootballIdentityProfile) {
  const questions = resolveFootballIdentityQuestions({
    primaryPosition: profile.primaryPosition,
    secondaryPositions: profile.secondaryPositions,
    includeSpecialTeams: profile.includeSpecialTeams,
  });
  return {
    id: profile.id,
    athleteId: profile.athleteId,
    sessionId: profile.sessionId,
    primaryPosition: profile.primaryPosition,
    secondaryPositions: profile.secondaryPositions,
    includeSpecialTeams: profile.includeSpecialTeams,
    taxonomyVersion: profile.taxonomyVersion,
    profileVersion: profile.profileVersion,
    ratings: profile.ratings,
    applicableKeys: questions.concepts.map((concept) => concept.key),
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  };
}
