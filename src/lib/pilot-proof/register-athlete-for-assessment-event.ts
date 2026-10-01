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

export class InsufficientProspectInfoError extends Error {
  constructor() {
    super(
      "Prospect registration requires email, phone, or name with sport and graduation year",
    );
    this.name = "InsufficientProspectInfoError";
  }
}

export function normalizeWhitespace(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function buildRegistrationKey(input: {
  athleteId?: string;
  prospectInfo?: ProspectInfo;
}): string {
  if (input.athleteId) {
    return `athlete:${input.athleteId}`;
  }

  const prospect = input.prospectInfo ?? {};

  const email = prospect.prospectEmail?.trim();
  if (email) {
    return `email:${email.toLowerCase()}`;
  }

  const phone = prospect.prospectPhone?.trim();
  if (phone) {
    const digits = normalizePhoneDigits(phone);
    if (digits) {
      return `phone:${digits}`;
    }
  }

  const name = prospect.prospectName?.trim();
  const sport = prospect.sport?.trim();
  const graduationYear = prospect.graduationYear?.trim();
  if (name && sport && graduationYear) {
    return `prospect:${normalizeWhitespace(name)}:${normalizeWhitespace(sport)}:${normalizeWhitespace(graduationYear)}`;
  }

  throw new InsufficientProspectInfoError();
}

export function hasStableProspectRegistrationInput(input: {
  athleteId?: string;
  prospectInfo?: ProspectInfo;
}): boolean {
  if (input.athleteId) {
    return true;
  }
  try {
    buildRegistrationKey(input);
    return true;
  } catch {
    return false;
  }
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
  const registrationKey = buildRegistrationKey({
    athleteId: input.athleteId,
    prospectInfo: input.prospectInfo,
  });

  const [existing] = await db
    .select()
    .from(assessmentEventRegistrations)
    .where(
      and(
        eq(assessmentEventRegistrations.eventId, input.eventId),
        eq(assessmentEventRegistrations.registrationKey, registrationKey),
      ),
    )
    .limit(1);

  if (existing) {
    const prospect = input.prospectInfo ?? {};
    const updateValues: Partial<typeof assessmentEventRegistrations.$inferInsert> =
      {
        status,
        source: input.source ?? existing.source,
        updatedAt: now,
      };

    if (!input.athleteId) {
      if (prospect.prospectName !== undefined) {
        updateValues.prospectName = prospect.prospectName ?? null;
      }
      if (prospect.prospectEmail !== undefined) {
        updateValues.prospectEmail = prospect.prospectEmail ?? null;
      }
      if (prospect.prospectPhone !== undefined) {
        updateValues.prospectPhone = prospect.prospectPhone ?? null;
      }
      if (prospect.parentName !== undefined) {
        updateValues.parentName = prospect.parentName ?? null;
      }
      if (prospect.parentEmail !== undefined) {
        updateValues.parentEmail = prospect.parentEmail ?? null;
      }
      if (prospect.sport !== undefined) {
        updateValues.sport = prospect.sport ?? null;
      }
      if (prospect.graduationYear !== undefined) {
        updateValues.graduationYear = prospect.graduationYear ?? null;
      }
    }

    await db
      .update(assessmentEventRegistrations)
      .set(updateValues)
      .where(eq(assessmentEventRegistrations.id, existing.id));

    await recalculateEventCounts(db, input.eventId);

    return {
      registrationId: existing.id,
      eventId: input.eventId,
      athleteId: existing.athleteId,
      status,
      created: false,
      updated: true,
    };
  }

  const prospect = input.prospectInfo ?? {};
  const [row] = await db
    .insert(assessmentEventRegistrations)
    .values({
      eventId: input.eventId,
      athleteId: input.athleteId ?? null,
      registrationKey,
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
    athleteId: input.athleteId ?? null,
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
