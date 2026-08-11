import "server-only";

import { randomUUID } from "node:crypto";
import type { StakeholderRole } from "@/db/schema/athlete-graph";
import { filterPayloadForRole, redactAuditPayload } from "./private-fields";
import {
  assertSameAthleteAccess,
  canAuthorOutreachDraft,
  seedLinkScopes,
} from "./permissions";
import {
  addDaysIso,
  generateInviteToken,
  hashInviteToken,
  invitePathForToken,
  tokenPrefix,
  tokensEqual,
} from "./tokens";
import { decideSupportCheckInRequests } from "./triggers";
import {
  INVITE_TTL_DAYS,
  stakeholderRoleLabel,
  type AthleteCheckInPayload,
  type CheckInSignals,
  type CoachVerificationPayload,
  type InviteCreateResult,
  type ParentPulsePayload,
  type SupportAuditEvent,
  type SupportCheckIn,
  type SupportCheckInPayload,
  type SupportCheckInRequest,
  type SupportInvitation,
  type SupportPrincipal,
  type SupportStakeholderLink,
  type SupportTeamState,
  type TrainerCheckInPayload,
} from "./types";

function nowIso(now = new Date()): string {
  return now.toISOString();
}

function pushAudit(
  state: SupportTeamState,
  event: Omit<SupportAuditEvent, "id" | "createdAt"> & { createdAt?: string },
): void {
  state.auditEvents.unshift({
    id: randomUUID(),
    createdAt: event.createdAt ?? nowIso(),
    ...event,
    beforeJson: redactAuditPayload(event.beforeJson),
    afterJson: redactAuditPayload(event.afterJson),
  });
  state.updatedAt = nowIso();
}

export function createEmptySupportTeamState(input: {
  athleteId: string;
  athleteDisplayName: string;
  isYouth?: boolean;
}): SupportTeamState {
  return {
    athleteId: input.athleteId,
    athleteDisplayName: input.athleteDisplayName,
    isYouth: input.isYouth ?? false,
    links: [],
    invitations: [],
    requests: [],
    checkIns: [],
    auditEvents: [],
    updatedAt: nowIso(),
  };
}

export function createInvitation(
  state: SupportTeamState,
  input: {
    role: StakeholderRole;
    displayLabel?: string;
    actor: SupportPrincipal;
    preferEmail?: boolean;
    emailConfiguredAndTested?: boolean;
    now?: Date;
  },
): InviteCreateResult {
  assertSameAthleteAccess(input.actor.athleteId, state.athleteId);
  const actor = input.actor;
  if (actor.kind === "stakeholder") {
    const actorLink = state.links.find((l) => l.id === actor.linkId);
    if (!actorLink || actorLink.status !== "active") {
      throw new Error("Permission denied");
    }
    if (actorLink.role === "coach" || actorLink.role === "trainer") {
      throw new Error("Permission denied");
    }
    if (actorLink.role === "guardian" && input.role === "guardian") {
      throw new Error("Permission denied");
    }
  } else if (actor.kind !== "athlete") {
    throw new Error("Permission denied");
  }

  const now = input.now ?? new Date();
  const scopes = seedLinkScopes(input.role);
  const linkId = randomUUID();
  const link: SupportStakeholderLink = {
    id: linkId,
    athleteId: state.athleteId,
    userId: null,
    guardianId: null,
    role: input.role,
    status: "invited",
    displayLabel: input.displayLabel ?? stakeholderRoleLabel(input.role),
    canReadScopes: scopes.canReadScopes,
    canWriteScopes: scopes.canWriteScopes,
    authorizedDomains: scopes.authorizedDomains,
    invitedAt: nowIso(now),
    activatedAt: null,
    revokedAt: null,
    metadata: {},
    createdAt: nowIso(now),
    updatedAt: nowIso(now),
  };

  const rawToken = generateInviteToken();
  const invitation: SupportInvitation = {
    id: randomUUID(),
    stakeholderLinkId: linkId,
    athleteId: state.athleteId,
    role: input.role,
    tokenHash: hashInviteToken(rawToken),
    tokenPrefix: tokenPrefix(rawToken),
    status: "pending",
    deliveryChannel: "copy_link",
    deliveryStatus: "link_ready",
    deliveryDetail: null,
    expiresAt: addDaysIso(now, INVITE_TTL_DAYS[input.role]),
    acceptedAt: null,
    acceptedUserId: null,
    createdByUserId: actor.userId ?? null,
    createdByLabel: actor.label ?? "athlete",
    revokedAt: null,
    metadata: { youthPath: state.isYouth },
    createdAt: nowIso(now),
    updatedAt: nowIso(now),
  };

  let deliveryMessage =
    "Invite link ready. Copy and share it yourself. Athlete Houze has not emailed this invite.";

  if (input.preferEmail) {
    if (input.emailConfiguredAndTested) {
      invitation.deliveryChannel = "email";
      invitation.deliveryStatus = "email_sent";
      invitation.deliveryDetail = "provider_accepted";
      deliveryMessage = "Invite email sent via configured provider.";
    } else {
      invitation.deliveryChannel = "copy_link";
      invitation.deliveryStatus = "link_ready";
      invitation.deliveryDetail = "email_unavailable_fallback_to_copy_link";
      deliveryMessage =
        "Email invitation is unavailable. Copy this secure link instead — no email was sent.";
    }
  }

  state.links.push(link);
  state.invitations.push(invitation);
  pushAudit(state, {
    athleteId: state.athleteId,
    actorUserId: actor.userId ?? null,
    actorLabel: actor.label ?? "athlete",
    action: "invite_issued",
    entityType: "athlete_stakeholder_invitations",
    entityId: invitation.id,
    summary: `Issued ${input.role} invite (${invitation.deliveryStatus})`,
    beforeJson: null,
    afterJson: {
      role: input.role,
      deliveryStatus: invitation.deliveryStatus,
      tokenPrefix: invitation.tokenPrefix,
    },
    metadata: {},
  });

  return {
    link,
    invitation,
    rawToken,
    invitePath: invitePathForToken(rawToken),
    deliveryMessage,
  };
}

