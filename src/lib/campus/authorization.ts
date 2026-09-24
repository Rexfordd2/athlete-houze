/**
 * Campus Access sits above the same athlete infrastructure.
 * Organization membership never implies athlete data access.
 */

export const CAMPUS_ROLES = [
  "administrator",
  "staff",
  "coach",
  "trainer",
  "specialist",
] as const;

export type CampusRole = (typeof CAMPUS_ROLES)[number];

export type CampusMembership = {
  organizationId: string;
  userId: string;
  role: CampusRole;
  status: "active" | "invited" | "revoked";
};

export type ExplicitAthleteAuthorization = {
  athleteId: string;
  userId: string;
  organizationId: string;
};

export function campusMembershipIsActive(membership: CampusMembership): boolean {
  return membership.status === "active";
}

/**
 * Staff see an athlete only when BOTH are true:
 * 1. active campus membership for the organization
 * 2. an explicit athlete authorization row for that org
 *
 * Sharing an organization id is not enough.
 */
export function canCampusViewerReadAthlete(opts: {
  membership: CampusMembership | null;
  authorization: ExplicitAthleteAuthorization | null;
  athleteId: string;
}): boolean {
  if (!opts.membership || !campusMembershipIsActive(opts.membership)) {
    return false;
  }
  if (!opts.authorization) return false;
  return (
    opts.authorization.userId === opts.membership.userId &&
    opts.authorization.organizationId === opts.membership.organizationId &&
    opts.authorization.athleteId === opts.athleteId
  );
}

export type CampusAggregate = {
  organizationId: string;
  authorizedAthleteCount: number;
  dataAdequacy: Record<string, number>;
  riskTitles: string[];
  withheldAthleteCount: number;
};

/**
 * Aggregated campus intelligence. No athlete names, emails, or source
 * record ids. Unauthorized athletes are counted as withheld, not listed.
 */
export function aggregateCampusIntelligence(opts: {
  organizationId: string;
  authorized: Array<{ dataAdequacy: string; riskTitles: string[] }>;
  unauthorizedCount: number;
}): CampusAggregate {
  const dataAdequacy: Record<string, number> = {};
  const riskTitles: string[] = [];
  for (const row of opts.authorized) {
    dataAdequacy[row.dataAdequacy] = (dataAdequacy[row.dataAdequacy] ?? 0) + 1;
    for (const title of row.riskTitles) {
      if (!riskTitles.includes(title)) riskTitles.push(title);
    }
  }
  return {
    organizationId: opts.organizationId,
    authorizedAthleteCount: opts.authorized.length,
    dataAdequacy,
    riskTitles: riskTitles.slice(0, 20),
    withheldAthleteCount: opts.unauthorizedCount,
  };
}
