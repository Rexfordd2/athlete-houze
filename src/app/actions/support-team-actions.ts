"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import type { StakeholderRole } from "@/db/schema/athlete-graph";
import {
  getOwnershipStore,
  requireCurrentInternalUser,
  OwnershipAuthorizationError,
} from "@/lib/auth";
import { AuthenticationRequiredError } from "@/lib/auth/identity";
import { redactProductionError } from "@/lib/dev/mvp-guards";
import { requirePrimaryOwnedAthleteRead } from "@/lib/auth/page-guards";
import {
  requireSupportBoardManageAccess,
  requireSupportBoardReadAccess,
  resolveSupportBoardCaller,
  type SupportBoardCaller,
} from "@/lib/support-team/board-access";
import {
  changeSupportMemberRole,
  refreshSupportCheckInRequests,
  revokeSupportMember,
  submitSupportCheckInRecord,
} from "@/lib/support-team/board-service";
import { EXPECTED_ATHLETE_CHANGED_MESSAGE } from "@/lib/auth/expected-athlete";
import {
  acceptSupportInvitation,
  createSupportInvitationRecord,
  selectAthleteForAcceptedInvitation,
  selectInvitedAthlete,
} from "@/lib/support-team/invitations";
import { deriveYouthStatus } from "@/lib/support-team/youth-status";
import {
  validateAthleteCheckIn,
  validateCoachVerification,
  validateParentPulse,
  validateTrainerCheckIn,
  type AthleteCheckInPayload,
  type CoachVerificationPayload,
  type ParentPulsePayload,
  type SupportCheckInPayload,
  type TrainerCheckInPayload,
} from "@/lib/support-team";

const BOARD_PATH = "/dashboard/support-team";

const INVITABLE_ROLES: StakeholderRole[] = [
  "guardian",
  "coach",
  "trainer",
  "operator",
];

class ExpectedAthleteChangedError extends Error {
  constructor() {
    super(EXPECTED_ATHLETE_CHANGED_MESSAGE);
    this.name = "ExpectedAthleteChangedError";
  }
}

/**
 * The athlete always comes from the signed-in user's stored relationship, so a
 * caller cannot name the athlete they want to act on. The optional expected id
 * is a consistency check only: a form opened for A must not write after the
 * viewer selected B. Managers additionally clear the narrower
 * `support_team_manage` write.
 */
async function resolveCaller(
  mode: "read" | "manage",
  expectedAthleteId?: string,
): Promise<{ caller: SupportBoardCaller; displayName: string }> {
  const primary = await requirePrimaryOwnedAthleteRead("coach_relevant");
  const athleteId = primary.athleteId;
  if (expectedAthleteId && expectedAthleteId !== athleteId) {
    throw new ExpectedAthleteChangedError();
  }
  const access =
    mode === "manage"
      ? await requireSupportBoardManageAccess(athleteId)
      : await requireSupportBoardReadAccess(athleteId);
  const caller = await resolveSupportBoardCaller(db, access, athleteId);
  const athlete = await getOwnershipStore().findAthleteById(athleteId);
  return { caller, displayName: athlete?.displayName ?? "Athlete" };
}

async function youthFor(athleteId: string): Promise<boolean> {
  const athlete = await getOwnershipStore().findAthleteById(athleteId);
  if (!athlete) return false;
  const youth = await deriveYouthStatus(db, {
    athleteId,
    classification: athlete.classification,
    gradYear: athlete.gradYear,
  });
  return youth.isYouth;
}

export async function inviteSupportMemberAction(input: {
  role: StakeholderRole;
  displayLabel?: string;
  preferEmail?: boolean;
  expectedAthleteId?: string;
}) {
  try {
    if (!INVITABLE_ROLES.includes(input.role)) {
      throw new OwnershipAuthorizationError();
    }
    const { caller } = await resolveCaller("manage", input.expectedAthleteId);
    const result = await createSupportInvitationRecord(db, {
      athleteId: caller.athleteId,
      role: input.role,
      displayLabel: input.displayLabel,
      createdByUserId: caller.userId,
      createdByLabel: caller.label,
      isYouth: await youthFor(caller.athleteId),
      preferEmail: input.preferEmail,
      // No product mailer has been tested end to end, so email never claims
      // success — the copyable link is the honest fallback.
      emailConfiguredAndTested: false,
    });
    revalidatePath(BOARD_PATH);
    return {
      success: true as const,
      invitePath: result.invitePath,
      deliveryMessage: result.deliveryMessage,
      deliveryStatus: result.invitation.deliveryStatus,
      role: result.link.role,
      expiresAt: result.invitation.expiresAt,
    };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not create invitation"),
    };
  }
}

