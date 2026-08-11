"use server";

import { revalidatePath } from "next/cache";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import {
  getOwnershipStore,
  requireCurrentInternalUser,
  OwnershipAuthorizationError,
} from "@/lib/auth";
import { assertDemoMutationAllowed, redactProductionError } from "@/lib/dev/mvp-guards";
import type { StakeholderRole } from "@/db/schema/athlete-graph";
import {
  acceptInvitation,
  changeLinkRole,
  createInvitation,
  peekInvitation,
  revokeLink,
  submitCheckIn,
  validateAthleteCheckIn,
  validateCoachVerification,
  validateParentPulse,
  validateTrainerCheckIn,
  withSupportTeamState,
  type AthleteCheckInPayload,
  type CoachVerificationPayload,
  type ParentPulsePayload,
  type TrainerCheckInPayload,
} from "@/lib/support-team";

async function resolveOwnedSupportAthlete(): Promise<{
  athleteId: string;
  displayName: string;
}> {
  const store = getOwnershipStore();
  const user = await requireCurrentInternalUser(store);
  const relationships = await store.listActiveRelationshipsForUser(user.id);
  const self = relationships.find((r) => r.relationshipType === "athlete_self");
  const athleteId = self?.athleteId ?? relationships[0]?.athleteId;
  if (!athleteId || athleteId === DEMO_ATHLETE_ID) {
    throw new OwnershipAuthorizationError();
  }
  const athlete = await store.findAthleteById(athleteId);
  return {
    athleteId,
    displayName: athlete?.displayName ?? "Athlete",
  };
}

function athletePrincipal(athleteId: string) {
  return {
    kind: "athlete" as const,
    athleteId,
    label: "athlete:self",
  };
}

export async function inviteSupportMemberAction(input: {
  role: StakeholderRole;
  displayLabel?: string;
  preferEmail?: boolean;
}) {
  try {
    assertDemoMutationAllowed();
    const owned = await resolveOwnedSupportAthlete();
    const result = await withSupportTeamState(
      owned.athleteId,
      { athleteDisplayName: owned.displayName, isYouth: true },
      (state) =>
        createInvitation(state, {
          role: input.role,
          displayLabel: input.displayLabel,
          actor: athletePrincipal(owned.athleteId),
          preferEmail: input.preferEmail,
          // Invitation email path is not a tested product mailer — always fall back.
          emailConfiguredAndTested: false,
        }),
    );
    revalidatePath("/dashboard/support-team");
    return {
      success: true as const,
      invitePath: result.invitePath,
      rawToken: result.rawToken,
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

export async function revokeSupportMemberAction(input: { linkId: string }) {
  try {
    assertDemoMutationAllowed();
    const owned = await resolveOwnedSupportAthlete();
    await withSupportTeamState(
      owned.athleteId,
      { athleteDisplayName: owned.displayName },
      (state) =>
        revokeLink(state, {
          linkId: input.linkId,
          actor: athletePrincipal(owned.athleteId),
          reason: "athlete_revoke",
        }),
    );
    revalidatePath("/dashboard/support-team");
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
}) {
  try {
    assertDemoMutationAllowed();
    const owned = await resolveOwnedSupportAthlete();
    await withSupportTeamState(
      owned.athleteId,
      { athleteDisplayName: owned.displayName },
      (state) =>
        changeLinkRole(state, {
          linkId: input.linkId,
          newRole: input.newRole,
          actor: athletePrincipal(owned.athleteId),
        }),
    );
    revalidatePath("/dashboard/support-team");
    return { success: true as const };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not change role"),
    };
  }
}

export async function acceptSupportInviteAction(input: { token: string }) {
  try {
    assertDemoMutationAllowed();
    const owned = await resolveOwnedSupportAthlete();
    // Resolve athlete by scanning is not scalable; token hash lookup on owned athlete.
    const stateResult = await withSupportTeamState(
      owned.athleteId,
      { athleteDisplayName: owned.displayName },
      (state) => {
        const peek = peekInvitation(state, input.token);
        if (!peek.found) {
          throw new Error(peek.expired ? "Invitation expired" : "Invitation not found");
        }
        return acceptInvitation(state, {
          rawToken: input.token,
          acceptedLabel: "invitee",
        });
      },
    );
    revalidatePath("/dashboard/support-team");
    revalidatePath(`/invite/${input.token}`);
    return {
      success: true as const,
      role: stateResult.role,
      linkId: stateResult.id,
    };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not accept invitation"),
    };
  }
}

export async function submitAthleteCheckInAction(input: {
  requestId?: string;
  payload: Partial<AthleteCheckInPayload>;
}) {
  try {
    assertDemoMutationAllowed();
    const owned = await resolveOwnedSupportAthlete();
    const payload = validateAthleteCheckIn(input.payload);
    await withSupportTeamState(
      owned.athleteId,
      { athleteDisplayName: owned.displayName },
      (state) =>
        submitCheckIn(state, {
          actor: athletePrincipal(owned.athleteId),
          kind: "athlete_checkin",
          payload,
          requestId: input.requestId,
        }),
    );
    revalidatePath("/dashboard/support-team");
    return { success: true as const };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not submit check-in"),
    };
  }
}

