import "server-only";

import { and, desc, eq, gt, inArray, isNull, lte } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import {
  athleteGraphAuditEvents,
  athleteStakeholderInvitations,
  athleteStakeholderLinks,
  athleteSupportCheckInRequests,
  athleteSupportCheckIns,
  athletes,
} from "@/db/schema";
import type {
  AthleteDataVisibility,
  AthleteGraphDomain,
  GraphAuditAction,
  StakeholderRole,
} from "@/db/schema/athlete-graph";
import type {
  SupportAuditEvent,
  SupportCheckIn,
  SupportCheckInRequest,
  SupportInvitation,
  SupportStakeholderLink,
  SupportTeamState,
} from "./types";

/**
 * Drizzle persistence for the Parent/Coach Board.
 *
 * The five tables this reads and writes already exist and are migrated
 * (`0015_athlete_graph_progressive.sql`, `0016_support_team_collaboration.sql`).
 * Nothing here swallows a write failure: a dropped write must not be reported
 * as saved, so every function lets the driver error propagate to the caller.
 */

/** Entity types this feature owns inside the shared graph audit table. */
const SUPPORT_AUDIT_ENTITY_TYPES = [
  "athlete_stakeholder_links",
  "athlete_stakeholder_invitations",
  "athlete_support_check_in_requests",
  "athlete_support_check_ins",
  "support_team",
] as const;

const AUDIT_EVENT_LIMIT = 20;
const CHECK_IN_LIMIT = 50;

/**
 * `graph_audit_action` has no `revoke`, `check_in_submitted`, or
 * `check_in_requested` member, and adding one would need a destructive enum
 * change. The precise action is stored in metadata and restored on read, so
 * the board keeps its exact labels with no migration.
 */
const AUDIT_ACTION_FALLBACKS: Record<string, GraphAuditAction> = {
  revoke: "update",
  check_in_submitted: "create",
  check_in_requested: "create",
};

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

function requiredIso(value: Date | null | undefined, fallback: Date): string {
  return (value ?? fallback).toISOString();
}

type LinkRow = typeof athleteStakeholderLinks.$inferSelect;
type InvitationRow = typeof athleteStakeholderInvitations.$inferSelect;
type RequestRow = typeof athleteSupportCheckInRequests.$inferSelect;
type CheckInRow = typeof athleteSupportCheckIns.$inferSelect;
type AuditRow = typeof athleteGraphAuditEvents.$inferSelect;

export function mapLink(row: LinkRow): SupportStakeholderLink {
  return {
    id: row.id,
    athleteId: row.athleteId,
    userId: row.userId,
    guardianId: row.guardianId,
    role: row.role,
    status: row.status,
    displayLabel: row.displayLabel,
    canReadScopes: row.canReadScopes as AthleteDataVisibility[],
    canWriteScopes: row.canWriteScopes as AthleteDataVisibility[],
    authorizedDomains: row.authorizedDomains as AthleteGraphDomain[],
    invitedAt: iso(row.invitedAt),
    activatedAt: iso(row.activatedAt),
    revokedAt: iso(row.revokedAt),
    metadata: row.metadata,
    createdAt: requiredIso(row.createdAt, new Date(0)),
    updatedAt: requiredIso(row.updatedAt, new Date(0)),
  };
}

export function mapInvitation(row: InvitationRow): SupportInvitation {
  return {
    id: row.id,
    stakeholderLinkId: row.stakeholderLinkId,
    athleteId: row.athleteId,
    role: row.role,
    tokenHash: row.tokenHash,
    tokenPrefix: row.tokenPrefix ?? "",
    status: row.status,
    deliveryChannel: row.deliveryChannel,
    deliveryStatus: row.deliveryStatus,
    deliveryDetail: row.deliveryDetail,
    expiresAt: requiredIso(row.expiresAt, new Date(0)),
    acceptedAt: iso(row.acceptedAt),
    acceptedUserId: row.acceptedUserId,
    createdByUserId: row.createdByUserId,
    createdByLabel: row.createdByLabel,
    revokedAt: iso(row.revokedAt),
    metadata: row.metadata,
    createdAt: requiredIso(row.createdAt, new Date(0)),
    updatedAt: requiredIso(row.updatedAt, new Date(0)),
  };
}

