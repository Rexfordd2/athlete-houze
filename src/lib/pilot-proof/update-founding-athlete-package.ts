import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { foundingAthletePackages } from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import type {
  FoundingAthletePackageStatus,
  FoundingAthletePaymentStatus,
  FoundingPackageResult,
} from "./types";

export interface UpdateFoundingAthletePackageInput {
  packageId: string;
  status?: FoundingAthletePackageStatus;
  paymentStatus?: FoundingAthletePaymentStatus;
  depositAmountCents?: number;
  offlinePaymentNote?: string;
  completedDeliverables?: string[];
  passportId?: string;
  assessmentReportId?: string;
  shareLinkId?: string;
}

export async function updateFoundingAthletePackage(
  db: DbClient,
  input: UpdateFoundingAthletePackageInput,
): Promise<FoundingPackageResult> {
  assertDemoMutationAllowed();

  const [existing] = await db
    .select()
    .from(foundingAthletePackages)
    .where(eq(foundingAthletePackages.id, input.packageId))
    .limit(1);

  if (!existing) {
    throw new Error("Founding athlete package not found");
  }

  const now = new Date();
  const updates: Partial<typeof foundingAthletePackages.$inferInsert> = {
    updatedAt: now,
  };

  if (input.status !== undefined) updates.status = input.status;
  if (input.paymentStatus !== undefined) updates.paymentStatus = input.paymentStatus;
  if (input.depositAmountCents !== undefined) {
    updates.depositAmountCents = input.depositAmountCents;
  }
  if (input.offlinePaymentNote !== undefined) {
    updates.offlinePaymentNote = input.offlinePaymentNote;
  }
  if (input.completedDeliverables !== undefined) {
    updates.completedDeliverables = input.completedDeliverables;
  }
  if (input.passportId !== undefined) updates.passportId = input.passportId;
  if (input.assessmentReportId !== undefined) {
    updates.assessmentReportId = input.assessmentReportId;
  }
  if (input.shareLinkId !== undefined) updates.shareLinkId = input.shareLinkId;

  await db
    .update(foundingAthletePackages)
    .set(updates)
    .where(eq(foundingAthletePackages.id, input.packageId));

  return {
    packageId: existing.id,
    athleteId: existing.athleteId,
    packageKey: existing.packageKey,
    status: input.status ?? existing.status,
    paymentStatus: input.paymentStatus ?? existing.paymentStatus,
    created: false,
    updated: true,
  };
}
