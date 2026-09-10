import "server-only";

import type { DbExecutor } from "@/db/client";
import type { StakeholderRole } from "@/db/schema/athlete-graph";
import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";
import { defaultScopeForRelationship } from "@/lib/auth/permission-scopes";
import type { OwnershipStore } from "@/lib/auth/ownership-types";
import type { SupportBoardCaller } from "./board-access";
import { requireSubmittedLink } from "./board-access";
import { deriveSupportSignals } from "./derive-signals";
import { visibilityForKind } from "./engine";
import { relationshipTypeForStakeholderRole } from "./invitations";
import { seedLinkScopes } from "./permissions";
import { projectSupportSignalsForCaller } from "./project-board";
import {
  completeCheckInRequest,
  expireStalePendingInvitations,
  findOpenRequestForAthlete,
  findOpenRequestTriggerKeys,
  insertCheckIn,
  insertCheckInRequest,
  insertSupportAuditEvent,
  readSupportTeamState,
  revokeStakeholderLinkRecord,
  updateStakeholderLinkRoleRecord,
} from "./repository";
import { decideSupportCheckInRequests } from "./triggers";
import {
  stakeholderRoleLabel,
  type SupportCheckIn,
  type SupportCheckInPayload,
  type SupportStakeholderLink,
} from "./types";

/**
 * Authorized write workflows for the Parent/Coach Board.
 *
 * Every function here takes an already-resolved caller: the athlete comes from
 * the signed-in user's stored relationship, and any submitted link id has
 * already been re-resolved against that athlete. Nothing swallows a failed
 * write — a dropped write surfaces as an error rather than as "Saved".
 */

/** Which check-in kind each stakeholder role is entitled to submit. */
const KIND_FOR_ROLE: Record<StakeholderRole, SupportCheckIn["kind"] | null> = {
  guardian: "parent_pulse",
  coach: "coach_verification",
  trainer: "trainer_checkin",
  operator: "operator_review",
  other: null,
};

/**
 * Recompute open check-in requests from real signals.
 *
 * Idempotent by trigger key: a request whose trigger is already open is not
 * created again, so running this twice in a row changes nothing. It is invoked
 * from explicit actions only, never from a page render.
 */
export async function refreshSupportCheckInRequests(
  db: DbExecutor,
  input: {
    caller: SupportBoardCaller;
    athleteDisplayName: string;
    isYouth: boolean;
    since?: Date | null;
    now?: Date;
  },
): Promise<{ created: number; expiredInvitations: number; reasons: string[] }> {
  const now = input.now ?? new Date();
  const athleteId = input.caller.athleteId;

  const expired = await expireStalePendingInvitations(db, { athleteId, now });
  for (const invitation of expired) {
    await insertSupportAuditEvent(db, {
      athleteId,
      actorUserId: null,
      actorLabel: "system",
      action: "invite_expired",
      entityType: "athlete_stakeholder_invitations",
      entityId: invitation.id,
      summary: "Invitation expired",
      beforeJson: { status: "pending" },
      afterJson: { status: "expired" },
    });
  }

  const [state, derived] = await Promise.all([
    readSupportTeamState(db, {
      athleteId,
      athleteDisplayName: input.athleteDisplayName,
      isYouth: input.isYouth,
    }),
    deriveSupportSignals(db, { athleteId, since: input.since ?? null, now }),
  ]);

  /*
   * Triggers are decided from the unprojected signals — a coach who cannot
   * read an academic barrier must still cause the guardian request it
   * warrants. What comes back to the caller is projected, because this action
   * response is as public as rendered HTML.
   */
  const proposed = decideSupportCheckInRequests(state, derived.signals, now);
  const visibleReasons = projectSupportSignalsForCaller(
    {
      relationshipType: input.caller.relationshipType,
      link: input.caller.link,
      effectiveReadVisibilities: input.caller.effectiveReadVisibilities,
    },
    derived.records,
    now,
  ).reasons;

  if (proposed.length === 0) {
    return {
      created: 0,
      expiredInvitations: expired.length,
      reasons: visibleReasons,
    };
  }

  // Re-read immediately before writing so a concurrent refresh cannot
  // duplicate a trigger that opened in between.
  const openKeys = new Set(await findOpenRequestTriggerKeys(db, athleteId));

  let created = 0;
  for (const item of proposed) {
    if (openKeys.has(item.triggerKey)) continue;
    openKeys.add(item.triggerKey);
    const row = await insertCheckInRequest(db, {
      athleteId,
      stakeholderLinkId: item.stakeholderLinkId,
      kind: item.kind,
      triggerKey: item.triggerKey,
      visibility: item.visibility,
      dueAt: item.dueAt ? new Date(item.dueAt) : null,
      metadata: item.metadata,
    });
    if (!row) continue;
    created += 1;
    await insertSupportAuditEvent(db, {
      athleteId,
      actorUserId: null,
      actorLabel: "system",
      action: "check_in_requested",
      entityType: "athlete_support_check_in_requests",
      entityId: row.id,
      summary: `Requested ${row.kind} (${row.triggerKey})`,
      afterJson: { kind: row.kind, triggerKey: row.triggerKey },
    });
  }

  return {
    created,
    expiredInvitations: expired.length,
    reasons: visibleReasons,
  };
}

