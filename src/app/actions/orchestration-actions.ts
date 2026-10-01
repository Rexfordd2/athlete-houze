"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import {
  assertDemoMutationAllowed,
  redactProductionError,
} from "@/lib/dev/mvp-guards";
import { runHouzeGmOrchestration } from "@/lib/orchestration";
import { DEMO_ATHLETE_ID } from "@/lib/constants";

export async function runWeeklyOrchestrationAction(athleteId = DEMO_ATHLETE_ID) {
  try {
    assertDemoMutationAllowed();
    const result = await runHouzeGmOrchestration(db, {
      athleteId,
      runType: "weekly",
      triggerSource: "dashboard_weekly_button",
      createActions: true,
      createWeeklyReview: true,
      createNotificationDrafts: true,
    });
    revalidatePath("/dashboard");
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Weekly orchestration failed"),
    };
  }
}

export async function runManualOrchestrationAction(athleteId = DEMO_ATHLETE_ID) {
  try {
    assertDemoMutationAllowed();
    const result = await runHouzeGmOrchestration(db, {
      athleteId,
      runType: "manual",
      triggerSource: "dashboard_manual_button",
      createActions: true,
      createWeeklyReview: false,
      createNotificationDrafts: true,
    });
    revalidatePath("/dashboard");
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Manual orchestration failed"),
    };
  }
}

export async function generateWeeklyReviewAction(athleteId = DEMO_ATHLETE_ID) {
  try {
    assertDemoMutationAllowed();
    const result = await runHouzeGmOrchestration(db, {
      athleteId,
      runType: "weekly",
      triggerSource: "dashboard_weekly_review_action",
      forceFullRun: false,
      createActions: false,
      createWeeklyReview: true,
      createNotificationDrafts: false,
    });
    revalidatePath("/dashboard");
    return {
      success: true as const,
      runId: result.runId,
      reviewId: result.weeklyReviewId,
      headline: result.gmOutput.headline,
    };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Weekly review generation failed"),
    };
  }
}
