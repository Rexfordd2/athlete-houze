import type { AthleteRelationshipType } from "@/db/schema";
import type { PermissionScopeBundle } from "./ownership-types";

/** Role permission ceilings — never silently widen beyond these. */
export const RELATIONSHIP_PERMISSION_CEILINGS: Record<
  AthleteRelationshipType,
  PermissionScopeBundle
> = {
  athlete_self: {
    read: [
      "athlete_private",
      "athlete_and_guardian",
      "support_team",
      "coach_relevant",
      "share_safe_passport",
      "recruiting_board",
      "outreach_draft",
      "journey",
      "passport_config",
      "support_team_manage",
      "progressive_profile",
      "consent",
    ],
    write: [
      "athlete_private",
      "athlete_and_guardian",
      "support_team",
      "coach_relevant",
      "share_safe_passport",
      "recruiting_board",
      "outreach_draft",
      "journey",
      "passport_config",
      "support_team_manage",
      "progressive_profile",
      "consent",
    ],
  },
  guardian: {
    read: [
      "athlete_and_guardian",
      "support_team",
      "coach_relevant",
      "share_safe_passport",
      "recruiting_board",
      "journey",
      "progressive_profile",
      "consent",
    ],
    // Journey read lets a linked parent open the same dashboard surfaces.
    write: [
      "athlete_and_guardian",
      "recruiting_board",
      "progressive_profile",
      "consent",
    ],
  },
  coach: {
    read: ["coach_relevant", "share_safe_passport", "recruiting_board"],
    write: ["coach_relevant"],
  },
  trainer: {
    read: ["support_team", "coach_relevant", "share_safe_passport"],
    write: ["support_team"],
  },
  authorized_operator: {
    read: [
      "athlete_private",
      "athlete_and_guardian",
      "support_team",
      "coach_relevant",
      "share_safe_passport",
      "operator_only",
      "recruiting_board",
      "outreach_draft",
      "journey",
      "passport_config",
      "support_team_manage",
      "progressive_profile",
      "consent",
    ],
    write: [
      "operator_only",
      "recruiting_board",
      "passport_config",
      "support_team_manage",
    ],
  },
};

/** Resources guardians must never author (outreach). */
export const GUARDIAN_FORBIDDEN_WRITE_RESOURCES = new Set([
  "outreach_draft",
  "outreach_send",
]);

/** Family / recovery / barrier scopes coaches and trainers cannot read by default. */
export const SUPPORT_FORBIDDEN_READ_RESOURCES = new Set([
  "athlete_private",
  "athlete_and_guardian",
  "operator_only",
  "family_barrier",
  "recovery_private",
]);

export function defaultScopeForRelationship(
  type: AthleteRelationshipType,
): PermissionScopeBundle {
  const ceiling = RELATIONSHIP_PERMISSION_CEILINGS[type];
  return {
    read: [...ceiling.read],
    write: [...ceiling.write],
  };
}

export function intersectScopes(
  granted: PermissionScopeBundle,
  ceiling: PermissionScopeBundle,
): PermissionScopeBundle {
  const readSet = new Set(ceiling.read);
  const writeSet = new Set(ceiling.write);
  return {
    read: granted.read.filter((s) => readSet.has(s)),
    write: granted.write.filter((s) => writeSet.has(s)),
  };
}
