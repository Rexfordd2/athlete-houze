import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { pilotCommitments } from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import {
  type CommitmentEvidenceType,
  type PilotCommitmentResult,
  type PilotCommitmentStatus,
  RevenueConfirmationError,
} from "./types";
import { toSafePilotCommitment } from "./create-pilot-commitment";

export interface UpdatePilotCommitmentInput {
  commitmentId: string;
  status?: PilotCommitmentStatus;
  amountCents?: number | null;
  isRevenueConfirmed?: boolean;
  evidenceType?: CommitmentEvidenceType;
  evidenceSummary?: string | null;
  notes?: string | null;
}

export async function updatePilotCommitment(
  db: DbClient,
  input: UpdatePilotCommitmentInput,
): Promise<PilotCommitmentResult> {
  assertDemoMutationAllowed();

  const [existing] = await db
    .select()
    .from(pilotCommitments)
    .where(eq(pilotCommitments.id, input.commitmentId))
    .limit(1);

  if (!existing) {
    throw new Error("Commitment not found");
  }

  const isRevenueConfirmed =
    input.isRevenueConfirmed ?? existing.isRevenueConfirmed;
  const evidenceType = input.evidenceType ?? existing.evidenceType;
  const amountCents = input.amountCents ?? existing.amountCents;

  if (isRevenueConfirmed) {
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

  const now = new Date();

  await db
    .update(pilotCommitments)
    .set({
      status: input.status ?? existing.status,
      amountCents,
      isRevenueConfirmed,
      evidenceType,
      evidenceSummary: input.evidenceSummary ?? existing.evidenceSummary,
      notes: input.notes ?? existing.notes,
      updatedAt: now,
    })
    .where(eq(pilotCommitments.id, input.commitmentId));

  const [updated] = await db
    .select()
    .from(pilotCommitments)
    .where(eq(pilotCommitments.id, input.commitmentId))
    .limit(1);

  return {
    commitmentId: updated!.id,
    commitmentKey: updated!.commitmentKey,
    commitmentType: updated!.commitmentType,
    status: updated!.status,
    isRevenueConfirmed: updated!.isRevenueConfirmed,
    created: false,
    updated: true,
    commitment: toSafePilotCommitment(updated!),
  };
}
