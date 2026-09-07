import type { AthleteRelationshipType } from "@/db/schema";
import type {
  AthleteDataVisibility,
  AthleteGraphDomain,
} from "@/db/schema/athlete-graph";
import {
  describeSupportSignals,
  uniqueDomains,
  wholeDaysBetween,
  type DerivedSupportRecords,
} from "./derive-signals";
import { filterPayloadForRole } from "./private-fields";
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
 * A caller sees a check-in only when its visibility is inside both their role
 * ceiling and the scopes their own link was granted — the link can narrow the
 * ceiling but never widen it. Payload fields are then filtered again per role,
 * so a coach never receives family, academic, or private recovery text even
 * when the surrounding record is coach-relevant.
 */

export interface CallerProjection {
  relationshipType: AthleteRelationshipType;
  link: SupportStakeholderLink | null;
}

export function allowedReadVisibilities(
  caller: CallerProjection,
): AthleteDataVisibility[] {
  const role = stakeholderRoleForRelationship(caller.relationshipType);

  if (!role) {
    // The athlete sees their own record, except operator-only review notes.
    return [
      "athlete_private",
      "athlete_and_guardian",
      "support_team",
      "coach_relevant",
      "share_safe_passport",
    ];
  }

  const ceiling = ROLE_READ_CEILINGS[role];
  if (!caller.link) return [...ceiling];
  return ceiling.filter((scope) => caller.link?.canReadScopes.includes(scope));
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
 * caller's effective read scope — their role ceiling narrowed by the scopes
 * their own link was actually granted — contributes nothing: not a label, not
 * a detail, and not a count. That matters because the count alone is
 * revealing: telling a coach "open barriers recorded in 2 domains" discloses
 * that private academic or recovery work exists even when the labels are
 * hidden. So the reason lines are rebuilt from the projected rows rather than
 * filtered after the fact.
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

  const barriers = readable(records.barriers);
  const openBarrierDomains = uniqueDomains(barriers);

  /*
   * Review cadence is a property of the check-ins this caller can already see,
   * so it is safe to report — but only against the anchor. When the caller can
   * read no barriers and no evidence, they still get the cadence line, which is
   * what makes an overdue coach verification actionable for them.
   */
  const overdueReviewDays = records.reviewAnchor
    ? wholeDaysBetween(records.reviewAnchor, now)
    : undefined;

  return {
    openBarrierDomains,
    reasons: describeSupportSignals({
      barrierDomains: openBarrierDomains,
      hasFilm: readable(records.filmEvidence).length > 0,
      needsReviewCount: readable(records.needsReviewEvidence).length,
      latestCheckInAt: records.latestCheckInAt,
      overdueReviewDays,
    }),
  };
}