export function peekInvitation(
  state: SupportTeamState,
  rawToken: string,
  now: Date = new Date(),
): {
  found: boolean;
  expired?: boolean;
  role?: StakeholderRole;
  athleteDisplayName?: string;
  deliveryStatus?: SupportInvitation["deliveryStatus"];
} {
  expirePendingInvitations(state, now);
  const hash = hashInviteToken(rawToken);
  const invitation = state.invitations.find(
    (i) => i.status === "pending" && tokensEqual(i.tokenHash, hash),
  );
  if (!invitation) {
    const any = state.invitations.find((i) => tokensEqual(i.tokenHash, hash));
    if (any?.status === "expired") {
      return { found: false, expired: true };
    }
    return { found: false };
  }
  if (new Date(invitation.expiresAt).getTime() <= now.getTime()) {
    invitation.status = "expired";
    invitation.updatedAt = nowIso(now);
    pushAudit(state, {
      athleteId: state.athleteId,
      actorUserId: null,
      actorLabel: "system",
      action: "invite_expired",
      entityType: "athlete_stakeholder_invitations",
      entityId: invitation.id,
      summary: "Invitation expired",
      beforeJson: { status: "pending" },
      afterJson: { status: "expired" },
      metadata: {},
    });
    return { found: false, expired: true };
  }
  return {
    found: true,
    role: invitation.role,
    athleteDisplayName: state.athleteDisplayName,
    deliveryStatus: invitation.deliveryStatus,
  };
}

export function acceptInvitation(
  state: SupportTeamState,
  input: {
    rawToken: string;
    acceptedUserId?: string | null;
    acceptedLabel?: string;
    now?: Date;
  },
): SupportStakeholderLink {
  const now = input.now ?? new Date();
  expirePendingInvitations(state, now);
  const hash = hashInviteToken(input.rawToken);
  const invitation = state.invitations.find(
    (i) => i.status === "pending" && tokensEqual(i.tokenHash, hash),
  );
  if (!invitation) {
    throw new Error("Invitation not found");
  }
  if (new Date(invitation.expiresAt).getTime() <= now.getTime()) {
    invitation.status = "expired";
    throw new Error("Invitation expired");
  }
  const link = state.links.find((l) => l.id === invitation.stakeholderLinkId);
  if (!link || link.status === "revoked" || link.status === "paused") {
    throw new Error("Invitation not found");
  }

  invitation.status = "accepted";
  invitation.acceptedAt = nowIso(now);
  invitation.acceptedUserId = input.acceptedUserId ?? null;
  invitation.updatedAt = nowIso(now);

  link.status = "active";
  link.activatedAt = nowIso(now);
  link.userId = input.acceptedUserId ?? link.userId;
  link.updatedAt = nowIso(now);

  pushAudit(state, {
    athleteId: state.athleteId,
    actorUserId: input.acceptedUserId ?? null,
    actorLabel: input.acceptedLabel ?? "invitee",
    action: "invite_accepted",
    entityType: "athlete_stakeholder_links",
    entityId: link.id,
    summary: `Accepted ${link.role} invite`,
    beforeJson: { status: "invited" },
    afterJson: { status: "active", role: link.role },
    metadata: {},
  });

  return link;
}

