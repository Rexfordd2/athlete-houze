import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { assessmentEvents } from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import type { AssessmentEventResult } from "./types";

export interface CreateAssessmentEventInput {
  cohortId?: string;
  eventKey: string;
  title: string;
  description?: string;
  location?: string;
  eventDate?: string;
  offerName?: string;
  offerPriceCents?: number;
  targetAthleteCount?: number;
}

export async function createAssessmentEvent(
  db: DbClient,
  input: CreateAssessmentEventInput,
): Promise<AssessmentEventResult> {
  assertDemoMutationAllowed();

  const [existing] = await db
    .select()
    .from(assessmentEvents)
    .where(eq(assessmentEvents.eventKey, input.eventKey))
    .limit(1);

  const now = new Date();

  if (existing) {
    if (
      existing.status === "completed" ||
      existing.status === "cancelled" ||
      existing.status === "archived"
    ) {
      return {
        eventId: existing.id,
        eventKey: existing.eventKey,
        status: existing.status,
        created: false,
        updated: false,
      };
    }

    await db
      .update(assessmentEvents)
      .set({
        cohortId: input.cohortId ?? existing.cohortId,
        title: input.title,
        description: input.description ?? existing.description,
        location: input.location ?? existing.location,
        eventDate: input.eventDate ?? existing.eventDate,
        offerName: input.offerName ?? existing.offerName,
        offerPriceCents: input.offerPriceCents ?? existing.offerPriceCents,
        targetAthleteCount:
          input.targetAthleteCount ?? existing.targetAthleteCount,
        updatedAt: now,
      })
      .where(eq(assessmentEvents.id, existing.id));

    return {
      eventId: existing.id,
      eventKey: existing.eventKey,
      status: existing.status,
      created: false,
      updated: true,
    };
  }

  const [row] = await db
    .insert(assessmentEvents)
    .values({
      cohortId: input.cohortId ?? null,
      eventKey: input.eventKey,
      title: input.title,
      description: input.description ?? null,
      location: input.location ?? null,
      eventDate: input.eventDate ?? null,
      offerName: input.offerName ?? null,
      offerPriceCents: input.offerPriceCents ?? null,
      targetAthleteCount: input.targetAthleteCount ?? 0,
      status: "draft",
    })
    .returning({
      id: assessmentEvents.id,
      eventKey: assessmentEvents.eventKey,
    });

  return {
    eventId: row!.id,
    eventKey: row!.eventKey,
    status: "draft",
    created: true,
    updated: false,
  };
}