export async function revokeSupportMemberAction(input: {
  linkId: string;
  expectedAthleteId?: string;
}) {
  try {
    const { caller } = await resolveCaller("manage", input.expectedAthleteId);
    await revokeSupportMember(db, getOwnershipStore(), {
      caller,
      linkId: input.linkId,
      reason: "member_removed",
    });
    revalidatePath(BOARD_PATH);
    return { success: true as const };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not revoke member"),
    };
  }
}

export async function changeSupportMemberRoleAction(input: {
  linkId: string;
  newRole: StakeholderRole;
  expectedAthleteId?: string;
}) {
  try {
    if (!INVITABLE_ROLES.includes(input.newRole)) {
      throw new OwnershipAuthorizationError();
    }
    const { caller } = await resolveCaller("manage", input.expectedAthleteId);
    await changeSupportMemberRole(db, getOwnershipStore(), {
      caller,
      linkId: input.linkId,
      newRole: input.newRole,
    });
    revalidatePath(BOARD_PATH);
    return { success: true as const };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not change role"),
    };
  }
}

/**
 * Recompute open requests on demand. This is the only path that writes check-in
 * requests, so rendering the board never mutates anything.
 */
export async function refreshSupportRequestsAction(input?: {
  expectedAthleteId?: string;
}) {
  try {
    const { caller, displayName } = await resolveCaller(
      "read",
      input?.expectedAthleteId,
    );
    const athlete = await getOwnershipStore().findAthleteById(caller.athleteId);
    const result = await refreshSupportCheckInRequests(db, {
      caller,
      athleteDisplayName: displayName,
      isYouth: await youthFor(caller.athleteId),
      since: athlete?.createdAt ?? null,
    });
    revalidatePath(BOARD_PATH);
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not refresh requests"),
    };
  }
}

const INVITE_FAILURE_COPY: Record<string, string> = {
  not_found: "This invitation link is not valid.",
  expired: "This invitation expired. Ask the athlete for a new link.",
  revoked: "This invitation was revoked and no longer grants access.",
  already_used: "This invitation has already been used.",
  superseded:
    "The role on this invitation changed, so the link no longer applies. Ask for a new one.",
  self_invite: "You are already the athlete on this record.",
  unsupported_role: "This invitation role cannot be accepted here.",
};

/**
 * Accept an invitation as the signed-in invitee.
 *
 * The athlete is resolved from the token, not from the caller, so someone with
 * no athlete of their own can accept — and no personal athlete is created for
 * them on the way in.
 */
export async function acceptSupportInviteAction(input: { token: string }) {
  try {
    const store = getOwnershipStore();
    const user = await requireCurrentInternalUser(store);
    const outcome = await acceptSupportInvitation(db, store, {
      rawToken: input.token,
      userId: user.id,
      userLabel: user.fullName?.trim() || user.email,
    });

    if (!outcome.ok) {
      return {
        success: false as const,
        reason: outcome.reason,
        error: INVITE_FAILURE_COPY[outcome.reason] ?? "Invitation is not usable.",
      };
    }

    /*
     * Select the athlete this invitation actually resolved to.
     *
     * Without this the gateway keeps whatever was already selected: a parent
     * with another child active, or a coach who owns their own athlete record,
     * accepts the invite and lands on the wrong board. The id comes from the
     * validated invitation, never from the client, and the relationship was
     * created or confirmed above before it is selected.
     */
    try {
      await selectInvitedAthlete(store, user.id, outcome.athleteId);
    } catch (err) {
      return {
        success: false as const,
        reason: "selection_failed" as const,
        athleteId: outcome.athleteId,
        error:
          "Your place on this team is ready, but this athlete could not be selected. Continue to try again.",
        detail: redactProductionError(err, "selection failed"),
      };
    }

    revalidatePath(BOARD_PATH);
    revalidatePath("/dashboard");
    return {
      success: true as const,
      athleteId: outcome.athleteId,
      role: outcome.role,
      linkId: outcome.linkId,
      relationshipType: outcome.relationshipType,
      keptExistingRelationship: outcome.existingRelationshipType,
      resumed: outcome.resumed,
    };
  } catch (err) {
    if (err instanceof AuthenticationRequiredError) {
      return {
        success: false as const,
        reason: "signed_out" as const,
        error: "Sign in with the account that received this invite, then accept.",
      };
    }
    return {
      success: false as const,
      reason: "error" as const,
      error: redactProductionError(err, "Could not accept invitation"),
    };
  }
}

