import "server-only";

import type { DbExecutor } from "@/db/client";
import type { AthleteRelationshipType } from "@/db/schema";
import type { StakeholderRole } from "@/db/schema/athlete-graph";
import { defaultScopeForRelationship } from "@/lib/auth/permission-scopes";
import type { OwnershipStore } from "@/lib/auth/ownership-types";
import { decideInvitationDelivery } from "./delivery";
import { seedLinkScopes } from "./permissions";
import {
  activateStakeholderLink,
  claimInvitationForUser,
  insertStakeholderInvitation,
  insertStakeholderLink,
  insertSupportAuditEvent,
  mapInvitation,
  mapLink,
  releaseClaimedInvitation,
  resolveInvitationByTokenHash,
} from "./repository";
import {
  addDaysIso,
  generateInviteToken,
  hashInviteToken,
  invitePathForToken,
  tokenPrefix,
} from "./tokens";
import {
  INVITE_TTL_DAYS,
  stakeholderRoleLabel,
  type InviteCreateResult,
} from "./types";

/**
 * Invitation issue and acceptance against the real stakeholder tables.
 *
 * Acceptance is keyed on the token hash, so it resolves to the athlete the
 * invitation was actually issued for. The invitee is whoever is signed in when
 * they open the link — no personal athlete is created for them first, and no
 * athlete is inferred from their own account.
 */

/** Stakeholder roles that map onto a real ownership relationship type. */
const RELATIONSHIP_FOR_ROLE: Partial<
  Record<StakeholderRole, AthleteRelationshipType>
> = {
  guardian: "guardian",
  coach: "coach",
  trainer: "trainer",
  operator: "authorized_operator",
};

export function relationshipTypeForStakeholderRole(
  role: StakeholderRole,
): AthleteRelationshipType | null {
  return RELATIONSHIP_FOR_ROLE[role] ?? null;
}

export async function createSupportInvitationRecord(
  db: DbExecutor,
  input: {
    athleteId: string;
    role: StakeholderRole;
    displayLabel?: string;
    createdByUserId: string;
    createdByLabel: string;
    isYouth: boolean;
    preferEmail?: boolean;
    emailConfiguredAndTested?: boolean;
    now?: Date;
  },
): Promise<InviteCreateResult> {
  const now = input.now ?? new Date();
  const scopes = seedLinkScopes(input.role);

  const linkRow = await insertStakeholderLink(db, {
    athleteId: input.athleteId,
    role: input.role,
    displayLabel: input.displayLabel?.trim() || stakeholderRoleLabel(input.role),
    canReadScopes: scopes.canReadScopes,
    canWriteScopes: scopes.canWriteScopes,
    authorizedDomains: scopes.authorizedDomains,
    invitedAt: now,
  });

  const rawToken = generateInviteToken();
  const delivery = decideInvitationDelivery({
    preferEmail: input.preferEmail,
    emailConfiguredAndTested: input.emailConfiguredAndTested,
  });

  const invitationRow = await insertStakeholderInvitation(db, {
    athleteId: input.athleteId,
    stakeholderLinkId: linkRow.id,
    role: input.role,
    tokenHash: hashInviteToken(rawToken),
    tokenPrefix: tokenPrefix(rawToken),
    deliveryChannel: delivery.channel,
    deliveryStatus: delivery.status,
    deliveryDetail: delivery.detail,
    expiresAt: new Date(addDaysIso(now, INVITE_TTL_DAYS[input.role])),
    createdByUserId: input.createdByUserId,
    createdByLabel: input.createdByLabel,
    metadata: { youthPath: input.isYouth },
  });

  await insertSupportAuditEvent(db, {
    athleteId: input.athleteId,
    actorUserId: input.createdByUserId,
    actorLabel: input.createdByLabel,
    action: "invite_issued",
    entityType: "athlete_stakeholder_invitations",
    entityId: invitationRow.id,
    summary: `Issued ${input.role} invite (${delivery.status})`,
    afterJson: {
      role: input.role,
      deliveryStatus: delivery.status,
      tokenPrefix: invitationRow.tokenPrefix,
    },
  });

  return {
    link: mapLink(linkRow),
    invitation: mapInvitation(invitationRow),
    rawToken,
    invitePath: invitePathForToken(rawToken),
    deliveryMessage: delivery.message,
  };
}

export type InvitationPreview =
  | {
      status: "open";
      athleteDisplayName: string;
      role: StakeholderRole;
      roleLabel: string;
      expiresAt: string;
    }
  | { status: "not_found" | "expired" | "revoked" | "already_used" | "superseded" };

/**
 * Read-only look at a token so the invite page can explain itself without
 * signing anyone in and without writing anything.
 */