function assertCallerMaySubmit(
  caller: SupportBoardCaller,
  kind: SupportCheckIn["kind"],
): void {
  if (kind === "athlete_checkin") {
    if (caller.relationshipType !== "athlete_self") {
      throw new OwnershipAuthorizationError();
    }
    return;
  }
  if (!caller.stakeholderRole || !caller.link) {
    throw new OwnershipAuthorizationError();
  }
  if (KIND_FOR_ROLE[caller.stakeholderRole] !== kind) {
    throw new OwnershipAuthorizationError();
  }
}

export async function submitSupportCheckInRecord(
  db: DbExecutor,
  input: {
    caller: SupportBoardCaller;
    kind: SupportCheckIn["kind"];
    payload: SupportCheckInPayload;
    requestId?: string | null;
    now?: Date;
  },
): Promise<{ checkInId: string }> {
  assertCallerMaySubmit(input.caller, input.kind);

  // A guardian, coach, or trainer must never author athlete outreach under
  // cover of a check-in payload.
  if (
    input.caller.relationshipType !== "athlete_self" &&
    "outreachDraft" in (input.payload as object)
  ) {
    throw new OwnershipAuthorizationError();
  }

  const now = input.now ?? new Date();
  const athleteId = input.caller.athleteId;

  /*
   * A submitted request id is only honored when it is still open and belongs
   * to this athlete; anything else is recorded as a standalone check-in rather
   * than silently completing someone else's task.
   */
  let requestId: string | null = null;
  if (input.requestId) {
    const request = await findOpenRequestForAthlete(db, {
      requestId: input.requestId,
      athleteId,
    });
    if (!request) throw new OwnershipAuthorizationError();
    if (
      request.stakeholderLinkId &&
      request.stakeholderLinkId !== input.caller.link?.id
    ) {
      throw new OwnershipAuthorizationError();
    }
    requestId = request.id;
  }

  const row = await insertCheckIn(db, {
    athleteId,
    stakeholderLinkId: input.caller.link?.id ?? null,
    requestId,
    kind: input.kind,
    role: input.caller.stakeholderRole,
    visibility: visibilityForKind(input.kind),
    payload: input.payload as Record<string, unknown>,
    actorUserId: input.caller.userId,
    actorLabel: input.caller.label,
    metadata: {
      actorRole: input.caller.stakeholderRole ?? "athlete",
      relationshipType: input.caller.relationshipType,
    },
    now,
  });

  if (requestId) {
    await completeCheckInRequest(db, {
      requestId,
      athleteId,
      checkInId: row.id,
      now,
    });
  }

  await insertSupportAuditEvent(db, {
    athleteId,
    actorUserId: input.caller.userId,
    actorLabel: input.caller.label,
    action: "check_in_submitted",
    entityType: "athlete_support_check_ins",
    entityId: row.id,
    summary: `Submitted ${row.kind}`,
    afterJson: { kind: row.kind, visibility: row.visibility },
  });

  return { checkInId: row.id };
}

/**
 * Revoke a member.
 *
 * The stakeholder link, its outstanding tokens, and the ownership relationship
 * that carries the permission ceiling are all closed together, so access is
 * gone on the member's very next request rather than at the next login.
 */
