import { and, asc, eq, ne } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  alumniFunds,
  alumniImpactCredits,
  autopilotActions,
  campaignDeliverables,
  coachOutreach,
  contentAssets,
  trainingSessions,
} from "@/db/schema";
import {
  computeScoreDeltas,
  createGraphSnapshot,
} from "@/lib/athlete-graph/create-graph-snapshot";
import { buildAthleteContext } from "@/lib/athlete-graph/build-athlete-context";
import type { MomentumScores } from "@/lib/athlete-graph/types";
import type { CompletionPayload } from "./action-schemas";
import type { AutopilotActionRow } from "./create-actions-from-plan";

export interface CompleteActionResult {
  completedAction: AutopilotActionRow;
  updatedMomentumScores: MomentumScores;
  scoreDeltas: Record<keyof MomentumScores, number>;
  newSnapshotId: string;
  nextRecommendedAction?: AutopilotActionRow;
}

async function createDomainRecord(
  db: DbClient,
  action: AutopilotActionRow,
  payload: CompletionPayload,
): Promise<Record<string, unknown>> {
  const created: Record<string, unknown> = {};

  switch (action.category) {
    case "training": {
      // TODO: Integrate with real training platform / wearable sync
      const [session] = await db
        .insert(trainingSessions)
        .values({
          athleteId: action.athleteId,
          sessionType: "autopilot",
          focus: action.title,
          durationMinutes: 45,
          completed: true,
          notes: payload.notes ?? action.description,
          scheduledAt: new Date(),
        })
        .returning({ id: trainingSessions.id });
      if (session) created.trainingSessionId = session.id;
      break;
    }
    case "content": {
      // TODO: Integrate with real media upload pipeline
      const [asset] = await db
        .insert(contentAssets)
        .values({
          athleteId: action.athleteId,
          assetType: "video",
          title: action.title,
          description: action.description,
          url: payload.evidenceUrl || "https://demo.athletehouze.com/content/placeholder",
          status: "ready",
        })
        .returning({ id: contentAssets.id });
      if (asset) created.uploadedContentAssetId = asset.id;
      break;
    }
    case "recruiting": {
      // TODO: Integrate with real email / DM sending
      const [outreach] = await db
        .insert(coachOutreach)
        .values({
          athleteId: action.athleteId,
          messageDraft: action.description,
          coachRole: "GA",
          status: "sent",
          sentAt: new Date(),
        })
        .returning({ id: coachOutreach.id });
      if (outreach) created.coachOutreachId = outreach.id;
      break;
    }
    case "opportunity": {
      // TODO: Integrate with sponsor campaign management platform
      const context = await buildAthleteContext(db, action.athleteId);
      const pending = context.brandOpportunity.deliverables.find(
        (d) => d.status === "draft" || d.status === "pending_review",
      );

      if (pending) {
        await db
          .update(campaignDeliverables)
          .set({ status: "submitted" })
          .where(eq(campaignDeliverables.id, pending.id));
        created.campaignDeliverableId = pending.id;
      }

      const unlockMeta = action.metadata?.alumniImpactUnlock as
        | { unlockCondition?: string; status?: string }
        | undefined;
      if (unlockMeta?.status === "eligible" || unlockMeta?.status === "in_progress") {
        const [fund] = await db
          .select()
          .from(alumniFunds)
          .where(eq(alumniFunds.athleteId, action.athleteId))
          .limit(1);
        if (fund) {
          const [credit] = await db
            .insert(alumniImpactCredits)
            .values({
              athleteId: action.athleteId,
              alumniFundId: fund.id,
              creditAmount: 1,
              reason: unlockMeta.unlockCondition ?? "Alumni Growth Credit unlock",
              earnedAt: new Date(),
            })
            .returning({ id: alumniImpactCredits.id });
          if (credit) created.alumniImpactCreditId = credit.id;
        }
      }
      break;
    }
    case "recovery": {
      const [session] = await db
        .insert(trainingSessions)
        .values({
          athleteId: action.athleteId,
          sessionType: "recovery",
          focus: action.title,
          durationMinutes: 15,
          completed: true,
          notes: payload.notes ?? "Recovery session logged via autopilot",
          scheduledAt: new Date(),
        })
        .returning({ id: trainingSessions.id });
      if (session) created.trainingSessionId = session.id;
      break;
    }
    case "parent":
      // Parent actions update approval only — no domain record
      break;
    default:
      break;
  }

  return created;
}

export async function completeAutopilotAction(
  db: DbClient,
  actionId: string,
  payload: CompletionPayload = {},
): Promise<CompleteActionResult> {
  const [action] = await db
    .select()
    .from(autopilotActions)
    .where(eq(autopilotActions.id, actionId))
    .limit(1);

  if (!action) {
    throw new Error(`Action not found: ${actionId}`);
  }

  if (action.status === "completed") {
    throw new Error("Action is already completed");
  }

  const domainIds = await createDomainRecord(db, action, payload);
  const mergedMetadata = {
    ...(action.metadata ?? {}),
    ...payload,
    ...domainIds,
    completedVia: "autopilot-demo",
  };

  const [completedAction] = await db
    .update(autopilotActions)
    .set({
      status: "completed",
      completedAt: new Date(),
      approvalStatus:
        action.category === "parent" ? "approved" : action.approvalStatus,
      metadata: mergedMetadata,
      updatedAt: new Date(),
    })
    .where(eq(autopilotActions.id, actionId))
    .returning();

  if (!completedAction) {
    throw new Error("Failed to update action");
  }

  const snapshot = await createGraphSnapshot(db, action.athleteId);
  const scoreDeltas = computeScoreDeltas(
    snapshot.momentum,
    snapshot.previousMomentum,
  );

  const [nextRecommendedAction] = await db
    .select()
    .from(autopilotActions)
    .where(
      and(
        eq(autopilotActions.athleteId, action.athleteId),
        eq(autopilotActions.status, "todo"),
        ne(autopilotActions.id, actionId),
      ),
    )
    .orderBy(asc(autopilotActions.priority), asc(autopilotActions.dueDate))
    .limit(1);

  return {
    completedAction,
    updatedMomentumScores: snapshot.momentum,
    scoreDeltas,
    newSnapshotId: snapshot.snapshotId,
    nextRecommendedAction,
  };
}
