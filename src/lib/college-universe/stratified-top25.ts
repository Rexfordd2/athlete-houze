import type { FootballOpportunityPreview } from "@/lib/athlete-houze/football-opportunity-graph";
import type { PublicPreviewIntake } from "@/lib/recruiting-board/public-preview-match";

export const TOP25_LIMIT = 25;

export type Top25SelectionExplanation = {
  candidatesConsidered: number;
  excludedByState: number;
  excludedByLevel: number;
  excludedByStatus: number;
  includedPerState: Record<string, number>;
  includedPerDivision: Record<string, number>;
  unknownEvidenceCount: number;
  fewerThan25Reason: string | null;
  stratified: boolean;
};

export type ScoredFootballCandidate = {
  row: FootballOpportunityPreview;
  score: number;
  matchedState: boolean;
  matchedLevel: boolean;
  levelKey: string;
  stateKey: string;
};

function bump(map: Record<string, number>, key: string): void {
  map[key] = (map[key] ?? 0) + 1;
}

function levelKeyFor(row: FootballOpportunityPreview): string {
  const label = (row.divisionLabel ?? "").toLowerCase();
  if (label.includes("fbs")) return "college_fbs";
  if (label.includes("fcs")) return "college_fcs";
  if (label.includes("division ii") || label.includes("ncaa ii") || /\bii\b/.test(label)) {
    return "college_d2";
  }
  if (label.includes("division iii") || label.includes("ncaa iii") || /\biii\b/.test(label)) {
    return "college_d3";
  }
  if (label.includes("naia")) return "naia";
  if (label.includes("njcaa") || label.includes("junior college") || label.includes("juco")) {
    return "juco";
  }
  if (label.includes("cccaa") || label.includes("3c2a") || label.includes("california community")) {
    return "cccaa";
  }
  return "unknown";
}

/**
 * Rotate through populated state×level buckets, then fill remaining slots.
 * Does not invent programs or force empty buckets.
 */
export function stratifiedSelectTop25(
  scored: ScoredFootballCandidate[],
  intake: PublicPreviewIntake,
  limit = TOP25_LIMIT,
): { selected: ScoredFootballCandidate[]; explanation: Top25SelectionExplanation } {
  const states = (intake.statesRegions ?? []).map((value) => value.trim().toUpperCase()).filter(Boolean);
  const levels = (intake.desiredLevels ?? []).filter(Boolean);
  const multiBucket = (states.length > 1 || levels.length > 1) && scored.length > 0;
  const buckets = new Map<string, ScoredFootballCandidate[]>();
  for (const item of scored) {
    const key = `${item.stateKey}|${item.levelKey}`;
    const list = buckets.get(key) ?? [];
    list.push(item);
    buckets.set(key, list);
  }
  for (const list of buckets.values()) {
    list.sort((a, b) => b.score - a.score || a.row.organizationName.localeCompare(b.row.organizationName));
  }

  const selected: ScoredFootballCandidate[] = [];
  const seen = new Set<string>();
  const keys = [...buckets.keys()].sort();
  if (multiBucket) {
    let added = true;
    while (selected.length < limit && added) {
      added = false;
      for (const key of keys) {
        if (selected.length >= limit) break;
        const next = (buckets.get(key) ?? []).find((item) => !seen.has(item.row.id));
        if (!next) continue;
        seen.add(next.row.id);
        selected.push(next);
        added = true;
      }
    }
  }
  for (const item of scored) {
    if (selected.length >= limit) break;
    if (seen.has(item.row.id)) continue;
    seen.add(item.row.id);
    selected.push(item);
  }

  const includedPerState: Record<string, number> = {};
  const includedPerDivision: Record<string, number> = {};
  for (const item of selected) {
    bump(includedPerState, item.stateKey || "unknown");
    bump(includedPerDivision, item.levelKey);
  }

  const fewerThan25Reason =
    selected.length < limit
      ? `Only ${selected.length} verified football programs qualified after hard eligibility filters.`
      : null;

  return {
    selected,
    explanation: {
      candidatesConsidered: scored.length,
      excludedByState: 0,
      excludedByLevel: 0,
      excludedByStatus: 0,
      includedPerState,
      includedPerDivision,
      unknownEvidenceCount: scored.filter((item) => !item.row.lastVerifiedAt).length,
      fewerThan25Reason,
      stratified: multiBucket,
    },
  };
}

export function levelKeyForProgram(row: FootballOpportunityPreview): string {
  return levelKeyFor(row);
}
