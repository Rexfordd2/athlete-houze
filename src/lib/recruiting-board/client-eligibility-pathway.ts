import type { PathwaySummary } from "./types";

/** Scalar fields copied from the stored pathway summary. Operator prose stays out. */
export type StoredEligibilityPathway = {
  eligibilityNote?: string | null;
  verifiedRecommendationCount?: number | null;
  withheldCount?: number | null;
  best25Count?: number | null;
  additional75Count?: number | null;
};

export function parseStoredCount(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/**
 * Athlete-facing pathway fragment for a cold board paint.
 * Additional 75 bodies stay off this payload. The note explains a shorter board.
 */
export function clientEligibilityPathway(
  input: StoredEligibilityPathway | null | undefined,
): PathwaySummary | null {
  const note = input?.eligibilityNote?.trim();
  if (!note) return null;
  return {
    athleteId: "",
    best25Count: input?.best25Count ?? 0,
    additional75Count: input?.additional75Count ?? 0,
    fallbackCount: 0,
    nearbyCount: 0,
    remoteCount: 0,
    internationalCount: 0,
    flagAlternatives: 0,
    tackleAlternatives: 0,
    collegeAlternatives: 0,
    proofGaps: "",
    summary: "",
    ...(input?.verifiedRecommendationCount != null
      ? { verifiedRecommendationCount: input.verifiedRecommendationCount }
      : {}),
    ...(input?.withheldCount != null ? { withheldCount: input.withheldCount } : {}),
    eligibilityNote: note,
  };
}
