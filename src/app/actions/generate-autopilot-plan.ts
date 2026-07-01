"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { generateAutopilotPlan } from "@/lib/autopilot/generate-plan";
import { DEMO_ATHLETE_ID } from "@/lib/constants";

export async function generateAutopilotPlanAction(athleteId = DEMO_ATHLETE_ID) {
  const plan = await generateAutopilotPlan(db, athleteId);
  revalidatePath("/dashboard");
  return { success: true, plan };
}
