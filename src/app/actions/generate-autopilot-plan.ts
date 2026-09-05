"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import {
  assertDemoMutationsAllowed,
  redactProductionError,
} from "@/lib/dev/mvp-guards";
import { generateAutopilotPlan } from "@/lib/autopilot/generate-plan";
import { requirePrimaryOwnedAthleteRead } from "@/lib/auth/page-guards";
import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";

export async function generateAutopilotPlanAction(
  athleteId?: string,
  options?: { forceRegenerate?: boolean },
) {
  try {
    assertDemoMutationsAllowed();
    const access = await requirePrimaryOwnedAthleteRead("journey");
    if (athleteId && athleteId !== access.athleteId) {
      throw new OwnershipAuthorizationError();
    }
    const plan = await generateAutopilotPlan(db, access.athleteId, options);
    revalidatePath("/dashboard");
    return { success: true as const, plan };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Plan generation failed"),
    };
  }
}