export function expirePendingInvitations(
  state: SupportTeamState,
  now: Date = new Date(),
): number {
  let count = 0;
  for (const invitation of state.invitations) {
    if (invitation.status !== "pending") continue;
    if (new Date(invitation.expiresAt).getTime() > now.getTime()) continue;
    invitation.status = "expired";
    invitation.updatedAt = nowIso(now);
    count += 1;
    pushAudit(state, {
      athleteId: state.athleteId,
      actorUserId: null,
      actorLabel: "system",
      action: "invite_expired",
      entityType: "athlete_stakeholder_invitations",
      entityId: invitation.id,
      summary: "Invitation expired",
      beforeJson: { status: "pending" },
      afterJson: { status: "expired" },
      metadata: {},
    });
  }
  return count;
}

export function revokeLink(
  state: SupportTeamState,
  input: {
    linkId: string;
    actor: SupportPrincipal;
    reason?: string;
    now?: Date;
  },
): SupportStakeholderLink {
  assertSameAthleteAccess(input.actor.athleteId, state.athleteId);
  const link = state.links.find((l) => l.id === input.linkId);
  if (!link) throw new Error("Link not found");

  const actor = input.actor;
  if (actor.kind === "stakeholder") {
    const actorLink = state.links.find((l) => l.id === actor.linkId);
    if (!actorLink || actorLink.status !== "active") {
      throw new Error("Permission denied");
    }
    const allowed =
      actorLink.role === "operator" ||
      (actorLink.role === "guardian" &&
        (link.role === "coach" || link.role === "trainer"));
    if (!allowed) throw new Error("Permission denied");
  }

  const now = input.now ?? new Date();
  const before = { status: link.status };
  link.status = "revoked";
  link.revokedAt = nowIso(now);
  link.updatedAt = nowIso(now);

  for (const invitation of state.invitations) {
    if (
      invitation.stakeholderLinkId === link.id &&
      invitation.status === "pending"
    ) {
      invitation.status = "revoked";
      invitation.revokedAt = nowIso(now);
      invitation.updatedAt = nowIso(now);
    }
  }

  pushAudit(state, {
    athleteId: state.athleteId,
    actorUserId: actor.userId ?? null,
    actorLabel: actor.label ?? "actor",
    action: "revoke",
    entityType: "athlete_stakeholder_links",
    entityId: link.id,
    summary: `Revoked ${link.role} link`,
    beforeJson: before,
    afterJson: { status: "revoked", reason: input.reason ?? null },
    metadata: {},
  });

  return link;
}

export function changeLinkRole(
  state: SupportTeamState,
  input: {
    linkId: string;
    newRole: StakeholderRole;
    actor: SupportPrincipal;
    now?: Date;
  },
): SupportStakeholderLink {
  assertSameAthleteAccess(input.actor.athleteId, state.athleteId);
  const actor = input.actor;
  if (actor.kind === "stakeholder") {
    const actorLink = state.links.find((l) => l.id === actor.linkId);
    if (!actorLink || actorLink.role !== "operator" || actorLink.status !== "active") {
      throw new Error("Permission denied");
    }
  } else if (actor.kind !== "athlete") {
    throw new Error("Permission denied");
  }

  const link = state.links.find((l) => l.id === input.linkId);
  if (!link) throw new Error("Link not found");
  if (link.status === "revoked") throw new Error("Link revoked");

  const now = input.now ?? new Date();
  const before = {
    role: link.role,
    canReadScopes: link.canReadScopes,
    canWriteScopes: link.canWriteScopes,
  };
  const scopes = seedLinkScopes(input.newRole);
  link.role = input.newRole;
  link.canReadScopes = scopes.canReadScopes;
  link.canWriteScopes = scopes.canWriteScopes;
  link.authorizedDomains = scopes.authorizedDomains;
  link.updatedAt = nowIso(now);

  for (const invitation of state.invitations) {
    if (
      invitation.stakeholderLinkId === link.id &&
      invitation.status === "pending"
    ) {
      invitation.status = "superseded";
      invitation.updatedAt = nowIso(now);
    }
  }

  pushAudit(state, {
    athleteId: state.athleteId,
    actorUserId: actor.userId ?? null,
    actorLabel: actor.label ?? "athlete",
    action: "role_change",
    entityType: "athlete_stakeholder_links",
    entityId: link.id,
    summary: `Role changed ${before.role} → ${input.newRole}`,
    beforeJson: before,
    afterJson: {
      role: link.role,
      canReadScopes: link.canReadScopes,
      canWriteScopes: link.canWriteScopes,
    },
    metadata: {},
  });

  return link;
}

