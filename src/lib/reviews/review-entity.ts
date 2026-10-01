import { eq } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import {
  agentRuns,
  athletePassports,
  autopilotActions,
  autopilotPlans,
  campaignDeliverables,
} from "@/db/schema";
import { createReviewEvent } from "./create-review-event";
import type { ReviewEntityType, Reviewer } from "./types";
import { DEFAULT_DEMO_REVIEWER } from "./types";

export interface ReviewEntityOptions {
  athleteId?: string;
  metadata?: Record<string, unknown>;
  metadataPatch?: Record<string, unknown>;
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
      const [action] = await db
        .select()
        .from(autopilotActions)
        .where(eq(autopilotActions.id, entityId))
        .limit(1);

      await db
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
        .where(eq(autopilotActions.id, entityId));
      break;
    }
    case "agent_run":
      await db
        .update(agentRuns)
        .set({
          approvalStatus,
          reviewReason: reason ?? null,
          reviewedAt,
          reviewedBy,
        })
        .where(eq(agentRuns.id, entityId));
      break;
    case "autopilot_plan":
      await db
        .update(autopilotPlans)
        .set({
          approvalStatus,
          reviewReason: reason ?? null,
          reviewedAt,
          reviewedBy,
        })
        .where(eq(autopilotPlans.id, entityId));
      break;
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