function mapRequest(row: RequestRow): SupportCheckInRequest {
  return {
    id: row.id,
    athleteId: row.athleteId,
    stakeholderLinkId: row.stakeholderLinkId,
    kind: row.kind,
    triggerKey: row.triggerKey,
    status: row.status,
    visibility: row.visibility,
    dueAt: iso(row.dueAt),
    completedAt: iso(row.completedAt),
    completedCheckInId: row.completedCheckInId,
    metadata: row.metadata,
    createdAt: requiredIso(row.createdAt, new Date(0)),
    updatedAt: requiredIso(row.updatedAt, new Date(0)),
  };
}

function mapCheckIn(row: CheckInRow): SupportCheckIn {
  const role = (row.metadata as { actorRole?: string } | null)?.actorRole;
  return {
    id: row.id,
    athleteId: row.athleteId,
    stakeholderLinkId: row.stakeholderLinkId,
    requestId: row.requestId,
    kind: row.kind,
    role: row.role ?? (role === "athlete" ? "athlete" : null),
    visibility: row.visibility,
    payload: row.payload,
    actorUserId: row.actorUserId,
    actorLabel: row.actorLabel,
    submittedAt: requiredIso(row.submittedAt, new Date(0)),
    metadata: row.metadata,
    createdAt: requiredIso(row.createdAt, new Date(0)),
    updatedAt: requiredIso(row.updatedAt, new Date(0)),
  };
}

function mapAudit(row: AuditRow): SupportAuditEvent {
  const stored = (row.metadata as { supportAction?: string } | null)
    ?.supportAction;
  return {
    id: row.id,
    athleteId: row.athleteId ?? "",
    actorUserId: row.actorUserId,
    actorLabel: row.actorLabel,
    action: (stored ?? row.action) as SupportAuditEvent["action"],
    entityType: row.entityType,
    entityId: row.entityId,
    summary: row.summary ?? "",
    beforeJson: row.beforeJson ?? null,
    afterJson: row.afterJson ?? null,
    metadata: row.metadata,
    createdAt: requiredIso(row.createdAt, new Date(0)),
  };
}

export interface SupportAuditInput {
  athleteId: string;
  actorUserId: string | null;
  actorLabel: string | null;
  action: SupportAuditEvent["action"];
  entityType: string;
  entityId: string;
  summary: string;
  beforeJson?: Record<string, unknown> | null;
  afterJson?: Record<string, unknown> | null;
  metadata?: Record<string, unknown>;
}

export async function insertSupportAuditEvent(
  db: DbExecutor,
  input: SupportAuditInput,
): Promise<void> {
  const fallback = AUDIT_ACTION_FALLBACKS[input.action];
  await db.insert(athleteGraphAuditEvents).values({
    athleteId: input.athleteId,
    actorUserId: input.actorUserId,
    actorLabel: input.actorLabel,
    action: (fallback ?? input.action) as GraphAuditAction,
    entityType: input.entityType,
    entityId: input.entityId,
    summary: input.summary,
    beforeJson: input.beforeJson ?? null,
    afterJson: input.afterJson ?? null,
    metadata: {
      ...(input.metadata ?? {}),
      ...(fallback ? { supportAction: input.action } : {}),
    },
  });
}

/**
 * Read the whole board for one athlete. Read-only: opening the board must
 * never create, expire, or complete anything.
 */
export async function readSupportTeamState(
  db: DbExecutor,
  input: { athleteId: string; athleteDisplayName: string; isYouth: boolean },
): Promise<SupportTeamState> {
  const [links, invitations, requests, checkIns, audit] = await Promise.all([
    db
      .select()
      .from(athleteStakeholderLinks)
      .where(eq(athleteStakeholderLinks.athleteId, input.athleteId))
      .orderBy(desc(athleteStakeholderLinks.createdAt)),
    db
      .select()
      .from(athleteStakeholderInvitations)
      .where(eq(athleteStakeholderInvitations.athleteId, input.athleteId))
      .orderBy(desc(athleteStakeholderInvitations.createdAt)),
    db
      .select()
      .from(athleteSupportCheckInRequests)
      .where(eq(athleteSupportCheckInRequests.athleteId, input.athleteId))
      .orderBy(desc(athleteSupportCheckInRequests.createdAt)),
    db
      .select()
      .from(athleteSupportCheckIns)
      .where(eq(athleteSupportCheckIns.athleteId, input.athleteId))
      .orderBy(desc(athleteSupportCheckIns.submittedAt))
      .limit(CHECK_IN_LIMIT),
    db
      .select()
      .from(athleteGraphAuditEvents)
      .where(
        and(
          eq(athleteGraphAuditEvents.athleteId, input.athleteId),
          inArray(athleteGraphAuditEvents.entityType, [
            ...SUPPORT_AUDIT_ENTITY_TYPES,
          ]),
        ),
      )
      .orderBy(desc(athleteGraphAuditEvents.createdAt))
      .limit(AUDIT_EVENT_LIMIT),
  ]);

  return {
    athleteId: input.athleteId,
    athleteDisplayName: input.athleteDisplayName,
    isYouth: input.isYouth,
    links: links.map(mapLink),
    invitations: invitations.map(mapInvitation),
    requests: requests.map(mapRequest),
    checkIns: checkIns.map(mapCheckIn),
    auditEvents: audit.map(mapAudit),
    updatedAt: new Date().toISOString(),
  };
}

