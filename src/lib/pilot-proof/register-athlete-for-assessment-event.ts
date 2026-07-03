import { and, eq, inArray } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  assessmentEventRegistrations,
  assessmentEvents,
  athleteAssessmentReports,
  athletePassports,
} from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import type {
  AssessmentEventRegistrationStatus,
  EventRegistrationResult,
  ProspectInfo,
} from "./types";

export interface RegisterAthleteForAssessmentEventInput {
  eventId: string;
  athleteId?: string;
  prospectInfo?: ProspectInfo;
  status?: AssessmentEventRegistrationStatus;
  source?: string;
}

async function recalculateEventCounts(db: DbClient, eventId: string) {
  const registrations = await db
    .select()
    .from(assessmentEventRegistrations)
    .where(eq(assessmentEventRegistrations.eventId, eventId));

  const registeredStatuses: AssessmentEventRegistrationStatus[] = [
    "registered",
    "attended",
    "completed",
  ];
  const registeredCount = registrations.filter((r) =>
    registeredStatuses.includes(r.status),
  ).length;

  const athleteIds = registrations
    .map((r) => r.athleteId)
    .filter((id): id is string => id !== null);

  let completedAssessmentCount = 0;
  let completedPassportCount = 0;

  if (athleteIds.length > 0) {
    const passports = await db
      .select()
      .from(athletePassports)
      .where(inArray(athletePassports.athleteId, athleteIds));

    completedPassportCount = passports.filter(
      (p) => p.status === "published",
    ).length;

    const passportIds = passports.map((p) => p.id);
    if (passportIds.length > 0) {
      const reports = await db
        .select()
        .from(athleteAssessmentReports)
        .where(inArray(athleteAssessmentReports.passportId, passportIds));
      completedAssessmentCount = reports.filter(
        (r) => r.status === "approved",
      ).length;
    }
  }

  await db
    .update(assessmentEvents)
    .set({
      registeredAthleteCount: registeredCount,
      completedAssessmentCount,
      completedPassportCount,
      updatedAt: new Date(),
    })
    .where(eq(assessmentEvents.id, eventId));
}

export async function registerAthleteForAssessmentEvent(
  db: DbClient,
  input: RegisterAthleteForAssessmentEventInput,
): Promise<EventRegistrationResult> {
  assertDemoMutationAllowed();

  const status = input.status ?? "registered";
  const now = new Date();

  if (input.athleteId) {
    const [existing] = await db
      .select()
      .from(assessmentEventRegistrations)
      .where(
        and(
          eq(assessmentEventRegistrations.eventId, input.eventId),
          eq(assessmentEventRegistrations.athleteId, input.athleteId),
        ),
      )
      .limit(1);

    if (existing) {
      await db
        .update(assessmentEventRegistrations)
        .set({
          status,
          source: input.source ?? existing.source,
          updatedAt: now,
        })
        .where(eq(assessmentEventRegistrations.id, existing.id));

      await recalculateEventCounts(db, input.eventId);

      return {
        registrationId: existing.id,
        eventId: input.eventId,
        athleteId: input.athleteId,
        status,
        created: false,
        updated: true,
      };
    }

    const [row] = await db
      .insert(assessmentEventRegistrations)
      .values({
        eventId: input.eventId,
        athleteId: input.athleteId,
        status,
        source: input.source ?? null,
      })
      .returning({ id: assessmentEventRegistrations.id });

    await recalculateEventCounts(db, input.eventId);

    return {
      registrationId: row!.id,
      eventId: input.eventId,
      athleteId: input.athleteId,
      status,
      created: true,
      updated: false,
    };
  }

  const prospect = input.prospectInfo ?? {};
  const [row] = await db
    .insert(assessmentEventRegistrations)
    .values({
      eventId: input.eventId,
      athleteId: null,
      prospectName: prospect.prospectName ?? null,
      prospectEmail: prospect.prospectEmail ?? null,
      prospectPhone: prospect.prospectPhone ?? null,
      parentName: prospect.parentName ?? null,
      parentEmail: prospect.parentEmail ?? null,
      sport: prospect.sport ?? null,
      graduationYear: prospect.graduationYear ?? null,
      status,
      source: input.source ?? null,
    })
    .returning({ id: assessmentEventRegistrations.id });

  await recalculateEventCounts(db, input.eventId);

  return {
    registrationId: row!.id,
    eventId: input.eventId,
    athleteId: null,
    status,
    created: true,
    updated: false,
  };
}

/** Strip contact PII from registrations for public-safe payloads */
export function toSafeEventRegistration(
  row: typeof assessmentEventRegistrations.$inferSelect,
): {
  id: string;
  eventId: string;
  athleteId: string | null;
  prospectName: string | null;
  sport: string | null;
  graduationYear: string | null;
  status: AssessmentEventRegistrationStatus;
  source: string | null;
  createdAt: string;
} {
  return {
    id: row.id,
    eventId: row.eventId,
    athleteId: row.athleteId,
    prospectName: row.prospectName,
    sport: row.sport,
    graduationYear: row.graduationYear,
    status: row.status,
    source: row.source,
    createdAt: row.createdAt.toISOString(),
  };
}
