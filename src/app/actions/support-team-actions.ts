"use server";

import { revalidatePath } from "next/cache";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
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

const DEMO_DISPLAY = "Jaylen Carter";

function athletePrincipal() {
  return {
    kind: "athlete" as const,
    athleteId: DEMO_ATHLETE_ID,
    label: "demo:athlete",
  };
}

export async function inviteSupportMemberAction(input: {
  role: StakeholderRole;
  displayLabel?: string;
  preferEmail?: boolean;
}) {
  try {
    assertDemoMutationAllowed();
    const result = await withSupportTeamState(
      DEMO_ATHLETE_ID,
      { athleteDisplayName: DEMO_DISPLAY, isYouth: true },
      (state) =>
        createInvitation(state, {
          role: input.role,
          displayLabel: input.displayLabel,
          actor: athletePrincipal(),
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
    await withSupportTeamState(
      DEMO_ATHLETE_ID,
      { athleteDisplayName: DEMO_DISPLAY },
      (state) =>
        revokeLink(state, {
          linkId: input.linkId,
          actor: athletePrincipal(),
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
    await withSupportTeamState(
      DEMO_ATHLETE_ID,
      { athleteDisplayName: DEMO_DISPLAY },
      (state) =>
        changeLinkRole(state, {
          linkId: input.linkId,
          newRole: input.newRole,
          actor: athletePrincipal(),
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
    // Resolve athlete by scanning is not scalable; token hash lookup on demo athlete.
    const stateResult = await withSupportTeamState(
      DEMO_ATHLETE_ID,
      { athleteDisplayName: DEMO_DISPLAY },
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
    const payload = validateAthleteCheckIn(input.payload);
    await withSupportTeamState(
      DEMO_ATHLETE_ID,
      { athleteDisplayName: DEMO_DISPLAY },
      (state) =>
        submitCheckIn(state, {
          actor: athletePrincipal(),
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
    const payload = validateParentPulse(input.payload);
    await withSupportTeamState(
      DEMO_ATHLETE_ID,
      { athleteDisplayName: DEMO_DISPLAY },
      (state) =>
        submitCheckIn(state, {
          actor: {
            kind: "stakeholder",
            athleteId: DEMO_ATHLETE_ID,
            linkId: input.linkId,
            role: "guardian",
            label: "demo:parent",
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
    const payload = validateCoachVerification(input.payload);
    await withSupportTeamState(
      DEMO_ATHLETE_ID,
      { athleteDisplayName: DEMO_DISPLAY },
      (state) =>
        submitCheckIn(state, {
          actor: {
            kind: "stakeholder",
            athleteId: DEMO_ATHLETE_ID,
            linkId: input.linkId,
            role: "coach",
            label: "demo:coach",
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
    const payload = validateTrainerCheckIn(input.payload);
    await withSupportTeamState(
      DEMO_ATHLETE_ID,
      { athleteDisplayName: DEMO_DISPLAY },
      (state) =>
        submitCheckIn(state, {
          actor: {
            kind: "stakeholder",
            athleteId: DEMO_ATHLETE_ID,
            linkId: input.linkId,
            role: "trainer",
            label: "demo:trainer",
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
    const peek = await withSupportTeamState(
      DEMO_ATHLETE_ID,
      { athleteDisplayName: DEMO_DISPLAY },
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
