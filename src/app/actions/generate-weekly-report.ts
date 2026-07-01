"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { generateWeeklyReport } from "@/lib/autopilot/generate-weekly-report";
import { DEMO_ATHLETE_ID } from "@/lib/constants";

export async function generateWeeklyReportAction(athleteId = DEMO_ATHLETE_ID) {
  const report = await generateWeeklyReport(db, athleteId);
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/profile");
  return { success: true, report };
}
