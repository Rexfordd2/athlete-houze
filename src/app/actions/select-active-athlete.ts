"use server";

import { revalidatePath } from "next/cache";
import { getOwnershipStore } from "@/lib/auth";
import { AuthenticationRequiredError } from "@/lib/auth/identity";
import { requireCurrentInternalUser } from "@/lib/auth/internal-user";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { redactProductionError } from "@/lib/dev/mvp-guards";

/**
 * Choose which linked athlete the workspace is working on.
 *
 * The submitted id is never trusted. It is checked against this user's own
 * stored active relationships before it is selected, so a parent cannot
 * select a child they are not linked to and a revoked relationship stops
 * working immediately. Selection alone grants nothing either way: every page
 * and action still authorizes against the stored relationship, which is what
 * keeps an action opened for athlete A from writing to B after a switch.
 */
export type SelectActiveAthleteResult =
  | { success: true; athleteId: string }
  | { success: false; error: string };

export async function selectActiveAthleteAction(input: {
  athleteId: string;
}): Promise<SelectActiveAthleteResult> {
  try {
    const store = getOwnershipStore();
    const user = await requireCurrentInternalUser(store);
    const athleteId = input.athleteId?.trim();

    if (!athleteId || athleteId === DEMO_ATHLETE_ID) {
      return { success: false, error: "That athlete is not available." };
    }

    const relationship = await store.findActiveRelationship(user.id, athleteId);
    if (!relationship) {
      // Same answer for "not linked" and "revoked": no information either way.
      return { success: false, error: "That athlete is not available." };
    }

    await store.setActiveAthleteId(user.id, athleteId);
    revalidatePath("/dashboard");
    return { success: true, athleteId };
  } catch (err) {
    if (err instanceof AuthenticationRequiredError) {
      return { success: false, error: "Sign in to switch athletes." };
    }
    return {
      success: false,
      error: redactProductionError(err, "Could not switch athletes"),
    };
  }
}
