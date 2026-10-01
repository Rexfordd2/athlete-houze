import type { DbExecutor } from "@/db/client";
import { notificationDrafts } from "@/db/schema";
import type { HouzeGmOutput, WeeklyReviewOutput } from "./types";

export interface CreateNotificationDraftsResult {
  draftIds: string[];
}

export async function createNotificationDrafts(
  db: DbExecutor,
  athleteId: string,
  orchestrationRunId: string,
  gmOutput: HouzeGmOutput,
  reviewId?: string,
  weeklyReview?: WeeklyReviewOutput,
): Promise<CreateNotificationDraftsResult> {
  const athleteName =
    gmOutput.headline.split("—")[0]?.trim() ?? "Athlete";

  const drafts = [
    {
      athleteId,
      orchestrationRunId,
      reviewId: reviewId ?? null,
      audience: "parent" as const,
      channel: "email_stub" as const,
      title: "Parent Weekly Brief",
      body: weeklyReview?.parentSummary ?? gmOutput.parentSummary,
      status: "draft" as const,
      metadata: {
        orchestrationRunId,
        reviewId: reviewId ?? null,
        type: "parent_weekly_brief",
      },
    },
    {
      athleteId,
      orchestrationRunId,
      reviewId: reviewId ?? null,
      audience: "athlete" as const,
      channel: "in_app" as const,
      title: "Athlete Next Actions",
      body: [
        `Hi ${athleteName} — here are your top priorities:`,
        ...gmOutput.topPriorities.map((p, i) => `${i + 1}. ${p}`),
        "",
        gmOutput.recommendedActions.length > 0
          ? `Next up: ${gmOutput.recommendedActions[0]!.title}`
          : "Check your dashboard for today's autopilot actions.",
      ].join("\n"),
      status: "draft" as const,
      metadata: {
        orchestrationRunId,
        reviewId: reviewId ?? null,
        type: "athlete_next_actions",
        actionCount: gmOutput.recommendedActions.length,
      },
    },
    {
      athleteId,
      orchestrationRunId,
      reviewId: reviewId ?? null,
      audience: "operator" as const,
      channel: "in_app" as const,
      title: "Operator Risk/Review Alert",
      body: [
        gmOutput.risks.length > 0
          ? `Risks flagged:\n${gmOutput.risks.map((r) => `• ${r}`).join("\n")}`
          : "No critical risks flagged this run.",
        "",
        gmOutput.operatorNotes,
        gmOutput.humanReviewRequired
          ? "\nHuman review required before external distribution."
          : "",
      ].join("\n"),
      status: "draft" as const,
      metadata: {
        orchestrationRunId,
        reviewId: reviewId ?? null,
        type: "operator_risk_alert",
        riskCount: gmOutput.risks.length,
      },
    },
  ];

  const inserted = await db
    .insert(notificationDrafts)
    .values(drafts)
    .returning({ id: notificationDrafts.id });

  return { draftIds: inserted.map((row) => row.id) };
}