export function syncCheckInRequests(
  state: SupportTeamState,
  signals: CheckInSignals,
  now: Date = new Date(),
): SupportCheckInRequest[] {
  const proposed = decideSupportCheckInRequests(state, signals, now);
  const created: SupportCheckInRequest[] = [];
  for (const item of proposed) {
    const request: SupportCheckInRequest = {
      id: randomUUID(),
      athleteId: state.athleteId,
      stakeholderLinkId: item.stakeholderLinkId,
      kind: item.kind,
      triggerKey: item.triggerKey,
      status: "open",
      visibility: item.visibility,
      dueAt: item.dueAt,
      completedAt: null,
      completedCheckInId: null,
      metadata: item.metadata,
      createdAt: nowIso(now),
      updatedAt: nowIso(now),
    };
    state.requests.push(request);
    created.push(request);
    pushAudit(state, {
      athleteId: state.athleteId,
      actorUserId: null,
      actorLabel: "system",
      action: "check_in_requested",
      entityType: "athlete_support_check_in_requests",
      entityId: request.id,
      summary: `Requested ${request.kind} (${request.triggerKey})`,
      beforeJson: null,
      afterJson: { kind: request.kind, triggerKey: request.triggerKey },
      metadata: {},
    });
  }
  return created;
}

function visibilityForKind(
  kind: SupportCheckIn["kind"],
): SupportCheckIn["visibility"] {
  switch (kind) {
    case "parent_pulse":
      return "athlete_and_guardian";
    case "coach_verification":
      return "coach_relevant";
    case "trainer_checkin":
      return "support_team";
    case "operator_review":
      return "operator_only";
    default:
      return "support_team";
  }
}

export function submitCheckIn(
  state: SupportTeamState,
  input: {
    actor: SupportPrincipal;
    kind: SupportCheckIn["kind"];
    payload: SupportCheckInPayload;
    requestId?: string | null;
    now?: Date;
  },
): SupportCheckIn {
  assertSameAthleteAccess(input.actor.athleteId, state.athleteId);
  const now = input.now ?? new Date();
  const actor = input.actor;

  if (input.kind === "athlete_checkin" && actor.kind !== "athlete") {
    throw new Error("Permission denied");
  }
  if (input.kind === "parent_pulse") {
    if (actor.kind !== "stakeholder") throw new Error("Permission denied");
    const link = state.links.find((l) => l.id === actor.linkId);
    if (!link || link.status !== "active" || link.role !== "guardian") {
      throw new Error("Permission denied");
    }
  }
  if (input.kind === "coach_verification") {
    if (actor.kind !== "stakeholder") throw new Error("Permission denied");
    const link = state.links.find((l) => l.id === actor.linkId);
    if (!link || link.status !== "active" || link.role !== "coach") {
      throw new Error("Permission denied");
    }
  }
  if (input.kind === "trainer_checkin") {
    if (actor.kind !== "stakeholder") throw new Error("Permission denied");
    const link = state.links.find((l) => l.id === actor.linkId);
    if (!link || link.status !== "active" || link.role !== "trainer") {
      throw new Error("Permission denied");
    }
  }

  // Parents must never submit athlete outreach under cover of check-in
  if (
    actor.kind === "stakeholder" &&
    !canAuthorOutreachDraft(actor) &&
    "outreachDraft" in (input.payload as object)
  ) {
    throw new Error("Permission denied");
  }

  const linkId = actor.kind === "stakeholder" ? actor.linkId : null;
  const checkIn: SupportCheckIn = {
    id: randomUUID(),
    athleteId: state.athleteId,
    stakeholderLinkId: linkId,
    requestId: input.requestId ?? null,
    kind: input.kind,
    role:
      actor.kind === "athlete"
        ? "athlete"
        : state.links.find((l) => l.id === linkId)?.role ?? null,
    visibility: visibilityForKind(input.kind),
    payload: input.payload,
    actorUserId: actor.userId ?? null,
    actorLabel: actor.label ?? null,
    submittedAt: nowIso(now),
    metadata: {},
    createdAt: nowIso(now),
    updatedAt: nowIso(now),
  };

  state.checkIns.unshift(checkIn);

  if (input.requestId) {
    const request = state.requests.find((r) => r.id === input.requestId);
    if (request && request.athleteId === state.athleteId) {
      request.status = "completed";
      request.completedAt = nowIso(now);
      request.completedCheckInId = checkIn.id;
      request.updatedAt = nowIso(now);
    }
  }

  pushAudit(state, {
    athleteId: state.athleteId,
    actorUserId: actor.userId ?? null,
    actorLabel: actor.label ?? "actor",
    action: "check_in_submitted",
    entityType: "athlete_support_check_ins",
    entityId: checkIn.id,
    summary: `Submitted ${checkIn.kind}`,
    beforeJson: null,
    afterJson: { kind: checkIn.kind, visibility: checkIn.visibility },
    metadata: {},
  });

  return checkIn;
}