export async function submitParentPulseAction(input: {
  linkId: string;
  requestId?: string;
  payload: Partial<ParentPulsePayload>;
}) {
  try {
    assertDemoMutationAllowed();
    const owned = await resolveOwnedSupportAthlete();
    const payload = validateParentPulse(input.payload);
    await withSupportTeamState(
      owned.athleteId,
      { athleteDisplayName: owned.displayName },
      (state) =>
        submitCheckIn(state, {
          actor: {
            kind: "stakeholder",
            athleteId: owned.athleteId,
            linkId: input.linkId,
            role: "guardian",
            label: "parent",
          },
          kind: "parent_pulse",
          payload,
          requestId: input.requestId,
        }),
    );
    revalidatePath("/dashboard/support-team");
    return { success: true as const };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not submit parent pulse"),
    };
  }
}

export async function submitCoachVerificationAction(input: {
  linkId: string;
  requestId?: string;
  payload: Partial<CoachVerificationPayload>;
}) {
  try {
    assertDemoMutationAllowed();
    const owned = await resolveOwnedSupportAthlete();
    const payload = validateCoachVerification(input.payload);
    await withSupportTeamState(
      owned.athleteId,
      { athleteDisplayName: owned.displayName },
      (state) =>
        submitCheckIn(state, {
          actor: {
            kind: "stakeholder",
            athleteId: owned.athleteId,
            linkId: input.linkId,
            role: "coach",
            label: "coach",
          },
          kind: "coach_verification",
          payload,
          requestId: input.requestId,
        }),
    );
    revalidatePath("/dashboard/support-team");
    return { success: true as const };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not submit coach verification"),
    };
  }
}

export async function submitTrainerCheckInAction(input: {
  linkId: string;
  requestId?: string;
  payload: Partial<TrainerCheckInPayload>;
}) {
  try {
    assertDemoMutationAllowed();
    const owned = await resolveOwnedSupportAthlete();
    const payload = validateTrainerCheckIn(input.payload);
    await withSupportTeamState(
      owned.athleteId,
      { athleteDisplayName: owned.displayName },
      (state) =>
        submitCheckIn(state, {
          actor: {
            kind: "stakeholder",
            athleteId: owned.athleteId,
            linkId: input.linkId,
            role: "trainer",
            label: "trainer",
          },
          kind: "trainer_checkin",
          payload,
          requestId: input.requestId,
        }),
    );
    revalidatePath("/dashboard/support-team");
    return { success: true as const };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not submit trainer check-in"),
    };
  }
}

export async function peekSupportInviteAction(token: string) {
  try {
    const owned = await resolveOwnedSupportAthlete();
    const peek = await withSupportTeamState(
      owned.athleteId,
      { athleteDisplayName: owned.displayName },
      (state) => peekInvitation(state, token),
    );
    return { success: true as const, ...peek };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not load invitation"),
    };
  }
}