/**
 * Select the invited athlete when the invitation is already fully accepted.
 *
 * The token is resolved server-side and the relationship is confirmed before
 * the active athlete changes. This does not re-run invitation acceptance.
 */
export async function selectInvitedAthleteFromInviteAction(input: { token: string }) {
  try {
    const store = getOwnershipStore();
    const user = await requireCurrentInternalUser(store);
    const outcome = await selectAthleteForAcceptedInvitation(db, store, {
      rawToken: input.token,
      userId: user.id,
    });
    if (!outcome.ok) {
      return {
        success: false as const,
        reason: outcome.reason,
        error:
          outcome.reason === "recovery_required"
            ? "Your access is not finished yet. Continue to complete the remaining step."
            : INVITE_FAILURE_COPY[outcome.reason] ?? "Invitation is not usable.",
      };
    }
    revalidatePath(BOARD_PATH);
    revalidatePath("/dashboard");
    return { success: true as const, athleteId: outcome.athleteId };
  } catch (err) {
    if (err instanceof AuthenticationRequiredError) {
      return {
        success: false as const,
        reason: "signed_out" as const,
        error: "Sign in with the account that received this invite, then accept.",
      };
    }
    return {
      success: false as const,
      reason: "error" as const,
      error: redactProductionError(err, "Could not switch athletes"),
    };
  }
}

export async function submitAthleteCheckInAction(input: {
  requestId?: string;
  payload: Partial<AthleteCheckInPayload>;
  expectedAthleteId?: string;
}) {
  return submitCheckIn(
    "athlete_checkin",
    validateAthleteCheckIn(input.payload),
    input.requestId,
    input.expectedAthleteId,
  );
}

export async function submitParentPulseAction(input: {
  requestId?: string;
  payload: Partial<ParentPulsePayload>;
  expectedAthleteId?: string;
}) {
  return submitCheckIn(
    "parent_pulse",
    validateParentPulse(input.payload),
    input.requestId,
    input.expectedAthleteId,
  );
}

export async function submitCoachVerificationAction(input: {
  requestId?: string;
  payload: Partial<CoachVerificationPayload>;
  expectedAthleteId?: string;
}) {
  return submitCheckIn(
    "coach_verification",
    validateCoachVerification(input.payload),
    input.requestId,
    input.expectedAthleteId,
  );
}

export async function submitTrainerCheckInAction(input: {
  requestId?: string;
  payload: Partial<TrainerCheckInPayload>;
  expectedAthleteId?: string;
}) {
  return submitCheckIn(
    "trainer_checkin",
    validateTrainerCheckIn(input.payload),
    input.requestId,
    input.expectedAthleteId,
  );
}

/**
 * The caller's own link is resolved server-side rather than submitted, so a
 * parent cannot file a coach verification by passing a coach's link id.
 */
async function submitCheckIn(
  kind: Parameters<typeof submitSupportCheckInRecord>[1]["kind"],
  payload: SupportCheckInPayload,
  requestId: string | undefined,
  expectedAthleteId?: string,
) {
  try {
    const { caller } = await resolveCaller(
      "read",
      requestId ? undefined : expectedAthleteId,
    );
    await submitSupportCheckInRecord(db, {
      caller,
      kind,
      payload,
      requestId: requestId ?? null,
    });
    revalidatePath(BOARD_PATH);
    return { success: true as const };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not submit check-in"),
    };
  }
}
