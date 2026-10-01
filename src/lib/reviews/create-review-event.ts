import type { DbExecutor } from "@/db/client";
import { reviewEvents } from "@/db/schema";
import type { ReviewEntityType, ReviewEventType, Reviewer } from "./types";
import { DEFAULT_DEMO_REVIEWER } from "./types";

export interface CreateReviewEventInput {
  entityType: ReviewEntityType;
  entityId: string;
  athleteId?: string;
  eventType: ReviewEventType;
  reason?: string;
  reviewer?: Reviewer;
  metadata?: Record<string, unknown>;
}

export async function createReviewEvent(
  db: DbExecutor,
  input: CreateReviewEventInput,
): Promise<string> {
  const reviewer = input.reviewer ?? DEFAULT_DEMO_REVIEWER;

  const [row] = await db
    .insert(reviewEvents)
    .values({
      entityType: input.entityType,
      entityId: input.entityId,
      athleteId: input.athleteId ?? null,
      eventType: input.eventType,
      reason: input.reason ?? null,
      reviewerId: reviewer.id ?? null,
      reviewerLabel: reviewer.label,
      metadata: {
        ...(input.metadata ?? {}),
        reviewerRole: reviewer.role,
      },
    })
    .returning({ id: reviewEvents.id });

  if (!row?.id) {
    throw new Error("Failed to create review event");
  }

  return row.id;
}
