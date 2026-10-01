import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { pilotCommitments } from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import { buildCommitmentKey } from "./normalize-contact-key";
import {
  type CommitmentEvidenceType,
  type PilotCommitmentResult,
  type PilotCommitmentStatus,
  type PilotCommitmentType,
  RevenueConfirmationError,
  type SafePilotCommitment,
} from "./types";

export interface CreatePilotCommitmentInput {
  commitmentType: PilotCommitmentType;
  contactId?: string | null;
  partnerId?: string | null;
  cohortId?: string | null;
  athleteId?: string | null;
  packageId?: string | null;
  status?: PilotCommitmentStatus;
  amountCents?: number | null;
  isRevenueConfirmed?: boolean;
  evidenceType?: CommitmentEvidenceType;
  evidenceSummary?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  notes?: string | null;
}

export function toSafePilotCommitment(
  row: typeof pilotCommitments.$inferSelect,
): SafePilotCommitment {
  return {
    id: row.id,
    commitmentKey: row.commitmentKey,
    commitmentType: row.commitmentType,
    contactId: row.contactId,
    partnerId: row.partnerId,
    cohortId: row.cohortId,
    athleteId: row.athleteId,
    packageId: row.packageId,
    status: row.status,
    amountCents: row.amountCents,
    isRevenueConfirmed: row.isRevenueConfirmed,
    evidenceType: row.evidenceType,
    evidenceSummary: row.evidenceSummary,
    startDate: row.startDate,
    endDate: row.endDate,
    createdAt: row.createdAt.toISOString(),
  };
}

function validateRevenueConfirmation(
  isRevenueConfirmed: boolean,
  evidenceType: CommitmentEvidenceType,
  amountCents: number | null | undefined,
): void {
  if (!isRevenueConfirmed) return;
  if (evidenceType === "none") {
    throw new RevenueConfirmationError(
      "isRevenueConfirmed requires evidenceType other than none",
    );
  }
  if (!amountCents || amountCents <= 0) {
    throw new RevenueConfirmationError(
      "isRevenueConfirmed requires amountCents > 0",
    );
  }
}

export async function createPilotCommitment(
  db: DbClient,
  input: CreatePilotCommitmentInput,
): Promise<PilotCommitmentResult> {
  assertDemoMutationAllowed();

  const isRevenueConfirmed = input.isRevenueConfirmed ?? false;
  const evidenceType = input.evidenceType ?? "none";

  validateRevenueConfirmation(
    isRevenueConfirmed,
    evidenceType,
    input.amountCents,
  );

  const commitmentKey = buildCommitmentKey({
    commitmentType: input.commitmentType,
    athleteId: input.athleteId,
    packageId: input.packageId,
    partnerId: input.partnerId,
    evidenceSummary: input.evidenceSummary,
    startDate: input.startDate,
  });

  const [existing] = await db
    .select()
    .from(pilotCommitments)
    .where(eq(pilotCommitments.commitmentKey, commitmentKey))
    .limit(1);

  const now = new Date();

  if (existing) {
    if (existing.status === "archived" || existing.status === "cancelled") {
      return {
        commitmentId: existing.id,
        commitmentKey: existing.commitmentKey,
        commitmentType: existing.commitmentType,
        status: existing.status,
        isRevenueConfirmed: existing.isRevenueConfirmed,
        created: false,
        updated: false,
        commitment: toSafePilotCommitment(existing),
      };
    }

    await db
      .update(pilotCommitments)
      .set({
        contactId: input.contactId ?? existing.contactId,
        partnerId: input.partnerId ?? existing.partnerId,
        cohortId: input.cohortId ?? existing.cohortId,
        athleteId: input.athleteId ?? existing.athleteId,
        packageId: input.packageId ?? existing.packageId,
        status: input.status ?? existing.status,
        amountCents: input.amountCents ?? existing.amountCents,
        isRevenueConfirmed,
        evidenceType,
        evidenceSummary: input.evidenceSummary ?? existing.evidenceSummary,
        startDate: input.startDate ?? existing.startDate,
        endDate: input.endDate ?? existing.endDate,
        notes: input.notes ?? existing.notes,
        updatedAt: now,
      })
      .where(eq(pilotCommitments.id, existing.id));

    const [updated] = await db
      .select()
      .from(pilotCommitments)
      .where(eq(pilotCommitments.id, existing.id))
      .limit(1);

    return {
      commitmentId: existing.id,
      commitmentKey: existing.commitmentKey,
      commitmentType: updated!.commitmentType,
      status: updated!.status,
      isRevenueConfirmed: updated!.isRevenueConfirmed,
      created: false,
      updated: true,
      commitment: toSafePilotCommitment(updated!),
    };
  }

  const [row] = await db
    .insert(pilotCommitments)
    .values({
      commitmentKey,
      commitmentType: input.commitmentType,
      contactId: input.contactId ?? null,
      partnerId: input.partnerId ?? null,
      cohortId: input.cohortId ?? null,
      athleteId: input.athleteId ?? null,
      packageId: input.packageId ?? null,
      status: input.status ?? "draft",
      amountCents: input.amountCents ?? null,
      isRevenueConfirmed,
      evidenceType,
      evidenceSummary: input.evidenceSummary ?? null,
      startDate: input.startDate ?? null,
      endDate: input.endDate ?? null,
      notes: input.notes ?? null,
    })
    .returning();

  return {
    commitmentId: row!.id,
    commitmentKey: row!.commitmentKey,
    commitmentType: row!.commitmentType,
    status: row!.status,
    isRevenueConfirmed: row!.isRevenueConfirmed,
    created: true,
    updated: false,
    commitment: toSafePilotCommitment(row!),
  };
}
