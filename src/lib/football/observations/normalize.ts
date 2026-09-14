import { normalizeToken } from "@/lib/fitmap/engine/factor";
import {
  FOOTBALL_TAXONOMY_BY_KEY,
  getFootballTaxonomyConcept,
  type FootballTaxonomyConcept,
} from "../taxonomy-v1";

const SAFE_ALIASES: Record<string, string> = {
  inside_zone: "run.inside_zone",
  insidezone: "run.inside_zone",
  iz: "run.inside_zone",
  wide_zone: "run.wide_zone",
  widezone: "run.wide_zone",
  outside_zone: "run.wide_zone",
  outsidezone: "run.wide_zone",
  oz: "run.wide_zone",
  shotgun: "formation.shotgun",
  under_center: "formation.under_center",
  undercenter: "formation.under_center",
  rpo: "pass.rpo",
  slot: "wr.slot",
  mesh: "pass.mesh_shallow",
  mesh_shallow: "pass.mesh_shallow",
};

/**
 * Deterministic normalization for unambiguous stored tags only.
 * Ambiguous terms are left unmapped rather than guessed.
 */
export function normalizeFootballObservationTag(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (FOOTBALL_TAXONOMY_BY_KEY.has(trimmed)) return trimmed;
  const token = normalizeToken(trimmed);
  if (FOOTBALL_TAXONOMY_BY_KEY.has(token)) return token;
  const aliased = SAFE_ALIASES[token];
  if (aliased) return aliased;
  const dotted = token.includes(".") ? token : null;
  if (dotted && FOOTBALL_TAXONOMY_BY_KEY.has(dotted)) return dotted;
  for (const concept of FOOTBALL_TAXONOMY_BY_KEY.values()) {
    if (concept.localKey === token) {
      // Ambiguous if multiple phases share the local key.
      const matches = [...FOOTBALL_TAXONOMY_BY_KEY.values()].filter((row) => row.localKey === token);
      if (matches.length === 1) return matches[0]!.key;
      return null;
    }
  }
  return null;
}

export function conceptFromObservationKey(key: string): FootballTaxonomyConcept | null {
  return getFootballTaxonomyConcept(key);
}

export const PROGRAM_USAGE_SCALE = {
  0: "Verified essentially absent",
  1: "Rare",
  2: "Limited",
  3: "Regular",
  4: "Heavy",
  5: "Identity / foundational",
} as const;

export function programUsageLabel(rating: number | null | undefined): string {
  if (rating == null) return "Unknown";
  return PROGRAM_USAGE_SCALE[rating as 0 | 1 | 2 | 3 | 4 | 5] ?? "Unknown";
}

export function isUnknownProgramUsage(rating: number | null | undefined): boolean {
  return rating == null;
}

export function isVerifiedAbsence(rating: number | null | undefined): boolean {
  return rating === 0;
}
