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
  findActiveStakeholderLinkForUser,
  findAthleteDisplayName,
  findStakeholderLinkForAthlete,
  insertStakeholderInvitation,
  insertStakeholderLink,
  insertSupportAuditEvent,
  mapInvitation,
  mapLink,
  releaseClaimedInvitation,
  resolveInvitationByTokenHash,
  revokeOrphanInvitedLinksForRole,
  revokeStakeholderLinkRecord,
  supersedePendingInvitationsForRole,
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

  /*
   * Re-issuing the same role must not leave orphan pending links around. Those
   * collide on accept when the invitee already holds an active link for the
   * role (parent/coach fixtures re-running without DB cleanup).
   */
  await supersedePendingInvitationsForRole(db, {
    athleteId: input.athleteId,
    role: input.role,
    now,
  });
  await revokeOrphanInvitedLinksForRole(db, {
    athleteId: input.athleteId,
    role: input.role,
    now,
  });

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

/**
 * What the signed-in claimant should do with an invitation.
 *
 * A different account never receives these statuses. They see `already_used`.
 */
export type ClaimedInvitationStatus =
  | "open"
  | "recovery_required"
  | "athlete_selection_required"
  | "complete";

export type InvitationPreview =
  | {
      status: ClaimedInvitationStatus;
      athleteDisplayName: string;
      role: StakeholderRole;
      roleLabel: string;
      expiresAt: string;
    }
  | { status: "not_found" | "expired" | "revoked" | "already_used" | "superseded" };

/**
 * Read-only look at a token so the invite page can explain itself.
 *
 * An anonymous visitor, or a signed-in viewer who is not the claimant, sees
 * only the terminal "already used" state. Relationship and completion are
 * never disclosed to anyone else. The claimant sees one of four states:
 * still open, genuine partial recovery, athlete selection only, or complete.
 */