export function viewCheckInsForPrincipal(
  state: SupportTeamState,
  principal: SupportPrincipal,
): SupportCheckIn[] {
  assertSameAthleteAccess(principal.athleteId, state.athleteId);

  if (principal.kind === "athlete") {
    return state.checkIns.filter((c) => c.visibility !== "operator_only");
  }

  const link = state.links.find((l) => l.id === principal.linkId);
  if (!link || link.status !== "active") return [];

  const role = link.role;
  return state.checkIns
    .filter((c) => link.canReadScopes.includes(c.visibility))
    .map((c) => ({
      ...c,
      payload: filterPayloadForRole(
        role === "guardian"
          ? "guardian"
          : role === "coach"
            ? "coach"
            : role === "trainer"
              ? "trainer"
              : "operator",
        c.payload as Record<string, unknown>,
      ) as SupportCheckInPayload,
    }));
}

export function requireOperatorAccessAudit(
  state: SupportTeamState,
  actor: SupportPrincipal,
  summary: string,
): void {
  assertSameAthleteAccess(actor.athleteId, state.athleteId);
  if (actor.kind !== "stakeholder") {
    throw new Error("Permission denied");
  }
  const link = state.links.find((l) => l.id === actor.linkId);
  if (!link || link.status !== "active" || link.role !== "operator") {
    throw new Error("Permission denied");
  }
  pushAudit(state, {
    athleteId: state.athleteId,
    actorUserId: actor.userId ?? null,
    actorLabel: actor.label ?? "operator",
    action: "operator_access",
    entityType: "support_team",
    entityId: state.athleteId,
    summary,
    beforeJson: null,
    afterJson: null,
    metadata: { reason: "manual_review" },
  });
}

export function validateAthleteCheckIn(
  payload: Partial<AthleteCheckInPayload>,
): AthleteCheckInPayload {
  return {
    actionsCompleted: String(payload.actionsCompleted ?? "").trim(),
    win: String(payload.win ?? "").trim(),
    challenge: String(payload.challenge ?? "").trim(),
    barrier: String(payload.barrier ?? "").trim(),
    lesson: String(payload.lesson ?? "").trim(),
    helpNeeded: String(payload.helpNeeded ?? "").trim(),
    optionalEvidence: payload.optionalEvidence
      ? String(payload.optionalEvidence).trim()
      : undefined,
  };
}

export function validateParentPulse(
  payload: Partial<ParentPulsePayload>,
): ParentPulsePayload {
  return {
    observedChange: String(payload.observedChange ?? "").trim(),
    logisticalBarrier: String(payload.logisticalBarrier ?? "").trim(),
    academicStability: String(payload.academicStability ?? "").trim(),
    supportNeeded: String(payload.supportNeeded ?? "").trim(),
    progressNoticed: String(payload.progressNoticed ?? "").trim(),
  };
}

export function validateCoachVerification(
  payload: Partial<CoachVerificationPayload>,
): CoachVerificationPayload {
  return {
    attendanceOrIntent: String(payload.attendanceOrIntent ?? "").trim(),
    currentStrength: String(payload.currentStrength ?? "").trim(),
    limitingFactor: String(payload.limitingFactor ?? "").trim(),
    recommendation: String(payload.recommendation ?? "").trim(),
    optionalEvidence: payload.optionalEvidence
      ? String(payload.optionalEvidence).trim()
      : undefined,
  };
}

export function validateTrainerCheckIn(
  payload: Partial<TrainerCheckInPayload>,
): TrainerCheckInPayload {
  return {
    domainFocus: String(payload.domainFocus ?? "").trim(),
    readinessNote: String(payload.readinessNote ?? "").trim(),
    limitingFactor: String(payload.limitingFactor ?? "").trim(),
    nextFocus: String(payload.nextFocus ?? "").trim(),
    optionalEvidence: payload.optionalEvidence
      ? String(payload.optionalEvidence).trim()
      : undefined,
  };
}
