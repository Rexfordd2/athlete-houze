"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import {
  assertDemoMutationsAllowed,
  redactProductionError,
} from "@/lib/dev/mvp-guards";
import { generateWeeklyReport } from "@/lib/autopilot/generate-weekly-report";
import { DEMO_ATHLETE_ID } from "@/lib/constants";

export async function generateWeeklyReportAction(athleteId = DEMO_ATHLETE_ID) {
  try {
    assertDemoMutationsAllowed();
    const report = await generateWeeklyReport(db, athleteId);
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/profile");
    return { success: true as const, report };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Report generation failed"),
    };
  }
}