export async function previewSupportInvitation(
  db: DbExecutor,
  rawToken: string,
  now: Date = new Date(),
): Promise<InvitationPreview> {
  const resolved = await resolveInvitationByTokenHash(
    db,
    hashInviteToken(rawToken),
    now,
  );

  switch (resolved.outcome) {
    case "pending":
      return {
        status: "open",
        athleteDisplayName: resolved.athleteDisplayName,
        role: resolved.invitation.role,
        roleLabel: stakeholderRoleLabel(resolved.invitation.role),
        expiresAt: resolved.invitation.expiresAt.toISOString(),
      };
    case "already_accepted":
      return { status: "already_used" };
    case "expired":
      return { status: "expired" };
    case "revoked":
      return { status: "revoked" };
    case "superseded":
      return { status: "superseded" };
    default:
      return { status: "not_found" };
  }
}

export type AcceptInvitationOutcome =
  | {
      ok: true;
      athleteId: string;
      linkId: string;
      role: StakeholderRole;
      relationshipType: AthleteRelationshipType;
      /**
       * Set when the invitee already held a different ownership relationship
       * to this athlete. The existing, narrower relationship is kept.
       */
      existingRelationshipType: AthleteRelationshipType | null;
    }
  | {
      ok: false;
      reason:
        | "not_found"
        | "expired"
        | "revoked"
        | "already_used"
        | "superseded"
        | "self_invite"
        | "unsupported_role";
    };

/**
 * Accept an invitation exactly once, for the signed-in invitee.
 *
 * The claim is a single conditional UPDATE, so two people opening the same
 * link concurrently cannot both succeed — the loser matches no row and is told
 * the invitation was already used. If the link turns out to be revoked between
 * the claim and activation, the claim is released so the record does not sit
 * accepted against a dead link.
 */
export async function acceptSupportInvitation(
  db: DbExecutor,
  store: OwnershipStore,
  input: {
    rawToken: string;
    userId: string;
    userLabel: string;
    now?: Date;
  },
): Promise<AcceptInvitationOutcome> {
  const now = input.now ?? new Date();
  const resolved = await resolveInvitationByTokenHash(
    db,
    hashInviteToken(input.rawToken),
    now,
  );

  if (resolved.outcome === "not_found") return { ok: false, reason: "not_found" };
  if (resolved.outcome === "expired") return { ok: false, reason: "expired" };
  if (resolved.outcome === "revoked") return { ok: false, reason: "revoked" };
  if (resolved.outcome === "superseded") {
    return { ok: false, reason: "superseded" };
  }
  if (resolved.outcome === "already_accepted") {
    return { ok: false, reason: "already_used" };
  }

  const { invitation, link } = resolved;
  const relationshipType = relationshipTypeForStakeholderRole(invitation.role);
  if (!relationshipType) return { ok: false, reason: "unsupported_role" };

  const existing = await store.findActiveRelationship(
    input.userId,
    invitation.athleteId,
  );
  if (existing?.relationshipType === "athlete_self") {
    // An athlete cannot join their own support team as a member.
    return { ok: false, reason: "self_invite" };
  }

  const claimed = await claimInvitationForUser(db, {
    invitationId: invitation.id,
    userId: input.userId,
    now,
  });
  if (!claimed) return { ok: false, reason: "already_used" };

  const activated = await activateStakeholderLink(db, {
    linkId: link.id,
    userId: input.userId,
    now,
  });
  if (!activated) {
    await releaseClaimedInvitation(db, { invitationId: invitation.id, now });
    return { ok: false, reason: "revoked" };
  }

  /*
   * The ownership relationship carries the permission ceiling the rest of the
   * app enforces. When the invitee already holds one for this athlete, it is
   * left alone rather than widened by a new invite.
   */
  if (!existing) {
    await store.insertRelationship({
      athleteId: invitation.athleteId,
      userId: input.userId,
      relationshipType,
      permissionScope: defaultScopeForRelationship(relationshipType),
      status: "active",
      createdByUserId: invitation.createdByUserId,
      acceptedAt: now,
    });
  }

  await insertSupportAuditEvent(db, {
    athleteId: invitation.athleteId,
    actorUserId: input.userId,
    actorLabel: input.userLabel,
    action: "invite_accepted",
    entityType: "athlete_stakeholder_links",
    entityId: link.id,
    summary: `Accepted ${invitation.role} invite`,
    beforeJson: { status: link.status },
    afterJson: { status: "active", role: invitation.role },
    metadata: {
      relationshipType,
      reusedExistingRelationship: existing?.relationshipType ?? null,
    },
  });

  return {
    ok: true,
    athleteId: invitation.athleteId,
    linkId: link.id,
    role: invitation.role,
    relationshipType,
    existingRelationshipType: existing?.relationshipType ?? null,
  };
}
