import type {
  AthleteDataVisibility,
  AthleteGraphDomain,
} from "@/db/schema/athlete-graph";

export type TrendDirection = "up" | "flat" | "down" | "insufficient_data";

export interface TrendObservationPoint {
  id: string;
  athleteId: string;
  domain: AthleteGraphDomain;
  attributeDefinitionId: string;
  attributeKey?: string | null;
  valueNumber: number | null;
  observedAt: Date;
  visibility: AthleteDataVisibility;
  archivedAt?: Date | null;
}

export interface ComputedTrend {
  athleteId: string;
  domain: AthleteGraphDomain;
  attributeDefinitionId: string;
  attributeKey: string | null;
  visibility: AthleteDataVisibility;
  direction: TrendDirection;
  scoreDelta: number | null;
  sampleCount: number;
  observationIds: string[];
  windowStart: Date;
  windowEnd: Date;
}

const FLAT_EPSILON = 0.05;

/**
 * Pure trend computation over numeric observations.
 * Never invents deltas when sample_count < 2.
 */
export function computeNumericTrend(input: {
  athleteId: string;
  domain: AthleteGraphDomain;
  attributeDefinitionId: string;
  attributeKey?: string | null;
  points: readonly TrendObservationPoint[];
  windowStart: Date;
  windowEnd: Date;
  visibility: AthleteDataVisibility;
}): ComputedTrend {
  const points = [...input.points]
    .filter(
      (p) =>
        p.athleteId === input.athleteId &&
        p.domain === input.domain &&
        p.attributeDefinitionId === input.attributeDefinitionId &&
        !p.archivedAt &&
        p.valueNumber != null &&
        p.observedAt >= input.windowStart &&
        p.observedAt <= input.windowEnd,
    )
    .sort((a, b) => a.observedAt.getTime() - b.observedAt.getTime());

  if (points.length < 2) {
    return {
      athleteId: input.athleteId,
      domain: input.domain,
      attributeDefinitionId: input.attributeDefinitionId,
      attributeKey: input.attributeKey ?? null,
      visibility: input.visibility,
      direction: "insufficient_data",
      scoreDelta: null,
      sampleCount: points.length,
      observationIds: points.map((p) => p.id),
      windowStart: input.windowStart,
      windowEnd: input.windowEnd,
    };
  }

  const first = points[0]!.valueNumber!;
  const last = points[points.length - 1]!.valueNumber!;
  const scoreDelta = last - first;
  let direction: TrendDirection = "flat";
  if (scoreDelta > FLAT_EPSILON) direction = "up";
  else if (scoreDelta < -FLAT_EPSILON) direction = "down";

  return {
    athleteId: input.athleteId,
    domain: input.domain,
    attributeDefinitionId: input.attributeDefinitionId,
    attributeKey: input.attributeKey ?? null,
    visibility: input.visibility,
    direction,
    scoreDelta,
    sampleCount: points.length,
    observationIds: points.map((p) => p.id),
    windowStart: input.windowStart,
    windowEnd: input.windowEnd,
  };
}
