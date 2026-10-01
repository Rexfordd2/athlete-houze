"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { redactProductionError } from "@/lib/dev/mvp-guards";
import { generateAutopilotPlan } from "@/lib/autopilot/generate-plan";
import { requireAutopilotWriteAccess } from "@/lib/autopilot/authorize-autopilot-entity";
import { requirePrimaryOwnedAthleteRead } from "@/lib/auth/page-guards";
import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";

/**
 * Generating a plan is a write for the athlete it belongs to, so it requires
 * real write access rather than a demo-mutation flag. A submitted athleteId is
 * only accepted when it matches the caller's own resolved athlete.
 */
export async function generateAutopilotPlanAction(
  athleteId?: string,
  options?: { forceRegenerate?: boolean },
) {
  try {
    const access = await requirePrimaryOwnedAthleteRead("journey");
    if (athleteId && athleteId !== access.athleteId) {
      throw new OwnershipAuthorizationError();
    }
    await requireAutopilotWriteAccess(access.athleteId);
    const plan = await generateAutopilotPlan(db, access.athleteId, options);
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/autopilot");
    return { success: true as const, plan };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Plan generation failed"),
    };
  }
}