export async function previewSupportInvitation(
  db: DbExecutor,
  rawToken: string,
  options: {
    now?: Date;
    viewerUserId?: string | null;
    store?: OwnershipStore | null;
  } = {},
): Promise<InvitationPreview> {
  const now = options.now ?? new Date();
  const resolved = await resolveInvitationByTokenHash(
    db,
    hashInviteToken(rawToken),
    now,
  );

  switch (resolved.outcome) {
    case "pending":
      return namedPreview("open", resolved.athleteDisplayName, resolved.invitation);
    case "already_accepted": {
      if (!isResumableClaimant(options.viewerUserId, resolved.invitation.acceptedUserId)) {
        return { status: "already_used" };
      }
      const athleteDisplayName = await findAthleteDisplayName(
        db,
        resolved.invitation.athleteId,
      );
      const status = await classifyClaimedInvitation(db, options.store ?? null, {
        invitation: resolved.invitation,
        userId: options.viewerUserId!,
      });
      return namedPreview(status, athleteDisplayName, resolved.invitation);
    }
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

function namedPreview(
  status: ClaimedInvitationStatus,
  athleteDisplayName: string,
  invitation: { role: StakeholderRole; expiresAt: Date },
): InvitationPreview {
  return {
    status,
    athleteDisplayName,
    role: invitation.role,
    roleLabel: stakeholderRoleLabel(invitation.role),
    expiresAt: invitation.expiresAt.toISOString(),
  };
}

/**
 * Distinguish a finished acceptance from a partial write and from a workspace
 * that is still showing a different athlete.
 *
 * Missing store context stays on recovery: the page must not claim completion
 * without reading the relationship and the active athlete.
 */
export async function classifyClaimedInvitation(
  db: DbExecutor,
  store: OwnershipStore | null,
  input: {
    invitation: {
      athleteId: string;
      stakeholderLinkId: string;
      role: StakeholderRole;
    };
    userId: string;
  },
): Promise<Exclude<ClaimedInvitationStatus, "open">> {
  if (!store) return "recovery_required";

  const [inviteLink, activeLink, relationship, user] = await Promise.all([
    findStakeholderLinkForAthlete(db, {
      linkId: input.invitation.stakeholderLinkId,
      athleteId: input.invitation.athleteId,
    }),
    findActiveStakeholderLinkForUser(db, {
      athleteId: input.invitation.athleteId,
      userId: input.userId,
    }),
    store.findActiveRelationship(input.userId, input.invitation.athleteId),
    store.findUserById(input.userId),
  ]);

  const linkReady =
    (activeLink?.status === "active" && activeLink.role === input.invitation.role) ||
    (inviteLink?.status === "active" && inviteLink.userId === input.userId);
  if (!linkReady || relationship?.status !== "active") return "recovery_required";
  if (user?.activeAthleteId !== input.invitation.athleteId) {
    return "athlete_selection_required";
  }
  return "complete";
}

/**
 * A finished invitation is a navigation, not another acceptance.
 *
 * This reads the same classification as the page and performs no claim,
 * link, relationship, or audit write.
 */
export async function reopenCompletedSupportInvitation(
  db: DbExecutor,
  store: OwnershipStore,
  input: { rawToken: string; userId: string; now?: Date },
): Promise<
  | { ok: true; destination: "/dashboard/support-team"; mutated: false }
  | { ok: false; reason: "not_complete" }
> {
  const preview = await previewSupportInvitation(db, input.rawToken, {
    now: input.now,
    viewerUserId: input.userId,
    store,
  });
  if (preview.status !== "complete") return { ok: false, reason: "not_complete" };
  return {
    ok: true,
    destination: "/dashboard/support-team",
    mutated: false,
  };
}

/**
 * Switch the workspace to the invited athlete when access already exists.
 *
 * The athlete id comes from the token. The relationship is confirmed before
 * selection. This does not claim the invitation, activate a link, insert a
 * relationship, or write `invite_accepted`.
 */
export async function selectAthleteForAcceptedInvitation(
  db: DbExecutor,
  store: OwnershipStore,
  input: { rawToken: string; userId: string; now?: Date },
): Promise<
  | { ok: true; athleteId: string }
  | {
      ok: false;
      reason:
        | "not_found"
        | "expired"
        | "revoked"
        | "already_used"
        | "superseded"
        | "recovery_required";
    }
> {
  const resolved = await resolveInvitationByTokenHash(
    db,
    hashInviteToken(input.rawToken),
    input.now ?? new Date(),
  );
  if (resolved.outcome === "not_found") return { ok: false, reason: "not_found" };
  if (resolved.outcome === "pending") return { ok: false, reason: "recovery_required" };
  if (resolved.outcome !== "already_accepted") {
    return { ok: false, reason: resolved.outcome };
  }
  if (resolved.invitation.acceptedUserId !== input.userId) {
    return { ok: false, reason: "already_used" };
  }

  const relationship = await store.findActiveRelationship(
    input.userId,
    resolved.invitation.athleteId,
  );
  if (!relationship || relationship.status !== "active") {
    return { ok: false, reason: "recovery_required" };
  }

  await selectInvitedAthlete(store, input.userId, resolved.invitation.athleteId);
  return { ok: true, athleteId: resolved.invitation.athleteId };
}

/** True only when the signed-in viewer is the account that claimed the token. */
export function isResumableClaimant(
  viewerUserId: string | null | undefined,
  acceptedUserId: string | null | undefined,
): boolean {
  return Boolean(viewerUserId && acceptedUserId && viewerUserId === acceptedUserId);
}

/** Test-only injection points after each resumable write. */
export type InvitationAcceptInterrupt = "claim" | "activation" | "relationship";

export class InvitationAcceptanceInterrupted extends Error {
  readonly step: InvitationAcceptInterrupt;

  constructor(step: InvitationAcceptInterrupt) {
    super(`Invitation acceptance interrupted after ${step}`);
    this.name = "InvitationAcceptanceInterrupted";
    this.step = step;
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
      /**
       * True when this call finished an acceptance that had already claimed
       * the token for this same user — a retry after a partial failure, not a
       * fresh acceptance.
       */
      resumed: boolean;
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
 *
 * ## Why this is not one transaction
 *
 * Acceptance spans four writes: claim the token, activate the link, create the
 * ownership relationship, and record the audit event. Wrapping them is not
 * available where this actually runs — `dbSupportsTransactions` is false on
 * Neon HTTP, which is the production driver — so the sequence is made
 * *resumable* instead of atomic.
 *
 * Every step is idempotent and re-derivable from stored state, and a token
 * already claimed by this same user is treated as work to finish rather than
 * as "already used". That is what makes a retry safe: a failure after the
 * claim used to leave the invitee holding a spent invitation and no
 * relationship, with no way forward. Now the same link, opened again by the
 * same account, completes the remaining steps.
 *
 * A token claimed by a *different* user is still refused.
 */
export async function acceptSupportInvitation(
  db: DbExecutor,
  store: OwnershipStore,
  input: {
    rawToken: string;
    userId: string;
    userLabel: string;
    now?: Date;
    /**
     * Test-only. Production callers never pass this. Stops after the named
     * write so a retry can prove the remaining steps finish from stored state.
     */
    interruptAfter?: InvitationAcceptInterrupt;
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

  /*
   * An accepted token is only reusable by the account that claimed it, and
   * only to finish the steps that did not land. Anyone else is refused.
   */
  const resuming = resolved.outcome === "already_accepted";
  if (resuming && resolved.invitation.acceptedUserId !== input.userId) {
    return { ok: false, reason: "already_used" };
  }

  const invitation = resolved.invitation;
  const relationshipType = relationshipTypeForStakeholderRole(invitation.role);
  if (!relationshipType) return { ok: false, reason: "unsupported_role" };

  const link = resuming
    ? await findStakeholderLinkForAthlete(db, {
        linkId: invitation.stakeholderLinkId,
        athleteId: invitation.athleteId,
      })
    : resolved.link;

  const existing = await store.findActiveRelationship(
    input.userId,
    invitation.athleteId,
  );
  if (existing?.relationshipType === "athlete_self") {
    // An athlete cannot join their own support team as a member.
    return { ok: false, reason: "self_invite" };
  }

  /*
   * Parent/coach re-invites used to mint a second link for the same role. The
   * unique (athlete, user, role) index then failed on activate. If this user
   * already holds an active link for the invited role, finish against that
   * link and retire the unused invite row — no manual DB cleanup required.
   *
   * On resume, the invite's own link may already have been revoked by that
   * reuse path. An active same-role link for this user is still success.
   */
  const alreadyActive = await findActiveStakeholderLinkForUser(db, {
    athleteId: invitation.athleteId,
    userId: input.userId,
  });
  const canReuseActive =
    Boolean(alreadyActive) && alreadyActive!.role === invitation.role;
  const accessLinkId = canReuseActive
    ? alreadyActive!.id
    : link?.status === "active" && link.userId === input.userId
      ? link.id
      : null;

  /*
   * A finished acceptance is not a partial recovery. Re-entering the write
   * path would claim nothing new and still append another invite_accepted
   * audit, which is what made a completed reopen look like a failure and
   * spend another full database round trip.
   */
  if (resuming && existing && accessLinkId) {
    const activeAthleteId = (await store.findUserById(input.userId))?.activeAthleteId;
    if (activeAthleteId === invitation.athleteId) {
      return {
        ok: true,
        athleteId: invitation.athleteId,
        linkId: accessLinkId,
        role: invitation.role,
        relationshipType,
        existingRelationshipType: existing.relationshipType,
        resumed: true,
      };
    }
  }

  if ((!link || link.status === "revoked") && !canReuseActive) {
    return { ok: false, reason: "revoked" };
  }

  if (!resuming) {
    const claimed = await claimInvitationForUser(db, {
      invitationId: invitation.id,
      userId: input.userId,
      now,
    });
    if (!claimed) return { ok: false, reason: "already_used" };
    if (input.interruptAfter === "claim") {
      throw new InvitationAcceptanceInterrupted("claim");
    }
  }

  let resolvedLinkId = link?.id ?? alreadyActive!.id;
  let linkReady = false;

  if (canReuseActive && alreadyActive) {
    resolvedLinkId = alreadyActive.id;
    linkReady = true;
    if (link && link.id !== alreadyActive.id && link.status !== "revoked") {
      await revokeStakeholderLinkRecord(db, {
        linkId: link.id,
        athleteId: invitation.athleteId,
        now,
      });
    }
  } else {
    /*
     * Activation matches only `invited`/`paused`, so on a resume it returns
     * null because the row is already `active`. That is success, not failure —
     * but only when the active row belongs to this user.
     */
    const activated = await activateStakeholderLink(db, {
      linkId: link!.id,
      userId: input.userId,
      now,
    });
    linkReady =
      activated !== null ||
      (link!.status === "active" && link!.userId === input.userId);
    if (activated) resolvedLinkId = activated.id;
  }

  if (!linkReady) {
    if (!resuming) {
      await releaseClaimedInvitation(db, { invitationId: invitation.id, now });
    }
    return { ok: false, reason: "revoked" };
  }
  if (input.interruptAfter === "activation") {
    throw new InvitationAcceptanceInterrupted("activation");
  }

  /*
   * The ownership relationship carries the permission ceiling the rest of the
   * app enforces. When the invitee already holds one for this athlete, it is
   * left alone rather than widened by a new invite. The invitee's own
   * athlete_self record on a *different* athlete is untouched.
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
  if (input.interruptAfter === "relationship") {
    throw new InvitationAcceptanceInterrupted("relationship");
  }

  await insertSupportAuditEvent(db, {
    athleteId: invitation.athleteId,
    actorUserId: input.userId,
    actorLabel: input.userLabel,
    action: "invite_accepted",
    entityType: "athlete_stakeholder_links",
    entityId: resolvedLinkId,
    summary: resuming
      ? `Completed ${invitation.role} invite acceptance after a partial failure`
      : alreadyActive && alreadyActive.role === invitation.role
        ? `Re-accepted ${invitation.role} invite against existing active link`
        : `Accepted ${invitation.role} invite`,
    beforeJson: { status: link?.status ?? alreadyActive?.status ?? null },
    afterJson: { status: "active", role: invitation.role },
    metadata: {
      relationshipType,
      reusedExistingRelationship: existing?.relationshipType ?? null,
      reusedExistingLink: alreadyActive?.id === resolvedLinkId,
      resumed: resuming,
    },
  });

  return {
    ok: true,
    athleteId: invitation.athleteId,
    linkId: resolvedLinkId,
    role: invitation.role,
    relationshipType,
    existingRelationshipType: existing?.relationshipType ?? null,
    resumed: resuming,
  };
}

/**
 * Finish acceptance by selecting the invited athlete.
 *
 * Failure here is retryable. The relationship already exists; the caller must
 * not report complete success while the previous athlete remains selected.
 */
export async function selectInvitedAthlete(
  store: OwnershipStore,
  userId: string,
  athleteId: string,
): Promise<void> {
  await store.setActiveAthleteId(userId, athleteId);
  const user = await store.findUserById(userId);
  if (!user || user.activeAthleteId !== athleteId) {
    throw new Error("active_athlete_selection_failed");
  }
  const relationship = await store.findActiveRelationship(userId, athleteId);
  if (!relationship || relationship.status !== "active") {
    throw new Error("active_athlete_relationship_missing");
  }
}
