import { and, eq, inArray } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  athleteAssessmentReports,
  athletePassports,
  pilotCohortAthletes,
  pilotCohorts,
} from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import type { EnrollAthleteResult, PilotCohortAthleteStatus } from "./types";

export interface EnrollAthleteInCohortInput {
  athleteId: string;
  cohortId: string;
  status?: PilotCohortAthleteStatus;
  source?: string;
}

async function recalculateCohortCounts(db: DbClient, cohortId: string) {
  const enrollments = await db
    .select()
    .from(pilotCohortAthletes)
    .where(eq(pilotCohortAthletes.cohortId, cohortId));

  const enrolledStatuses: PilotCohortAthleteStatus[] = [
    "enrolled",
    "active",
    "completed",
  ];
  const enrolledCount = enrollments.filter((e) =>
    enrolledStatuses.includes(e.status),
  ).length;

  const athleteIds = enrollments.map((e) => e.athleteId);
  let completedPassportCount = 0;
  let completedAssessmentCount = 0;

  if (athleteIds.length > 0) {
    const passports = await db
      .select()
      .from(athletePassports)
      .where(
        and(
          inArray(athletePassports.athleteId, athleteIds),
          eq(athletePassports.status, "published"),
        ),
      );
    completedPassportCount = passports.length;

    const passportIds = passports.map((p) => p.id);
    if (passportIds.length > 0) {
      const reports = await db
        .select()
        .from(athleteAssessmentReports)
        .where(
          and(
            inArray(athleteAssessmentReports.passportId, passportIds),
            eq(athleteAssessmentReports.status, "approved"),
          ),
        );
      completedAssessmentCount = reports.length;
    }
  }

  await db
    .update(pilotCohorts)
    .set({
      enrolledAthleteCount: enrolledCount,
      completedPassportCount,
      completedAssessmentCount,
      updatedAt: new Date(),
    })
    .where(eq(pilotCohorts.id, cohortId));
}

export async function enrollAthleteInCohort(
  db: DbClient,
  input: EnrollAthleteInCohortInput,
): Promise<EnrollAthleteResult> {
  assertDemoMutationAllowed();

  const status = input.status ?? "enrolled";
  const now = new Date();

  const [existing] = await db
    .select()
    .from(pilotCohortAthletes)
    .where(
      and(
        eq(pilotCohortAthletes.cohortId, input.cohortId),
        eq(pilotCohortAthletes.athleteId, input.athleteId),
      ),
    )
    .limit(1);

  if (existing) {
    await db
      .update(pilotCohortAthletes)
      .set({
        status,
        source: input.source ?? existing.source,
        joinedAt: existing.joinedAt ?? now,
        completedAt:
          status === "completed" ? (existing.completedAt ?? now) : existing.completedAt,
        updatedAt: now,
      })
      .where(eq(pilotCohortAthletes.id, existing.id));

    await recalculateCohortCounts(db, input.cohortId);

    return {
      enrollmentId: existing.id,
      cohortId: input.cohortId,
      athleteId: input.athleteId,
      status,
      created: false,
      updated: true,
    };
  }

  const [row] = await db
    .insert(pilotCohortAthletes)
    .values({
      cohortId: input.cohortId,
      athleteId: input.athleteId,
      status,
      source: input.source ?? null,
      joinedAt: now,
    })
    .returning({ id: pilotCohortAthletes.id });

  await recalculateCohortCounts(db, input.cohortId);

  return {
    enrollmentId: row!.id,
    cohortId: input.cohortId,
    athleteId: input.athleteId,
    status,
    created: true,
    updated: false,
  };
}
