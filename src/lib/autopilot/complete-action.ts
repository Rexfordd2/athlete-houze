import { and, asc, eq, ne } from "drizzle-orm";
import {
  dbSupportsTransactions,
  type DbClient,
  type DbExecutor,
} from "@/db/client";
import {
  campaignDeliverables,
  coachOutreach,
  contentAssets,
  trainingSessions,
} from "@/db/schema";
import {
  awardAlumniImpactCredit,
  resolveAlumniFundId,
} from "@/lib/alumni/award-alumni-impact-credit";
import { checkAlumniImpactEligibility } from "@/lib/alumni/check-alumni-impact-eligibility";
import {
  computeScoreDeltas,
  createGraphSnapshot,
} from "@/lib/athlete-graph/create-graph-snapshot";
import { buildAthleteContext } from "@/lib/athlete-graph/build-athlete-context";
import type { MomentumScores } from "@/lib/athlete-graph/types";
import { createReviewEvent } from "@/lib/reviews/create-review-event";
import type { CompletionPayload } from "./action-schemas";
import type { AutopilotActionRow } from "./create-actions-from-plan";
import { ACTION_KEYS, autopilotActions } from "@/db/schema";
import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";
import {
  actorStillAuthorized,
  lockActorRelationship,
  type AutopilotActor,
} from "./autopilot-actor";

export interface AlumniCreditResult {
  awarded: boolean;
  creditId?: string;
  existing: boolean;
  unlockKey?: string;
}

export interface CompleteActionResult {
  completedAction: AutopilotActionRow;
  updatedMomentumScores: MomentumScores;
  scoreDeltas: Record<keyof MomentumScores, number>;
  newSnapshotId: string;
  reviewEventsCreated: string[];
  alumniCreditResult?: AlumniCreditResult;
  nextRecommendedAction?: AutopilotActionRow;
}

type TransactionClient = DbExecutor;

function reportedDurationMinutes(
  payload: CompletionPayload,
): number | null {
  return typeof payload.durationMinutes === "number" &&
    Number.isFinite(payload.durationMinutes) &&
    payload.durationMinutes > 0
    ? payload.durationMinutes
    : null;
}