export async function insertStakeholderLink(
  db: DbExecutor,
  input: {
    athleteId: string;
    role: StakeholderRole;
    displayLabel: string;
    canReadScopes: AthleteDataVisibility[];
    canWriteScopes: AthleteDataVisibility[];
    authorizedDomains: AthleteGraphDomain[];
    invitedAt: Date;
  },
): Promise<LinkRow> {
  const [row] = await db
    .insert(athleteStakeholderLinks)
    .values({
      athleteId: input.athleteId,
      role: input.role,
      status: "invited",
      displayLabel: input.displayLabel,
      canReadScopes: input.canReadScopes,
      canWriteScopes: input.canWriteScopes,
      authorizedDomains: input.authorizedDomains,
      invitedAt: input.invitedAt,
    })
    .returning();
  if (!row) throw new Error("Support member link could not be saved");
  return row;
}

export async function insertStakeholderInvitation(
  db: DbExecutor,
  input: {
    athleteId: string;
    stakeholderLinkId: string;
    role: StakeholderRole;
    tokenHash: string;
    tokenPrefix: string;
    deliveryChannel: InvitationRow["deliveryChannel"];
    deliveryStatus: InvitationRow["deliveryStatus"];
    deliveryDetail: string | null;
    expiresAt: Date;
    createdByUserId: string | null;
    createdByLabel: string | null;
    metadata: Record<string, unknown>;
  },
): Promise<InvitationRow> {
  const [row] = await db
    .insert(athleteStakeholderInvitations)
    .values({
      athleteId: input.athleteId,
      stakeholderLinkId: input.stakeholderLinkId,
      role: input.role,
      tokenHash: input.tokenHash,
      tokenPrefix: input.tokenPrefix,
      status: "pending",
      deliveryChannel: input.deliveryChannel,
      deliveryStatus: input.deliveryStatus,
      deliveryDetail: input.deliveryDetail,
      expiresAt: input.expiresAt,
      createdByUserId: input.createdByUserId,
      createdByLabel: input.createdByLabel,
      metadata: input.metadata,
    })
    .returning();
  if (!row) throw new Error("Invitation could not be saved");
  return row;
}

export type InvitationResolution =
  | { outcome: "not_found" }
  | { outcome: "expired"; invitation: InvitationRow }
  | { outcome: "revoked"; invitation: InvitationRow }
  | { outcome: "already_accepted"; invitation: InvitationRow }
  | { outcome: "superseded"; invitation: InvitationRow }
  | {
      outcome: "pending";
      invitation: InvitationRow;
      link: LinkRow;
      athleteDisplayName: string;
    };

/**
 * Resolve a raw invite token to the athlete it was actually issued for.
 *
 * The token hash is the lookup key across all athletes, so an invitee who has
 * no athlete of their own can still be routed to the right board. Each
 * terminal state is reported distinctly instead of collapsing to "not found",
 * because "expired" and "already used" need different instructions.
 */
