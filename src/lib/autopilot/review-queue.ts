import { and, desc, eq, or } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  agentRuns,
  autopilotActions,
  autopilotPlans,
} from "@/db/schema";
import { buildAthleteContext } from "@/lib/athlete-graph/build-athlete-context";

export type ReviewQueueItemType =
  | "action"
  | "agent_run"
  | "autopilot_plan"
  | "campaign_deliverable";

export interface ReviewQueueItem {
  id: string;
  type: ReviewQueueItemType;
  title: string;
  summary: string;
  approvalStatus: string;
  humanReviewRequired: boolean;
  createdAt: Date;
  category?: string;
}

export async function getReviewQueue(
  db: DbClient,
  athleteId: string,
): Promise<ReviewQueueItem[]> {
  const items: ReviewQueueItem[] = [];

  const actions = await db
    .select()
    .from(autopilotActions)
    .where(
      and(
        eq(autopilotActions.athleteId, athleteId),
        or(
          eq(autopilotActions.humanReviewRequired, true),
          eq(autopilotActions.status, "needs_review"),
          eq(autopilotActions.status, "submitted"),
          eq(autopilotActions.approvalStatus, "needs_review"),
        ),
      ),
    )
    .orderBy(desc(autopilotActions.createdAt));

  for (const action of actions) {
    items.push({
      id: action.id,
      type: "action",
      title: action.title,
      summary: action.whyItMatters,
      approvalStatus: action.approvalStatus,
      humanReviewRequired: action.humanReviewRequired,
      createdAt: action.createdAt,
      category: action.category,
    });
  }

  const runs = await db
    .select()
    .from(agentRuns)
    .where(
      and(
        eq(agentRuns.athleteId, athleteId),
        eq(agentRuns.approvalStatus, "needs_review"),
      ),
    )
    .orderBy(desc(agentRuns.createdAt))
    .limit(10);

  for (const run of runs) {
    items.push({
      id: run.id,
      type: "agent_run",
      title: `${run.agentId} output`,
      summary: run.reviewReason ?? "Agent output pending review",
      approvalStatus: run.approvalStatus,
      humanReviewRequired: run.humanReviewRequired,
      createdAt: run.createdAt,
    });
  }

  const plans = await db
    .select()
    .from(autopilotPlans)
    .where(
      and(
        eq(autopilotPlans.athleteId, athleteId),
        eq(autopilotPlans.approvalStatus, "needs_review"),
      ),
    )
    .orderBy(desc(autopilotPlans.createdAt))
    .limit(5);

  for (const plan of plans) {
    items.push({
      id: plan.id,
      type: "autopilot_plan",
      title: `Autopilot plan — ${plan.planDate.toISOString().slice(0, 10)}`,
      summary: plan.reviewReason ?? "Daily plan pending parent/operator review",
      approvalStatus: plan.approvalStatus,
      humanReviewRequired: plan.humanReviewRequired,
      createdAt: plan.createdAt,
    });
  }

  const context = await buildAthleteContext(db, athleteId);
  const pendingDeliverables = context.brandOpportunity.deliverables.filter(
    (d) => d.status === "draft" || d.status === "pending_review",
  );

  for (const deliverable of pendingDeliverables) {
    items.push({
      id: deliverable.id,
      type: "campaign_deliverable",
      title: deliverable.title,
      summary: `${deliverable.deliverableType} deliverable — ${deliverable.status}`,
      approvalStatus: deliverable.status,
      humanReviewRequired: true,
      createdAt: deliverable.createdAt,
      category: "opportunity",
    });
  }

  return items.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}
