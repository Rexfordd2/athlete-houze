import type {
  AthleteDataVisibility,
  AthleteGraphDomain,
} from "@/db/schema/athlete-graph";
import {
  athleteDataVisibilities,
  athleteGraphDomains,
} from "@/db/schema/athlete-graph";

export const ATHLETE_GRAPH_DOMAINS = athleteGraphDomains;
export const ATHLETE_DATA_VISIBILITIES = athleteDataVisibilities;

export type GraphAudience =
  | "athlete_self"
  | "guardian"
  | "coach"
  | "trainer"
  | "operator"
  | "passport_share"
  | "support_team_sheet"
  | "public_anonymous";

/** Deny-by-default read scopes per audience. */
export const AUDIENCE_READ_SCOPES: Record<
  GraphAudience,
  readonly AthleteDataVisibility[]
> = {
  athlete_self: [
    "athlete_private",
    "athlete_and_guardian",
    "support_team",
    "coach_relevant",
    "share_safe_passport",
  ],
  guardian: [
    "athlete_and_guardian",
    "support_team",
    "coach_relevant",
    "share_safe_passport",
  ],
  coach: ["coach_relevant", "share_safe_passport"],
  trainer: ["support_team", "coach_relevant", "share_safe_passport"],
  operator: [...athleteDataVisibilities],
  passport_share: ["share_safe_passport"],
  support_team_sheet: ["coach_relevant", "support_team", "share_safe_passport"],
  public_anonymous: [],
};

export const DOMAIN_DEFAULT_VISIBILITY: Record<
  AthleteGraphDomain,
  AthleteDataVisibility
> = {
  physical_capacity: "support_team",
  movement_quality: "coach_relevant",
  game_processing: "coach_relevant",
  sport_skill_iq: "coach_relevant",
  recovery_availability: "support_team",
  mindset_behavior: "athlete_and_guardian",
  academic_life_stability: "athlete_and_guardian",
  opportunity_identity: "support_team",
};

export function scopesForAudience(
  audience: GraphAudience,
  override?: readonly AthleteDataVisibility[],
): readonly AthleteDataVisibility[] {
  if (override) return override;
  return AUDIENCE_READ_SCOPES[audience];
}

export function canReadVisibility(
  visibility: AthleteDataVisibility,
  allowed: readonly AthleteDataVisibility[],
): boolean {
  return allowed.includes(visibility);
}

export function filterByVisibility<T extends { visibility: AthleteDataVisibility }>(
  rows: readonly T[],
  allowed: readonly AthleteDataVisibility[],
): T[] {
  if (allowed.length === 0) return [];
  return rows.filter((row) => canReadVisibility(row.visibility, allowed));
}

/** Cross-athlete guard — never return another athlete's rows. */
export function assertSameAthlete(
  requestedAthleteId: string,
  authorizedAthleteId: string,
): void {
  if (requestedAthleteId !== authorizedAthleteId) {
    throw new Error("Cross-athlete access denied");
  }
}

export function filterRowsForAthleteAccess<
  T extends { athleteId: string; visibility: AthleteDataVisibility },
>(
  rows: readonly T[],
  authorizedAthleteId: string,
  allowed: readonly AthleteDataVisibility[],
): T[] {
  return filterByVisibility(
    rows.filter((row) => row.athleteId === authorizedAthleteId),
    allowed,
  );
}
