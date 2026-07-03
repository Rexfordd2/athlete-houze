import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { pilotCohorts } from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import type { PilotCohortResult } from "./types";

export interface CreatePilotCohortInput {
  name: string;
  cohortKey: string;
  description?: string;
  targetAthleteCount?: number;
  startDate?: string;
  endDate?: string;
}

export async function createPilotCohort(
  db: DbClient,
  input: CreatePilotCohortInput,
): Promise<PilotCohortResult> {
  assertDemoMutationAllowed();

  const [existing] = await db
    .select()
    .from(pilotCohorts)
    .where(eq(pilotCohorts.cohortKey, input.cohortKey))
    .limit(1);

  const now = new Date();

  if (existing) {
    if (existing.status === "completed" || existing.status === "archived") {
      return {
        cohortId: existing.id,
        cohortKey: existing.cohortKey,
        status: existing.status,
        created: false,
        updated: false,
      };
    }

    await db
      .update(pilotCohorts)
      .set({
        name: input.name,
        description: input.description ?? existing.description,
        targetAthleteCount:
          input.targetAthleteCount ?? existing.targetAthleteCount,
        startDate: input.startDate ?? existing.startDate,
        endDate: input.endDate ?? existing.endDate,
        updatedAt: now,
      })
      .where(eq(pilotCohorts.id, existing.id));

    return {
      cohortId: existing.id,
      cohortKey: existing.cohortKey,
      status: existing.status,
      created: false,
      updated: true,
    };
  }

  const [row] = await db
    .insert(pilotCohorts)
    .values({
      name: input.name,
      cohortKey: input.cohortKey,
      description: input.description ?? null,
      targetAthleteCount: input.targetAthleteCount ?? 0,
      startDate: input.startDate ?? null,
      endDate: input.endDate ?? null,
      status: "draft",
    })
    .returning({ id: pilotCohorts.id, cohortKey: pilotCohorts.cohortKey });

  return {
    cohortId: row!.id,
    cohortKey: row!.cohortKey,
    status: "draft",
    created: true,
    updated: false,
  };
}