export async function resolveInvitationByTokenHash(
  db: DbExecutor,
  tokenHash: string,
  now: Date = new Date(),
): Promise<InvitationResolution> {
  const [invitation] = await db
    .select()
    .from(athleteStakeholderInvitations)
    .where(eq(athleteStakeholderInvitations.tokenHash, tokenHash))
    .limit(1);

  if (!invitation) return { outcome: "not_found" };
  if (invitation.revokedAt || invitation.status === "revoked") {
    return { outcome: "revoked", invitation };
  }
  if (invitation.status === "accepted") {
    return { outcome: "already_accepted", invitation };
  }
  if (invitation.status === "superseded") {
    return { outcome: "superseded", invitation };
  }
  if (
    invitation.status === "expired" ||
    invitation.expiresAt.getTime() <= now.getTime()
  ) {
    return { outcome: "expired", invitation };
  }

  const [link] = await db
    .select()
    .from(athleteStakeholderLinks)
    .where(eq(athleteStakeholderLinks.id, invitation.stakeholderLinkId))
    .limit(1);
  if (!link || link.status === "revoked") {
    return { outcome: "revoked", invitation };
  }

  const [athlete] = await db
    .select({ displayName: athletes.displayName })
    .from(athletes)
    .where(eq(athletes.id, invitation.athleteId))
    .limit(1);

  return {
    outcome: "pending",
    invitation,
    link,
    athleteDisplayName: athlete?.displayName ?? "this athlete",
  };
}

/** Display name for a token the viewer already claimed — used only then. */
export async function findAthleteDisplayName(
  db: DbExecutor,
  athleteId: string,
): Promise<string> {
  const [athlete] = await db
    .select({ displayName: athletes.displayName })
    .from(athletes)
    .where(eq(athletes.id, athleteId))
    .limit(1);
  return athlete?.displayName ?? "this athlete";
}

/**
 * Claim a pending invitation for exactly one user.
 *
 * The status/expiry/revocation predicates live in the UPDATE, so two
 * simultaneous accepts cannot both succeed: the second update matches no row
 * and returns null.
 */
export async function claimInvitationForUser(
  db: DbExecutor,
  input: { invitationId: string; userId: string; now: Date },
): Promise<InvitationRow | null> {
  const [row] = await db
    .update(athleteStakeholderInvitations)
    .set({
      status: "accepted",
      acceptedAt: input.now,
      acceptedUserId: input.userId,
      updatedAt: input.now,
    })
    .where(
      and(
        eq(athleteStakeholderInvitations.id, input.invitationId),
        eq(athleteStakeholderInvitations.status, "pending"),
        isNull(athleteStakeholderInvitations.revokedAt),
        isNull(athleteStakeholderInvitations.acceptedUserId),
        gt(athleteStakeholderInvitations.expiresAt, input.now),
      ),
    )
    .returning();
  return row ?? null;
}

export async function activateStakeholderLink(
  db: DbExecutor,
  input: { linkId: string; userId: string; now: Date },
): Promise<LinkRow | null> {
  const [row] = await db
    .update(athleteStakeholderLinks)
    .set({
      status: "active",
      userId: input.userId,
      activatedAt: input.now,
      updatedAt: input.now,
    })
    .where(
      and(
        eq(athleteStakeholderLinks.id, input.linkId),
        inArray(athleteStakeholderLinks.status, ["invited", "paused"]),
      ),
    )
    .returning();
  return row ?? null;
}

export async function releaseClaimedInvitation(
  db: DbExecutor,
  input: { invitationId: string; now: Date },
): Promise<void> {
  await db
    .update(athleteStakeholderInvitations)
    .set({
      status: "pending",
      acceptedAt: null,
      acceptedUserId: null,
      updatedAt: input.now,
    })
    .where(eq(athleteStakeholderInvitations.id, input.invitationId));
}

export async function revokeStakeholderLinkRecord(
  db: DbExecutor,
  input: { linkId: string; athleteId: string; now: Date },
): Promise<LinkRow | null> {
  const [row] = await db
    .update(athleteStakeholderLinks)
    .set({ status: "revoked", revokedAt: input.now, updatedAt: input.now })
    .where(
      and(
        eq(athleteStakeholderLinks.id, input.linkId),
        eq(athleteStakeholderLinks.athleteId, input.athleteId),
      ),
    )
    .returning();
  if (!row) return null;

  // Outstanding tokens for a revoked member must stop working immediately.
  await db
    .update(athleteStakeholderInvitations)
    .set({ status: "revoked", revokedAt: input.now, updatedAt: input.now })
    .where(
      and(
        eq(athleteStakeholderInvitations.stakeholderLinkId, input.linkId),
        eq(athleteStakeholderInvitations.status, "pending"),
      ),
    );
  return row;
}

