import { and, eq, type SQL } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import {
  agentRuns,
  athletePassports,
  autopilotActions,
  autopilotPlans,
  campaignDeliverables,
} from "@/db/schema";
import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";
import {
  actorStillAuthorized,
  type AutopilotActor,
} from "@/lib/autopilot/autopilot-actor";
import { createReviewEvent } from "./create-review-event";
import type { ReviewEntityType, Reviewer } from "./types";
import { DEFAULT_DEMO_REVIEWER } from "./types";

export interface ReviewEntityOptions {
  athleteId?: string;
  metadata?: Record<string, unknown>;
  metadataPatch?: Record<string, unknown>;
  /**
   * The authorized caller. When set, the approval write only lands on the
   * actor's athlete while their checked relationship is still active, and a
   * write that matches nothing fails instead of recording a review event.
   */
  actor?: AutopilotActor;
}

function scopedTo(
  idCondition: SQL,
  athleteIdColumn: Parameters<typeof eq>[0],
  actor: AutopilotActor | undefined,
): SQL {
  if (!actor) return idCondition;
  return and(idCondition, eq(athleteIdColumn, actor.athleteId), actorStillAuthorized(actor))!;
}

function requireMatched(rows: unknown[], actor: AutopilotActor | undefined): void {
  if (actor && rows.length === 0) throw new OwnershipAuthorizationError();
}

async function updateEntityApproval(
  db: DbExecutor,
  entityType: ReviewEntityType,
  entityId: string,
  approvalStatus: "approved" | "rejected" | "needs_review",
  reviewer: Reviewer,
  reason?: string,
  options?: ReviewEntityOptions,
) {
  const reviewedAt = new Date();
  const reviewedBy = reviewer.label;

  switch (entityType) {
    case "autopilot_action": {
      const patch = options?.metadataPatch ?? {};
      const scope = scopedTo(
        eq(autopilotActions.id, entityId),
        autopilotActions.athleteId,
        options?.actor,
      );
      const [action] = await db
        .select()
        .from(autopilotActions)
        .where(scope)
        .limit(1);

      const updated = await db
        .update(autopilotActions)
        .set({
          approvalStatus,
          status:
            approvalStatus === "approved"
              ? "in_progress"
              : approvalStatus === "rejected"
                ? "needs_review"
                : "submitted",
          reviewReason: reason ?? null,
          reviewedAt,
          reviewedBy,
          metadata: {
            ...(action?.metadata ?? {}),
            ...patch,
          },
          updatedAt: new Date(),
        })
        .where(scope)
        .returning({ id: autopilotActions.id });
      requireMatched(updated, options?.actor);
      break;
    }
    case "agent_run": {
      const updated = await db
        .update(agentRuns)
        .set({
          approvalStatus,
          reviewReason: reason ?? null,
          reviewedAt,
          reviewedBy,
        })
        .where(scopedTo(eq(agentRuns.id, entityId), agentRuns.athleteId, options?.actor))
        .returning({ id: agentRuns.id });
      requireMatched(updated, options?.actor);
      break;
    }
    case "autopilot_plan": {
      const updated = await db
        .update(autopilotPlans)
        .set({
          approvalStatus,
          reviewReason: reason ?? null,
          reviewedAt,
          reviewedBy,
        })
        .where(
          scopedTo(eq(autopilotPlans.id, entityId), autopilotPlans.athleteId, options?.actor),
        )
        .returning({ id: autopilotPlans.id });
      requireMatched(updated, options?.actor);
      break;
    }
    case "campaign_deliverable":
      await db
        .update(campaignDeliverables)
        .set({
          status: approvalStatus === "approved" ? "approved" : "rejected",
          updatedAt: new Date(),
        })
        .where(eq(campaignDeliverables.id, entityId));
      break;
    case "athlete_passport": {
      const [passport] = await db
        .select()
        .from(athletePassports)
        .where(eq(athletePassports.id, entityId))
        .limit(1);

      await db
        .update(athletePassports)
        .set({
          approvalStatus,
          reviewedAt,
          reviewedBy,
          metadata: {
            ...(passport?.metadata ?? {}),
            ...(options?.metadataPatch ?? {}),
          },
          updatedAt: new Date(),
        })
        .where(eq(athletePassports.id, entityId));
      break;
    }
  }
}

export async function submitForReview(
  db: DbExecutor,
  entityType: ReviewEntityType,
  entityId: string,
  options: ReviewEntityOptions & { reason?: string; reviewer?: Reviewer } = {},
) {
  await updateEntityApproval(
    db,
    entityType,
    entityId,
    "needs_review",
    options.reviewer ?? DEFAULT_DEMO_REVIEWER,
    options.reason,
    options,
  );

  const eventId = await createReviewEvent(db, {
    entityType,
    entityId,
    athleteId: options.athleteId,
    eventType: "submitted",
    reason: options.reason,
    reviewer: options.reviewer,
    metadata: options.metadata,
  });

  return { eventId };
}

export async function approveEntity(
  db: DbExecutor,
  entityType: ReviewEntityType,
  entityId: string,
  reviewer: Reviewer = DEFAULT_DEMO_REVIEWER,
  options: ReviewEntityOptions = {},
) {
  await updateEntityApproval(db, entityType, entityId, "approved", reviewer, undefined, options);

  const eventId = await createReviewEvent(db, {
    entityType,
    entityId,
    athleteId: options.athleteId,
    eventType: "approved",
    reviewer,
    metadata: options.metadata,
  });

  return { eventId };
}

export async function rejectEntity(
  db: DbExecutor,
  entityType: ReviewEntityType,
  entityId: string,
  reason: string,
  reviewer: Reviewer = DEFAULT_DEMO_REVIEWER,
  options: ReviewEntityOptions = {},
) {
  await updateEntityApproval(
    db,
    entityType,
    entityId,
    "rejected",
    reviewer,
    reason,
    {
      ...options,
      metadataPatch: {
        ...options.metadataPatch,
        rejectionReason: reason,
      },
    },
  );

  const eventId = await createReviewEvent(db, {
    entityType,
    entityId,
    athleteId: options.athleteId,
    eventType: "rejected",
    reason,
    reviewer,
    metadata: options.metadata,
  });

  return { eventId };
}
