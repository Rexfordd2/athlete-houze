import "server-only";

import type { CheckInSignals, SupportPrincipal, SupportTeamOverview } from "./types";
import {
  expirePendingInvitations,
  syncCheckInRequests,
  viewCheckInsForPrincipal,
} from "./engine";
import { loadSupportTeamState, saveSupportTeamState } from "./store";
import { stakeholderRoleLabel } from "./types";

export async function loadSupportTeamOverview(input: {
  athleteId: string;
  athleteDisplayName?: string;
  isYouth?: boolean;
  principal: SupportPrincipal;
  signals?: CheckInSignals;
}): Promise<SupportTeamOverview> {
  const state = await loadSupportTeamState(input.athleteId, {
    athleteDisplayName: input.athleteDisplayName,
    isYouth: input.isYouth,
  });

  expirePendingInvitations(state);
  if (input.signals) {
    syncCheckInRequests(state, input.signals);
  }
  await saveSupportTeamState(state);

  const visibleCheckIns = viewCheckInsForPrincipal(state, input.principal);

  return {
    athleteId: state.athleteId,
    athleteDisplayName: state.athleteDisplayName,
    isYouth: state.isYouth,
    links: state.links.map((l) => ({
      id: l.id,
      role: l.role,
      roleLabel: stakeholderRoleLabel(l.role),
      status: l.status,
      displayLabel: l.displayLabel,
      canReadScopes: l.canReadScopes,
      invitedAt: l.invitedAt,
      activatedAt: l.activatedAt,
    })),
    pendingInvites: state.invitations
      .filter((i) => i.status === "pending")
      .map((i) => ({
        id: i.id,
        role: i.role,
        roleLabel: stakeholderRoleLabel(i.role),
        tokenPrefix: i.tokenPrefix,
        expiresAt: i.expiresAt,
        deliveryStatus: i.deliveryStatus,
        deliveryChannel: i.deliveryChannel,
      })),
    openRequests: state.requests
      .filter((r) => r.status === "open")
      .filter((r) => {
        if (input.principal.kind === "athlete") return true;
        if (!r.stakeholderLinkId) return r.kind === "athlete_checkin";
        return r.stakeholderLinkId === input.principal.linkId;
      })
      .map((r) => ({
        id: r.id,
        kind: r.kind,
        triggerKey: r.triggerKey,
        dueAt: r.dueAt,
        visibility: r.visibility,
      })),
    checkIns: visibleCheckIns,
    recentAudit: state.auditEvents.slice(0, 20),
    deliveryHonestyNote:
      "Invitations default to a secure copyable link. Athlete Houze never claims an email was sent unless a tested provider send succeeds.",
  };
}