export async function updateStakeholderLinkRoleRecord(
  db: DbExecutor,
  input: {
    linkId: string;
    athleteId: string;
    role: StakeholderRole;
    canReadScopes: AthleteDataVisibility[];
    canWriteScopes: AthleteDataVisibility[];
    authorizedDomains: AthleteGraphDomain[];
    now: Date;
  },
): Promise<LinkRow | null> {
  const [row] = await db
    .update(athleteStakeholderLinks)
    .set({
      role: input.role,
      canReadScopes: input.canReadScopes,
      canWriteScopes: input.canWriteScopes,
      authorizedDomains: input.authorizedDomains,
      updatedAt: input.now,
    })
    .where(
      and(
        eq(athleteStakeholderLinks.id, input.linkId),
        eq(athleteStakeholderLinks.athleteId, input.athleteId),
        inArray(athleteStakeholderLinks.status, ["invited", "active", "paused"]),
      ),
    )
    .returning();
  if (!row) return null;

  // A pending token minted for the previous role must not grant the new one.
  await db
    .update(athleteStakeholderInvitations)
    .set({ status: "superseded", updatedAt: input.now })
    .where(
      and(
        eq(athleteStakeholderInvitations.stakeholderLinkId, input.linkId),
        eq(athleteStakeholderInvitations.status, "pending"),
      ),
    );
  return row;
}

export async function expireStalePendingInvitations(
  db: DbExecutor,
  input: { athleteId: string; now: Date },
): Promise<InvitationRow[]> {
  return db
    .update(athleteStakeholderInvitations)
    .set({ status: "expired", updatedAt: input.now })
    .where(
      and(
        eq(athleteStakeholderInvitations.athleteId, input.athleteId),
        eq(athleteStakeholderInvitations.status, "pending"),
        lte(athleteStakeholderInvitations.expiresAt, input.now),
      ),
    )
    .returning();
}

export async function findOpenRequestTriggerKeys(
  db: DbExecutor,
  athleteId: string,
): Promise<string[]> {
  const rows = await db
    .select({ triggerKey: athleteSupportCheckInRequests.triggerKey })
    .from(athleteSupportCheckInRequests)
    .where(
      and(
        eq(athleteSupportCheckInRequests.athleteId, athleteId),
        eq(athleteSupportCheckInRequests.status, "open"),
      ),
    );
  return rows.map((row) => row.triggerKey);
}

export async function insertCheckInRequest(
  db: DbExecutor,
  input: {
    athleteId: string;
    stakeholderLinkId: string | null;
    kind: RequestRow["kind"];
    triggerKey: string;
    visibility: AthleteDataVisibility;
    dueAt: Date | null;
    metadata: Record<string, unknown>;
  },
): Promise<RequestRow | null> {
  const [row] = await db
    .insert(athleteSupportCheckInRequests)
    .values({
      athleteId: input.athleteId,
      stakeholderLinkId: input.stakeholderLinkId,
      kind: input.kind,
      triggerKey: input.triggerKey,
      status: "open",
      visibility: input.visibility,
      dueAt: input.dueAt,
      metadata: input.metadata,
    })
    .returning();
  return row ?? null;
}

