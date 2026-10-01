import "server-only";

import type { DbExecutor } from "@/db/client";
import type { AthleteRelationshipType } from "@/db/schema";
import type { StakeholderRole } from "@/db/schema/athlete-graph";
import { getOwnershipStore } from "@/lib/auth";
import {
  requireAthleteReadAccess,
  requireAthleteWriteAccess,
  type AthleteAccessContext,
} from "@/lib/auth/athlete-authorization";
import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";
import { isOwnedAthleteUuid } from "@/lib/auth/owned-athlete-id";
import {
  findActiveStakeholderLinkForUser,
  findStakeholderLinkForAthlete,
  mapLink,
} from "./repository";
import { visibilitiesFromPermissionReads } from "./project-board";
import type { SupportPrincipal, SupportStakeholderLink } from "./types";
import { stakeholderRoleForRelationship } from "./types";
import type { AthleteDataVisibility } from "@/db/schema/athlete-graph";

export { stakeholderRoleForRelationship, viewerRoleLabel } from "./types";

/**
 * Authorization for the Parent/Coach Board.
 *
 * Opening the board is a read, so it is gated on a visibility scope every
 * relationship ceiling contains. Managing members is a separate, narrower
 * write. Neither the athlete id nor a submitted link id is trusted from the
 * client: the athlete comes from the signed-in user's stored relationship and
 * every link is re-resolved against that athlete before it is used.
 */

/**
 * `coach_relevant` is the one read scope present in every relationship ceiling
 * (`RELATIONSHIP_PERMISSION_CEILINGS`), so an invited coach can open the board
 * without being handed `support_team` or `journey`, which their ceiling
 * deliberately withholds.
 */
export const SUPPORT_BOARD_READ_RESOURCE = "coach_relevant";

/** Inviting, revoking, and role changes are member management, not viewing. */
export const SUPPORT_BOARD_MANAGE_RESOURCE = "support_team_manage";

export interface SupportBoardCaller {
  athleteId: string;
  userId: string;
  label: string;
  relationshipType: AthleteRelationshipType;
  /** Null when the caller is the athlete themselves. */
  stakeholderRole: StakeholderRole | null;
  /** The caller's own active stakeholder link, when one exists. */
  link: SupportStakeholderLink | null;
  /**
   * Visibility-shaped names from the authorized relationship's effective
   * read scope. Intersected with the role ceiling and link at projection.
   */
  effectiveReadVisibilities: AthleteDataVisibility[];
  /**
   * Engine principal. Null when a non-athlete caller holds an ownership
   * relationship but no active stakeholder link, which is enough to read the
   * board but not to act as a team member.
   */
  principal: SupportPrincipal | null;
  canManageMembers: boolean;
}

function callerLabel(access: AthleteAccessContext): string {
  return access.user.fullName?.trim() || access.user.email;
}

function requireResolvedAthleteId(athleteId: string | null | undefined): string {
  const id = athleteId?.trim() ?? "";
  if (!isOwnedAthleteUuid(id)) throw new OwnershipAuthorizationError();
  return id;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Reject malformed ids before a UUID-typed query can fail as a 500. */
function requireEntityId(value: string | null | undefined): string {
  const trimmed = value?.trim() ?? "";
  if (!UUID_RE.test(trimmed)) throw new OwnershipAuthorizationError();
  return trimmed;
}

export async function requireSupportBoardReadAccess(
  athleteId: string,
): Promise<AthleteAccessContext> {
  return requireAthleteReadAccess(
    getOwnershipStore(),
    requireResolvedAthleteId(athleteId),
    SUPPORT_BOARD_READ_RESOURCE,
  );
}

export async function requireSupportBoardManageAccess(
  athleteId: string,
): Promise<AthleteAccessContext> {
  return requireAthleteWriteAccess(
    getOwnershipStore(),
    requireResolvedAthleteId(athleteId),
    SUPPORT_BOARD_MANAGE_RESOURCE,
  );
}

/**
 * Build the effective caller from the signed-in user's stored relationship
 * plus their own stakeholder link, if any.
 */
export async function resolveSupportBoardCaller(
  db: DbExecutor,
  access: AthleteAccessContext,
  athleteId: string,
): Promise<SupportBoardCaller> {
  const relationshipType = access.relationship.relationshipType;
  const stakeholderRole = stakeholderRoleForRelationship(relationshipType);
  const label = callerLabel(access);
  const canManageMembers = access.effectiveScope.write.includes(
    SUPPORT_BOARD_MANAGE_RESOURCE,
  );
  const effectiveReadVisibilities = visibilitiesFromPermissionReads(
    access.effectiveScope.read,
  );

  if (!stakeholderRole) {
    return {
      athleteId,
      userId: access.user.id,
      label,
      relationshipType,
      stakeholderRole: null,
      link: null,
      effectiveReadVisibilities,
      principal: {
        kind: "athlete",
        athleteId,
        userId: access.user.id,
        label,
      },
      canManageMembers,
    };
  }

  const row = await findActiveStakeholderLinkForUser(db, {
    athleteId,
    userId: access.user.id,
  });
  const link = row ? mapLink(row) : null;

  return {
    athleteId,
    userId: access.user.id,
    label,
    relationshipType,
    stakeholderRole,
    link,
    effectiveReadVisibilities,
    principal: link
      ? {
          kind: "stakeholder",
          athleteId,
          linkId: link.id,
          role: link.role,
          userId: access.user.id,
          label,
        }
      : null,
    canManageMembers,
  };
}

/**
 * Re-resolve a client-submitted link id.
 *
 * A member manager may act on any link belonging to their athlete; anyone else
 * may only act through their own link. A link id from the request is never
 * used before it clears this check.
 */
export async function requireSubmittedLink(
  db: DbExecutor,
  input: { linkId: string; caller: SupportBoardCaller },
): Promise<SupportStakeholderLink> {
  const linkId = requireEntityId(input.linkId);

  if (!input.caller.canManageMembers) {
    if (!input.caller.link || input.caller.link.id !== linkId) {
      throw new OwnershipAuthorizationError();
    }
    return input.caller.link;
  }

  const row = await findStakeholderLinkForAthlete(db, {
    linkId,
    athleteId: input.caller.athleteId,
  });
  if (!row) throw new OwnershipAuthorizationError();
  return mapLink(row);
}
