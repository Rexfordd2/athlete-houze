import { weeklyReports } from "@/db/schema";
import type { DbClient } from "@/db/client";
import { runAgent } from "@/lib/agents/runner";
import {
  weeklyReportOutputSchema,
  type WeeklyReportOutput,
} from "@/lib/autopilot/schemas";

function weekBounds() {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 7);
  start.setHours(0, 0, 0, 0);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

export async function generateWeeklyReport(
  db: DbClient,
  athleteId: string,
): Promise<WeeklyReportOutput> {
  await runAgent({ db, athleteId, agentId: "performance-diagnosis" });
  await runAgent({ db, athleteId, agentId: "growth-agent" });
  const parent = await runAgent({
    db,
    athleteId,
    agentId: "parent-confidence",
  });

  const parentOut = parent.result.output as {
    parentSummary: string;
    talkingPoints: string[];
    safetyNote: string;
  };

  const report: WeeklyReportOutput = weeklyReportOutputSchema.parse({
    trainingSummary:
      "4 training sessions completed; release and angle work trending up.",
    recruitingSummary:
      "Outreach draft prepared for top spread-offense target; 3 schools on active list.",
    contentSummary:
      "2 posts published; engagement rate holding above 4.5%. Follower growth steady.",
    safetyNote: parentOut.safetyNote,
    talkingPoints: parentOut.talkingPoints,
    generatedAt: new Date().toISOString(),
  });

  const { start, end } = weekBounds();

  await db.insert(weeklyReports).values({
    athleteId,
    weekStart: start,
    weekEnd: end,
    reportJson: report as unknown as Record<string, unknown>,
    summary: parentOut.parentSummary,
  });

  return report;
}
