import "server-only";

import type { DbExecutor } from "@/db/client";
import type { SupportBoardCaller } from "./board-access";
import { deriveSupportSignals } from "./derive-signals";
import { buildFamilySummary, type FamilySummaryModel } from "./family-summary";
import {
  projectCheckInsForCaller,
  projectOpenRequestsForCaller,
  projectSupportSignalsForCaller,
} from "./project-board";
import { readSupportTeamState } from "./repository";
import {
  stakeholderRoleLabel,
  viewerRoleLabel,
  type SupportAuditEvent,
  type SupportCheckIn,
  type SupportCheckInRequest,
} from "./types";

/**
 * Read the Parent/Coach Board.
 *
 * This is strictly read-only. Opening the board used to expire invitations and
 * create check-in requests as a side effect of rendering; those now happen only
 * in an explicit, authorized workflow, so a page view can never write.
 */

export interface BoardMemberView {
  id: string;
  role: string;
  roleLabel: string;
  status: string;
  displayLabel: string | null;
  canReadScopes: string[];
  invitedAt: string | null;
  activatedAt: string | null;
  isSelf: boolean;
}

export interface BoardPendingInviteView {
  id: string;
  roleLabel: string;
  tokenPrefix: string;
  expiresAt: string;
  deliveryStatus: string;
  deliveryChannel: string;
}

export interface ParentCoachBoardModel {
  athleteId: string;
  athleteDisplayName: string;
  isYouth: boolean;
  youthExplanation: string;
  viewerRoleLabel: string;
  viewerLinkId: string | null;
  canManageMembers: boolean;
  /** Check-in kind this caller is entitled to submit, when any. */
  submittableKind: SupportCheckIn["kind"] | null;
  members: BoardMemberView[];
  pendingInvites: BoardPendingInviteView[];
  openRequests: SupportCheckInRequest[];
  checkIns: SupportCheckIn[];
  auditEvents: SupportAuditEvent[];
  signalReasons: string[];
  familySummary: FamilySummaryModel;
  deliveryHonestyNote: string;
}

const SUBMITTABLE_KIND: Record<string, SupportCheckIn["kind"]> = {
  guardian: "parent_pulse",
  coach: "coach_verification",
  trainer: "trainer_checkin",
  operator: "operator_review",
};

export async function loadParentCoachBoard(
  db: DbExecutor,
  input: {
    caller: SupportBoardCaller;
    athleteDisplayName: string;
    isYouth: boolean;
    youthExplanation: string;
    /** Account reference date used when no check-in has ever been submitted. */
    since?: Date | null;
    now?: Date;
  },
): Promise<ParentCoachBoardModel> {
  const now = input.now ?? new Date();
  const { caller } = input;

  const [state, derived] = await Promise.all([
    readSupportTeamState(db, {
      athleteId: caller.athleteId,
      athleteDisplayName: input.athleteDisplayName,
      isYouth: input.isYouth,
    }),
    deriveSupportSignals(db, {
      athleteId: caller.athleteId,
      since: input.since ?? null,
      now,
    }),
  ]);

  const projection = {
    relationshipType: caller.relationshipType,
    link: caller.link,
    effectiveReadVisibilities: caller.effectiveReadVisibilities,
  };
  const checkIns = projectCheckInsForCaller(projection, state.checkIns);
  const openRequests = projectOpenRequestsForCaller(projection, state.requests);
  /*
   * `derived.signals` and `derived.reasons` span every row because trigger
   * selection needs them to. Only the projected view is allowed past this
   * point — it feeds both the board and the printable summary, so the two
   * cannot disagree about what this caller may see.
   */
  const visibleSignals = projectSupportSignalsForCaller(
    projection,
    derived.records,
    now,
  );

  const submittableKind = caller.stakeholderRole
    ? caller.link
      ? (SUBMITTABLE_KIND[caller.stakeholderRole] ?? null)
      : null
    : "athlete_checkin";

  return {
    athleteId: caller.athleteId,
    athleteDisplayName: state.athleteDisplayName,
    isYouth: state.isYouth,
    youthExplanation: input.youthExplanation,
    viewerRoleLabel: viewerRoleLabel(caller.relationshipType),
    viewerLinkId: caller.link?.id ?? null,
    canManageMembers: caller.canManageMembers,
    submittableKind,
    members: state.links.map((link) => ({
      id: link.id,
      role: link.role,
      roleLabel: stakeholderRoleLabel(link.role),
      status: link.status,
      displayLabel: link.displayLabel,
      canReadScopes: link.canReadScopes,
      invitedAt: link.invitedAt,
      activatedAt: link.activatedAt,
      isSelf: caller.link?.id === link.id,
    })),
    // Outstanding token metadata is member-management detail, not a team view.
    pendingInvites: caller.canManageMembers
      ? state.invitations
          .filter((invitation) => invitation.status === "pending")
          .map((invitation) => ({
            id: invitation.id,
            roleLabel: stakeholderRoleLabel(invitation.role),
            tokenPrefix: invitation.tokenPrefix,
            expiresAt: invitation.expiresAt,
            deliveryStatus: invitation.deliveryStatus,
            deliveryChannel: invitation.deliveryChannel,
          }))
      : [],
    openRequests,
    checkIns,
    auditEvents: caller.canManageMembers ? state.auditEvents : [],
    signalReasons: visibleSignals.reasons,
    familySummary: buildFamilySummary({
      athleteDisplayName: state.athleteDisplayName,
      isYouth: state.isYouth,
      youthExplanation: input.youthExplanation,
      members: state.links,
      openRequests,
      checkIns,
      openBarrierDomains: visibleSignals.openBarrierDomains,
      signalReasons: visibleSignals.reasons,
      now,
    }),
    deliveryHonestyNote:
      "Invitations default to a secure copyable link. Athlete Houze never claims an email was sent unless a tested provider send succeeds.",
  };
}