export async function findOpenRequestForAthlete(
  db: DbExecutor,
  input: { requestId: string; athleteId: string },
): Promise<RequestRow | null> {
  const [row] = await db
    .select()
    .from(athleteSupportCheckInRequests)
    .where(
      and(
        eq(athleteSupportCheckInRequests.id, input.requestId),
        eq(athleteSupportCheckInRequests.athleteId, input.athleteId),
        eq(athleteSupportCheckInRequests.status, "open"),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function insertCheckIn(
  db: DbExecutor,
  input: {
    athleteId: string;
    stakeholderLinkId: string | null;
    requestId: string | null;
    kind: CheckInRow["kind"];
    role: StakeholderRole | null;
    visibility: AthleteDataVisibility;
    payload: Record<string, unknown>;
    actorUserId: string | null;
    actorLabel: string | null;
    metadata: Record<string, unknown>;
    now: Date;
  },
): Promise<CheckInRow> {
  const [row] = await db
    .insert(athleteSupportCheckIns)
    .values({
      athleteId: input.athleteId,
      stakeholderLinkId: input.stakeholderLinkId,
      requestId: input.requestId,
      kind: input.kind,
      role: input.role,
      visibility: input.visibility,
      payload: input.payload,
      actorUserId: input.actorUserId,
      actorLabel: input.actorLabel,
      metadata: input.metadata,
      submittedAt: input.now,
    })
    .returning();
  if (!row) throw new Error("Check-in could not be saved");
  return row;
}

export async function completeCheckInRequest(
  db: DbExecutor,
  input: {
    requestId: string;
    athleteId: string;
    checkInId: string;
    now: Date;
  },
): Promise<void> {
  await db
    .update(athleteSupportCheckInRequests)
    .set({
      status: "completed",
      completedAt: input.now,
      completedCheckInId: input.checkInId,
      updatedAt: input.now,
    })
    .where(
      and(
        eq(athleteSupportCheckInRequests.id, input.requestId),
        eq(athleteSupportCheckInRequests.athleteId, input.athleteId),
        eq(athleteSupportCheckInRequests.status, "open"),
      ),
    );
}

export async function revokeOrphanInvitedLinksForRole(
  db: DbExecutor,
  input: { athleteId: string; role: StakeholderRole; now: Date },
): Promise<LinkRow[]> {
  const orphans = await db
    .select()
    .from(athleteStakeholderLinks)
    .where(
      and(
        eq(athleteStakeholderLinks.athleteId, input.athleteId),
        eq(athleteStakeholderLinks.role, input.role),
        eq(athleteStakeholderLinks.status, "invited"),
        isNull(athleteStakeholderLinks.userId),
        isNull(athleteStakeholderLinks.revokedAt),
      ),
    );

  const revoked: LinkRow[] = [];
  for (const orphan of orphans) {
    const row = await revokeStakeholderLinkRecord(db, {
      linkId: orphan.id,
      athleteId: input.athleteId,
      now: input.now,
    });
    if (row) revoked.push(row);
  }
  return revoked;
}

export async function supersedePendingInvitationsForRole(
  db: DbExecutor,
  input: { athleteId: string; role: StakeholderRole; now: Date },
): Promise<InvitationRow[]> {
  return db
    .update(athleteStakeholderInvitations)
    .set({ status: "superseded", updatedAt: input.now })
    .where(
      and(
        eq(athleteStakeholderInvitations.athleteId, input.athleteId),
        eq(athleteStakeholderInvitations.role, input.role),
        eq(athleteStakeholderInvitations.status, "pending"),
        isNull(athleteStakeholderInvitations.revokedAt),
        isNull(athleteStakeholderInvitations.acceptedUserId),
      ),
    )
    .returning();
}

/**
 * Load one link and require it to belong to the athlete in play. Every
 * client-submitted `linkId` goes through this before it is trusted.
 */
export async function findStakeholderLinkForAthlete(
  db: DbExecutor,
  input: { linkId: string; athleteId: string },
): Promise<LinkRow | null> {
  const [row] = await db
    .select()
    .from(athleteStakeholderLinks)
    .where(
      and(
        eq(athleteStakeholderLinks.id, input.linkId),
        eq(athleteStakeholderLinks.athleteId, input.athleteId),
      ),
    )
    .limit(1);
  return row ?? null;
}

/**
 * The caller's own active link for an athlete, when they are not the athlete.
 *
 * Revocation must take effect on the next request, so a revoked row is
 * excluded here rather than filtered later in the UI.
 */
export async function findActiveStakeholderLinkForUser(
  db: DbExecutor,
  input: { athleteId: string; userId: string },
): Promise<LinkRow | null> {
  const [row] = await db
    .select()
    .from(athleteStakeholderLinks)
    .where(
      and(
        eq(athleteStakeholderLinks.athleteId, input.athleteId),
        eq(athleteStakeholderLinks.userId, input.userId),
        eq(athleteStakeholderLinks.status, "active"),
        isNull(athleteStakeholderLinks.revokedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

/** Recent check-ins with visibility, so cadence can be projected per caller. */
export async function findRecentCheckIns(
  db: DbExecutor,
  athleteId: string,
): Promise<Array<{ visibility: AthleteDataVisibility; submittedAt: Date }>> {
  return db
    .select({
      visibility: athleteSupportCheckIns.visibility,
      submittedAt: athleteSupportCheckIns.submittedAt,
    })
    .from(athleteSupportCheckIns)
    .where(eq(athleteSupportCheckIns.athleteId, athleteId))
    .orderBy(desc(athleteSupportCheckIns.submittedAt))
    .limit(CHECK_IN_LIMIT);
}

/** Most recent submitted check-in, used to derive how overdue a review is. */
export async function findLatestCheckInAt(
  db: DbExecutor,
  athleteId: string,
): Promise<Date | null> {
  const rows = await findRecentCheckIns(db, athleteId);
  return rows[0]?.submittedAt ?? null;
}