function existingDomainId(
  action: AutopilotActionRow,
  key: string,
): string | undefined {
  const value = action.metadata?.[key];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

async function createDomainRecord(
  db: TransactionClient,
  action: AutopilotActionRow,
  payload: CompletionPayload,
): Promise<{
  domainIds: Record<string, unknown>;
  alumniCreditResult?: AlumniCreditResult;
}> {
  const created: Record<string, unknown> = {
    evidenceKind: payload.evidenceKind ?? "self_reported",
    plannedDurationMinutes: null,
    recordedDurationMinutes: null,
  };
  let alumniCreditResult: AlumniCreditResult | undefined;

  if (action.actionKey === ACTION_KEYS.fitmap) {
    created.fitMapReviewedAt = new Date().toISOString();
    created.outreachDelivery = "none";
    return { domainIds: created };
  }

  switch (action.category) {
    case "training": {
      const existingId = existingDomainId(action, "trainingSessionId");
      if (existingId) {
        created.trainingSessionId = existingId;
        break;
      }
      const durationMinutes = reportedDurationMinutes(payload);
      created.recordedDurationMinutes = durationMinutes;
      const [session] = await db
        .insert(trainingSessions)
        .values({
          athleteId: action.athleteId,
          sessionType: "autopilot",
          focus: action.title,
          durationMinutes,
          completed: true,
          notes: payload.notes ?? action.description,
          scheduledAt: new Date(),
        })
        .returning({ id: trainingSessions.id });
      if (session) created.trainingSessionId = session.id;
      break;
    }
    case "content": {
      const existingId = existingDomainId(action, "uploadedContentAssetId");
      if (existingId) {
        created.uploadedContentAssetId = existingId;
        break;
      }
      const evidenceUrl = payload.evidenceUrl?.trim();
      if (!evidenceUrl) {
        created.evidenceMissing = true;
        break;
      }
      const [asset] = await db
        .insert(contentAssets)
        .values({
          athleteId: action.athleteId,
          assetType: "video",
          title: action.title,
          description: action.description,
          url: evidenceUrl,
          status: "ready",
        })
        .returning({ id: contentAssets.id });
      if (asset) created.uploadedContentAssetId = asset.id;
      break;
    }
    case "recruiting": {
      if (action.actionKey === ACTION_KEYS.fitmap) {
        created.fitMapReviewedAt = new Date().toISOString();
        created.outreachDelivery = "none";
        break;
      }
      const existingId = existingDomainId(action, "coachOutreachId");
      if (existingId) {
        created.coachOutreachId = existingId;
        created.outreachDelivery = "draft";
        break;
      }
      const [outreach] = await db
        .insert(coachOutreach)
        .values({
          athleteId: action.athleteId,
          messageDraft: action.description,
          coachRole: "unknown",
          status: "draft",
          sentAt: null,
        })
        .returning({ id: coachOutreach.id });
      if (outreach) created.coachOutreachId = outreach.id;
      created.outreachDelivery = "draft";
      break;
    }
    case "opportunity": {
      const existingCreditId = action.metadata?.alumniImpactCreditId;
      if (typeof existingCreditId === "string") {
        created.alumniImpactCreditId = existingCreditId;
        alumniCreditResult = {
          awarded: false,
          creditId: existingCreditId,
          existing: true,
        };
        break;
      }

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

      const eligibility = checkAlumniImpactEligibility(context);
      const unlockMeta = action.metadata?.alumniImpactUnlock as
        | { unlockCondition?: string; status?: string }
        | undefined;

      if (
        eligibility.status === "eligible" ||
        unlockMeta?.status === "eligible" ||
        unlockMeta?.status === "in_progress"
      ) {
        const fundId = await resolveAlumniFundId(db, action.athleteId);
        if (fundId && eligibility.status === "eligible") {
          alumniCreditResult = await awardAlumniImpactCredit(db, {
            athleteId: action.athleteId,
            alumniFundId: fundId,
            sourceActionId: action.id,
            sourcePlanId: action.planId ?? undefined,
            unlockKey: eligibility.unlockKey,
            reason:
              unlockMeta?.unlockCondition ??
              eligibility.unlockCondition,
          });
          if (alumniCreditResult.creditId) {
            created.alumniImpactCreditId = alumniCreditResult.creditId;
          }
        }
      }
      break;
    }
    case "recovery": {
      const existingId = existingDomainId(action, "trainingSessionId");
      if (existingId) {
        created.trainingSessionId = existingId;
        break;
      }
      const durationMinutes = reportedDurationMinutes(payload);
      created.recordedDurationMinutes = durationMinutes;
      const [session] = await db
        .insert(trainingSessions)
        .values({
          athleteId: action.athleteId,
          sessionType: "recovery",
          focus: action.title,
          durationMinutes,
          completed: true,
          notes: payload.notes ?? "Recovery notes logged via autopilot",
          scheduledAt: new Date(),
        })
        .returning({ id: trainingSessions.id });
      if (session) created.trainingSessionId = session.id;
      break;
    }
    case "parent":
      break;
    default:
      break;
  }

  return { domainIds: created, alumniCreditResult };
}

async function runCompleteAutopilotAction(
  tx: TransactionClient,
  actor: AutopilotActor,
  actionId: string,
  payload: CompletionPayload,
  options: { lockRow: boolean },
): Promise<CompleteActionResult> {
  const reviewEventsCreated: string[] = [];

  if (options.lockRow) await lockActorRelationship(tx, actor);

  const actionQuery = tx
    .select()
    .from(autopilotActions)
    .where(
      and(
        eq(autopilotActions.id, actionId),
        eq(autopilotActions.athleteId, actor.athleteId),
        actorStillAuthorized(actor),
      ),
    );
  const [action] = options.lockRow
    ? await actionQuery.for("update").limit(1)
    : await actionQuery.limit(1);

  // Another athlete's action and a missing action look the same to the caller.
  if (!action) throw new OwnershipAuthorizationError();

  if (action.status === "completed") {
    const snapshot = await createGraphSnapshot(tx, action.athleteId);
    const scoreDeltas = computeScoreDeltas(
      snapshot.momentum,
      snapshot.previousMomentum,
    );
    const [nextRecommendedAction] = await tx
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
      completedAction: action,
      updatedMomentumScores: snapshot.momentum,
      scoreDeltas,
      newSnapshotId: snapshot.snapshotId,
      reviewEventsCreated: [],
      alumniCreditResult: undefined,
      nextRecommendedAction,
    };
  }

  if (action.status === "skipped") {
    throw new Error("Action is skipped and cannot be completed");
  }

  if (action.approvalStatus === "rejected") {
    throw new Error("Action was rejected and cannot be completed");
  }

  if (action.humanReviewRequired && action.approvalStatus !== "approved") {
    throw new Error("Action requires human review approval before completion");
  }

  // Claim the row first so a concurrent Neon HTTP retry cannot insert a second
  // domain record. Interactive transactions are not available on that path.
  const pendingMetadata = {
    ...(action.metadata ?? {}),
    ...payload,
    completedVia: "athlete-recorded",
  };

  const [claimed] = await tx
    .update(autopilotActions)
    .set({
      status: "completed",
      completedAt: new Date(),
      approvalStatus:
        action.category === "parent" ? "approved" : action.approvalStatus,
      metadata: pendingMetadata,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(autopilotActions.id, actionId),
        eq(autopilotActions.athleteId, actor.athleteId),
        ne(autopilotActions.status, "completed"),
        actorStillAuthorized(actor),
      ),
    )
    .returning();

  if (!claimed) {
    const [already] = await tx
      .select()
      .from(autopilotActions)
      .where(
        and(
          eq(autopilotActions.id, actionId),
          eq(autopilotActions.athleteId, actor.athleteId),
        ),
      )
      .limit(1);
    if (already?.status === "completed") {
      return runCompleteAutopilotAction(tx, actor, actionId, payload, options);
    }
    // The relationship was revoked or replaced after the action was read.
    throw new OwnershipAuthorizationError();
  }

  const { domainIds, alumniCreditResult } = await createDomainRecord(
    tx,
    action,
    payload,
  );
  const mergedMetadata = {
    ...pendingMetadata,
    ...domainIds,
  };

  const [completedAction] = await tx
    .update(autopilotActions)
    .set({
      metadata: mergedMetadata,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(autopilotActions.id, actionId),
        eq(autopilotActions.athleteId, actor.athleteId),
      ),
    )
    .returning();

  if (action.humanReviewRequired) {
    const eventId = await createReviewEvent(tx, {
      entityType: "autopilot_action",
      entityId: actionId,
      athleteId: action.athleteId,
      eventType: "auto_flagged",
      reason: "Action completed after review approval",
      metadata: { completedAt: new Date().toISOString() },
    });
    reviewEventsCreated.push(eventId);
  }

  const snapshot = await createGraphSnapshot(tx, action.athleteId);
  const scoreDeltas = computeScoreDeltas(
    snapshot.momentum,
    snapshot.previousMomentum,
  );

  const [nextRecommendedAction] = await tx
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
    completedAction: completedAction ?? { ...claimed, metadata: mergedMetadata },
    updatedMomentumScores: snapshot.momentum,
    scoreDeltas,
    newSnapshotId: snapshot.snapshotId,
    reviewEventsCreated,
    alumniCreditResult,
    nextRecommendedAction,
  };
}

/**
 * Complete an action for an actor whose access to the action's athlete was
 * already checked. The check is repeated in the write itself, so a revoked or
 * replaced relationship, or an action belonging to another athlete, fails with
 * the existence-hiding ownership error.
 */
export async function completeAutopilotAction(
  db: DbClient,
  actor: AutopilotActor,
  actionId: string,
  payload: CompletionPayload = {},
): Promise<CompleteActionResult> {
  // Neon HTTP on Workers cannot run Drizzle transactions or FOR UPDATE.
  if (!dbSupportsTransactions()) {
    return runCompleteAutopilotAction(db, actor, actionId, payload, {
      lockRow: false,
    });
  }

  return db.transaction(async (tx) =>
    runCompleteAutopilotAction(tx, actor, actionId, payload, { lockRow: true }),
  );
}