export async function revokeSupportMember(
  db: DbExecutor,
  store: OwnershipStore,
  input: { caller: SupportBoardCaller; linkId: string; reason?: string; now?: Date },
): Promise<SupportStakeholderLink> {
  const link = await requireSubmittedLink(db, {
    linkId: input.linkId,
    caller: input.caller,
  });
  if (!input.caller.canManageMembers) throw new OwnershipAuthorizationError();

  const now = input.now ?? new Date();
  const row = await revokeStakeholderLinkRecord(db, {
    linkId: link.id,
    athleteId: input.caller.athleteId,
    now,
  });
  if (!row) throw new OwnershipAuthorizationError();

  const revokedRelationship = await revokeRelationshipForLink(store, {
    athleteId: input.caller.athleteId,
    userId: link.userId,
    role: link.role,
  });

  await insertSupportAuditEvent(db, {
    athleteId: input.caller.athleteId,
    actorUserId: input.caller.userId,
    actorLabel: input.caller.label,
    action: "revoke",
    entityType: "athlete_stakeholder_links",
    entityId: link.id,
    summary: `Revoked ${link.role} link`,
    beforeJson: { status: link.status },
    afterJson: {
      status: "revoked",
      reason: input.reason ?? null,
      relationshipRevoked: revokedRelationship,
    },
  });

  return { ...link, status: "revoked", revokedAt: now.toISOString() };
}

async function revokeRelationshipForLink(
  store: OwnershipStore,
  input: { athleteId: string; userId: string | null; role: StakeholderRole },
): Promise<boolean> {
  if (!input.userId) return false;
  const expected = relationshipTypeForStakeholderRole(input.role);
  if (!expected) return false;
  const existing = await store.findActiveRelationship(
    input.userId,
    input.athleteId,
  );
  // Only the relationship this link granted is closed — never the athlete's
  // own relationship or one granted through a different role.
  if (!existing || existing.relationshipType !== expected) return false;
  await store.revokeRelationship(existing.id);
  return true;
}

export async function changeSupportMemberRole(
  db: DbExecutor,
  store: OwnershipStore,
  input: {
    caller: SupportBoardCaller;
    linkId: string;
    newRole: StakeholderRole;
    now?: Date;
  },
): Promise<SupportStakeholderLink> {
  const link = await requireSubmittedLink(db, {
    linkId: input.linkId,
    caller: input.caller,
  });
  if (!input.caller.canManageMembers) throw new OwnershipAuthorizationError();
  if (link.status === "revoked") throw new OwnershipAuthorizationError();

  const now = input.now ?? new Date();
  const scopes = seedLinkScopes(input.newRole);
  const row = await updateStakeholderLinkRoleRecord(db, {
    linkId: link.id,
    athleteId: input.caller.athleteId,
    role: input.newRole,
    canReadScopes: scopes.canReadScopes,
    canWriteScopes: scopes.canWriteScopes,
    authorizedDomains: scopes.authorizedDomains,
    now,
  });
  if (!row) throw new OwnershipAuthorizationError();

  // The ownership ceiling must move with the role, or a demoted coach would
  // keep the scopes their previous role carried.
  if (link.userId && link.role !== input.newRole) {
    await revokeRelationshipForLink(store, {
      athleteId: input.caller.athleteId,
      userId: link.userId,
      role: link.role,
    });
    const nextType = relationshipTypeForStakeholderRole(input.newRole);
    if (nextType) {
      const stillActive = await store.findActiveRelationship(
        link.userId,
        input.caller.athleteId,
      );
      if (!stillActive) {
        await store.insertRelationship({
          athleteId: input.caller.athleteId,
          userId: link.userId,
          relationshipType: nextType,
          permissionScope: defaultScopeForRelationship(nextType),
          status: "active",
          createdByUserId: input.caller.userId,
          acceptedAt: now,
        });
      }
    }
  }

  await insertSupportAuditEvent(db, {
    athleteId: input.caller.athleteId,
    actorUserId: input.caller.userId,
    actorLabel: input.caller.label,
    action: "role_change",
    entityType: "athlete_stakeholder_links",
    entityId: link.id,
    summary: `Role changed ${stakeholderRoleLabel(link.role)} → ${stakeholderRoleLabel(input.newRole)}`,
    beforeJson: {
      role: link.role,
      canReadScopes: link.canReadScopes,
      canWriteScopes: link.canWriteScopes,
    },
    afterJson: {
      role: input.newRole,
      canReadScopes: scopes.canReadScopes,
      canWriteScopes: scopes.canWriteScopes,
    },
  });

  return {
    ...link,
    role: input.newRole,
    canReadScopes: scopes.canReadScopes,
    canWriteScopes: scopes.canWriteScopes,
    authorizedDomains: scopes.authorizedDomains,
  };
}
