"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import {
  assertDemoMutationsAllowed,
  redactProductionError,
} from "@/lib/dev/mvp-guards";
import { generateWeeklyReport } from "@/lib/autopilot/generate-weekly-report";
import { requirePrimaryOwnedAthleteRead } from "@/lib/auth/page-guards";
import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";

export async function generateWeeklyReportAction(athleteId?: string) {
  try {
    assertDemoMutationsAllowed();
    const access = await requirePrimaryOwnedAthleteRead("journey");
    if (athleteId && athleteId !== access.athleteId) {
      throw new OwnershipAuthorizationError();
    }
    const report = await generateWeeklyReport(db, access.athleteId);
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
