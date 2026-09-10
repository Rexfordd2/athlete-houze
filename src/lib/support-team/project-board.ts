import type { AthleteRelationshipType } from "@/db/schema";
import type {
  AthleteDataVisibility,
  AthleteGraphDomain,
} from "@/db/schema/athlete-graph";
import { athleteDataVisibilities } from "@/db/schema/athlete-graph";
import {
  describeSupportSignals,
  uniqueDomains,
  wholeDaysBetween,
  type DerivedSupportRecords,
} from "./derive-signals";
import { filterPayloadForRole } from "./private-fields";
import { intersectScopes } from "./permissions";
import {
  ROLE_READ_CEILINGS,
  stakeholderRoleForRelationship,
  type SupportCheckIn,
  type SupportCheckInPayload,
  type SupportCheckInRequest,
  type SupportStakeholderLink,
} from "./types";

/**
 * Field-level projection for the Parent/Coach Board.
 *
 * A caller sees a check-in only when its visibility is inside the intersection
 * of their relationship's effective read grants, their role ceiling, and the
 * scopes their own link was granted. The link can narrow the ceiling but never
 * widen it. Payload fields are then filtered again per role, so a coach never
 * receives family, academic, or private recovery text even when the
 * surrounding record is coach-relevant.
 */

const ATHLETE_DEFAULT_VISIBILITIES: AthleteDataVisibility[] = [
  "athlete_private",
  "athlete_and_guardian",
  "support_team",
  "coach_relevant",
  "share_safe_passport",
];

const VISIBILITY_SET = new Set<string>(athleteDataVisibilities);

export interface CallerProjection {
  relationshipType: AthleteRelationshipType;
  link: SupportStakeholderLink | null;
  /**
   * Visibility-shaped names from the relationship's effective read scope.
   * Omitted means "not supplied" and the role ceiling is used. An empty
   * array is a real answer: the relationship grants no visibility names.
   */
  effectiveReadVisibilities?: readonly AthleteDataVisibility[];
}

export function visibilitiesFromPermissionReads(
  reads: readonly string[],
): AthleteDataVisibility[] {
  return reads.filter((scope): scope is AthleteDataVisibility =>
    VISIBILITY_SET.has(scope),
  );
}

export function allowedReadVisibilities(
  caller: CallerProjection,
): AthleteDataVisibility[] {
  const role = stakeholderRoleForRelationship(caller.relationshipType);
  const ceiling = role ? ROLE_READ_CEILINGS[role] : ATHLETE_DEFAULT_VISIBILITIES;
  const fromRelationship =
    caller.effectiveReadVisibilities === undefined
      ? ceiling
      : caller.effectiveReadVisibilities;
  let allowed = intersectScopes(fromRelationship, ceiling);
  if (caller.link) {
    allowed = intersectScopes(allowed, caller.link.canReadScopes);
  }
  return allowed;
}

/**
 * Domain restriction from the current permission model.
 *
 * An empty list means no domain restriction except for trainers, who already
 * receive a seeded default list. We do not invent a new meaning for empty.
 */
export function allowedBarrierDomains(
  caller: CallerProjection,
): AthleteGraphDomain[] | null {
  const domains = caller.link?.authorizedDomains ?? [];
  if (domains.length === 0) return null;
  return domains;
}

function payloadRole(
  caller: CallerProjection,
): "athlete" | "guardian" | "coach" | "trainer" | "operator" {
  const role = stakeholderRoleForRelationship(caller.relationshipType);
  switch (role) {
    case "guardian":
      return "guardian";
    case "coach":
      return "coach";
    case "trainer":
      return "trainer";
    case "operator":
      return "operator";
    default:
      return "athlete";
  }
}

export function projectCheckInsForCaller(
  caller: CallerProjection,
  checkIns: readonly SupportCheckIn[],
): SupportCheckIn[] {
  const allowed = new Set(allowedReadVisibilities(caller));
  const role = payloadRole(caller);
  return checkIns
    .filter((checkIn) => allowed.has(checkIn.visibility))
    .map((checkIn) => ({
      ...checkIn,
      payload: filterPayloadForRole(
        role,
        checkIn.payload as Record<string, unknown>,
      ) as SupportCheckInPayload,
    }));
}

/**
 * Open requests a caller is actually responsible for. A stakeholder sees only
 * work assigned to their own link, so a coach is never shown the parent pulse
 * queue.
 */
export function projectOpenRequestsForCaller(
  caller: CallerProjection,
  requests: readonly SupportCheckInRequest[],
): SupportCheckInRequest[] {
  const open = requests.filter((request) => request.status === "open");
  const role = stakeholderRoleForRelationship(caller.relationshipType);

  if (!role || role === "operator") return open;

  return open.filter(
    (request) =>
      caller.link != null && request.stakeholderLinkId === caller.link.id,
  );
}

/**
 * The barrier and cadence summary a specific caller may see.
 *
 * The system-side signals in `DerivedSupportSignals` deliberately span every
 * row, because trigger selection needs them all. Nothing derived from those
 * rows may be rendered without passing through here first.
 *
 * Withholding is the default. A row whose visibility falls outside the
 * caller's effective read scope — relationship grants, role ceiling, and
 * link scopes — contributes nothing: not a label, not a detail, and not a
 * count. Cadence is taken only from check-ins this caller can read.
 */
export interface ProjectedSupportSignals {
  openBarrierDomains: AthleteGraphDomain[];
  reasons: string[];
}

export function projectSupportSignalsForCaller(
  caller: CallerProjection,
  records: DerivedSupportRecords,
  now: Date = new Date(),
): ProjectedSupportSignals {
  const allowed = new Set(allowedReadVisibilities(caller));
  const readable = <T extends { visibility: AthleteDataVisibility }>(
    rows: readonly T[],
  ) => rows.filter((row) => allowed.has(row.visibility));

  const domainAllowlist = allowedBarrierDomains(caller);
  const barriers = readable(records.barriers).filter((row) =>
    domainAllowlist ? domainAllowlist.includes(row.domain) : true,
  );
  const openBarrierDomains = uniqueDomains(barriers);

  const readableCheckIns = readable(records.checkIns);
  const latestReadableCheckIn = readableCheckIns.reduce<Date | null>(
    (latest, row) => {
      if (!latest || row.submittedAt.getTime() > latest.getTime()) {
        return row.submittedAt;
      }
      return latest;
    },
    null,
  );
  const reviewAnchor = latestReadableCheckIn ?? records.accountSince ?? null;
  const overdueReviewDays = reviewAnchor
    ? wholeDaysBetween(reviewAnchor, now)
    : undefined;

  const readableFilm = readable(records.filmEvidence);
  const filmAvailability =
    readableFilm.length > 0
      ? ("present" as const)
      : records.filmEvidence.length > 0
        ? ("withheld" as const)
        : ("absent" as const);

  return {
    openBarrierDomains,
    reasons: describeSupportSignals({
      barrierDomains: openBarrierDomains,
      filmAvailability,
      needsReviewCount: readable(records.needsReviewEvidence).length,
      latestCheckInAt: latestReadableCheckIn,
      overdueReviewDays,
    }),
  };
}
