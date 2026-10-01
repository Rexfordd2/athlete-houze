import { and, eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { foundingAthletePackages } from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import {
  DEFAULT_FOUNDING_DELIVERABLES,
  DEFAULT_PACKAGE_KEY,
  type FoundingPackageResult,
} from "./types";

export interface CreateFoundingAthletePackageInput {
  athleteId: string;
  cohortId?: string;
  eventId?: string;
  packageKey?: string;
  packageName?: string;
  priceCents?: number;
  deliverables?: string[];
}

export async function createFoundingAthletePackage(
  db: DbClient,
  input: CreateFoundingAthletePackageInput,
): Promise<FoundingPackageResult> {
  assertDemoMutationAllowed();

  const packageKey = input.packageKey ?? DEFAULT_PACKAGE_KEY;
  const packageName = input.packageName ?? "Founding Athlete Passport";
  const deliverables = input.deliverables ?? [...DEFAULT_FOUNDING_DELIVERABLES];

  const [existing] = await db
    .select()
    .from(foundingAthletePackages)
    .where(
      and(
        eq(foundingAthletePackages.athleteId, input.athleteId),
        eq(foundingAthletePackages.packageKey, packageKey),
      ),
    )
    .limit(1);

  const now = new Date();

  if (existing) {
    await db
      .update(foundingAthletePackages)
      .set({
        cohortId: input.cohortId ?? existing.cohortId,
        eventId: input.eventId ?? existing.eventId,
        packageName,
        priceCents: input.priceCents ?? existing.priceCents,
        deliverables,
        updatedAt: now,
      })
      .where(eq(foundingAthletePackages.id, existing.id));

    return {
      packageId: existing.id,
      athleteId: input.athleteId,
      packageKey,
      status: existing.status,
      paymentStatus: existing.paymentStatus,
      created: false,
      updated: true,
    };
  }

  const [row] = await db
    .insert(foundingAthletePackages)
    .values({
      athleteId: input.athleteId,
      cohortId: input.cohortId ?? null,
      eventId: input.eventId ?? null,
      packageKey,
      packageName,
      priceCents: input.priceCents ?? null,
      deliverables,
      paymentStatus: "not_collected",
      status: "offered",
    })
    .returning({ id: foundingAthletePackages.id });

  return {
    packageId: row!.id,
    athleteId: input.athleteId,
    packageKey,
    status: "offered",
    paymentStatus: "not_collected",
    created: true,
    updated: false,
  };
}
