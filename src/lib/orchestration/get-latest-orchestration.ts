import { desc, eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  notificationDrafts,
  orchestrationRuns,
  weeklyAutopilotReviews,
} from "@/db/schema";
import type { LatestOrchestrationBundle } from "./types";

export async function getLatestOrchestration(
  db: DbClient,
  athleteId: string,
): Promise<LatestOrchestrationBundle> {
  const [latestRun] = await db
    .select()
    .from(orchestrationRuns)
    .where(eq(orchestrationRuns.athleteId, athleteId))
    .orderBy(desc(orchestrationRuns.createdAt))
    .limit(1);

  const [weeklyReview] = await db
    .select()
    .from(weeklyAutopilotReviews)
    .where(eq(weeklyAutopilotReviews.athleteId, athleteId))
    .orderBy(desc(weeklyAutopilotReviews.weekStart))
    .limit(1);

  const drafts = latestRun
    ? await db
        .select()
        .from(notificationDrafts)
        .where(eq(notificationDrafts.orchestrationRunId, latestRun.id))
        .orderBy(desc(notificationDrafts.createdAt))
    : await db
        .select()
        .from(notificationDrafts)
        .where(eq(notificationDrafts.athleteId, athleteId))
        .orderBy(desc(notificationDrafts.createdAt))
        .limit(10);

  return {
    latestRun: latestRun ?? null,
    weeklyReview: weeklyReview ?? null,
    notificationDrafts: drafts,
  };
}
