"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import {
  assertDemoMutationsAllowed,
  redactProductionError,
} from "@/lib/dev/mvp-guards";
import { generateAutopilotPlan } from "@/lib/autopilot/generate-plan";
import { DEMO_ATHLETE_ID } from "@/lib/constants";

export async function generateAutopilotPlanAction(
  athleteId = DEMO_ATHLETE_ID,
  options?: { forceRegenerate?: boolean },
) {
  try {
    assertDemoMutationsAllowed();
    const plan = await generateAutopilotPlan(db, athleteId, options);
    revalidatePath("/dashboard");
    return { success: true as const, plan };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Plan generation failed"),
    };
  }
}
