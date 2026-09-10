import { createHash } from "node:crypto";
import type {
  ContentAssetRow,
  PerformanceAssessmentRow,
  RecruitingTargetRow,
} from "./types";

const UNSPECIFIED_ARCHETYPE = new Set(["", "unspecified", "athlete"]);
const FILM_ATTRIBUTE_KEYS = new Set(["film_url"]);
const STRENGTH_ATTRIBUTE_KEYS = new Set(["athlete_strength"]);
const GOAL_ATTRIBUTE_KEYS = new Set(["development_goal"]);
const TESTING_ATTRIBUTE_KEYS = new Set([
  "forty_yard_s",
  "vertical_jump_in",
  "competition_stat",
]);
const BOARD_SCHOOL_SENTINEL_ID = "00000000-0000-4000-8000-000000000099";

export const PASSPORT_GRAPH_OBSERVATION_KEYS = [
  "athlete_strength",
  "development_goal",
  "film_url",
  "forty_yard_s",
  "vertical_jump_in",
  "competition_stat",
] as const;

export interface BoardTargetForScoring {
  id: string;
  organizationName: string;
  rank: number;
  fitReason?: string | null;
  doNotUseAt?: Date | null;
  rawSafeJson?: Record<string, unknown> | null;
}

export interface VoiceOrFilmObservation {
  id: string;
  attributeKey: string;
  valueText: string | null;
  observedAt: Date;
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/** Stable UUID for a board target id so scoring rows match recruiting_targets shape. */
export function scoringIdForBoardTarget(boardTargetId: string): string {
  const hex = createHash("sha1")
    .update(`passport-board-target:${boardTargetId}`)
    .digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Use a stored numeric fit only. Rank is not converted into a high fit
 * score — missing engine fit stays 0 and breadth still counts.
 */
export function boardFitScoreFromRaw(
  raw: Record<string, unknown> | null | undefined,
): number {
  if (!raw) return 0;
  const candidates = [raw.fitScore, raw.fit_score, raw.overallFitScore];
  for (const candidate of candidates) {
    if (typeof candidate === "number") return clampScore(candidate);
    if (typeof candidate === "string" && candidate.trim()) {
      const parsed = Number.parseFloat(candidate);
      if (Number.isFinite(parsed)) return clampScore(parsed);
    }
  }
  return 0;
}

export function canonicalArchetype(
  profileArchetype: string | null | undefined,
  positionCode: string | null | undefined,
): string {
  const raw = profileArchetype?.trim() ?? "";
  if (!UNSPECIFIED_ARCHETYPE.has(raw.toLowerCase())) return raw;
  return positionCode?.trim() || raw || "Athlete";
}

export function uniqueNonEmpty(values: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const trimmed = value?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

export function boardTargetsToRecruitingRows(
  athleteId: string,
  boardTargets: BoardTargetForScoring[],
  existingSchoolNames: readonly string[],
): RecruitingTargetRow[] {
  const existing = new Set(existingSchoolNames.map((name) => name.trim().toLowerCase()));
  const rows: RecruitingTargetRow[] = [];
  for (const target of boardTargets) {
    if (target.doNotUseAt) continue;
    const schoolName = target.organizationName.trim();
    if (!schoolName) continue;
    if (existing.has(schoolName.toLowerCase())) continue;
    existing.add(schoolName.toLowerCase());
    rows.push({
      id: scoringIdForBoardTarget(target.id),
      athleteId,
      schoolId: BOARD_SCHOOL_SENTINEL_ID,
      fitScore: boardFitScoreFromRaw(target.rawSafeJson),
      priority: target.rank > 0 && target.rank <= 8 ? "high" : "medium",
      status: "prospect",
      notes: target.fitReason?.trim() || null,
      createdAt: new Date(0),
      schoolName,
      offenseStyle: null,
    });
  }
  return rows;
}

export function voiceValuesFromObservations(
  observations: VoiceOrFilmObservation[],
): { strengths: string[]; goals: string[]; weaknesses: string[] } {
  const strengths: string[] = [];
  const goals: string[] = [];
  for (const row of observations) {
    const value = row.valueText?.trim();
    if (!value) continue;
    if (STRENGTH_ATTRIBUTE_KEYS.has(row.attributeKey)) strengths.push(value);
    if (GOAL_ATTRIBUTE_KEYS.has(row.attributeKey)) goals.push(value);
  }
  return {
    strengths: uniqueNonEmpty(strengths),
    goals: uniqueNonEmpty(goals),
    weaknesses: uniqueNonEmpty(goals),
  };
}

export function filmObservationsToContentAssets(
  athleteId: string,
  observations: VoiceOrFilmObservation[],
): ContentAssetRow[] {
  const assets: ContentAssetRow[] = [];
  for (const row of observations) {
    if (!FILM_ATTRIBUTE_KEYS.has(row.attributeKey)) continue;
    const url = row.valueText?.trim();
    if (!url || !/^https:\/\//i.test(url)) continue;
    assets.push({
      id: row.id,
      athleteId,
      assetType: "video",
      title: "Highlight or full-game film",
      description: "Athlete-reported film from Athlete Graph",
      url,
      status: "ready",
      createdAt: row.observedAt,
    });
  }
  return assets;
}

/**
 * Count self-reported testing observations as assessments for completeness.
 * The raw forty/vertical number is not converted into a 0–100 athletic score
 * and is never treated as a GameSpeed result.
 */
export function testingObservationsToAssessments(
  athleteId: string,
  observations: VoiceOrFilmObservation[],
): PerformanceAssessmentRow[] {
  const rows: PerformanceAssessmentRow[] = [];
  for (const row of observations) {
    if (!TESTING_ATTRIBUTE_KEYS.has(row.attributeKey)) continue;
    const value = row.valueText?.trim();
    if (!value) continue;
    const label = row.attributeKey.replace(/_/g, " ");
    rows.push({
      id: row.id,
      athleteId,
      assessmentType: "self_reported_testing",
      summary: `Athlete-reported ${label}: ${value}. Self-reported Graph evidence, not a GameSpeed or lab assessment.`,
      focusAreas: [label],
      score: null,
      assessedAt: row.observedAt,
      createdAt: row.observedAt,
    });
  }
  return rows;
}

export function mergeNewestFirst<T extends { id: string }>(
  existing: T[],
  extra: T[],
  dateOf: (row: T) => Date,
): T[] {
  const seen = new Set(existing.map((row) => row.id));
  const merged = [...existing];
  for (const row of extra) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    merged.push(row);
  }
  return merged.sort((a, b) => dateOf(b).getTime() - dateOf(a).getTime());
}
