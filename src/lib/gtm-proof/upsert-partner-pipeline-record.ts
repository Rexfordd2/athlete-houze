import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { partnerPipelineRecords } from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import { buildPartnerKey } from "./normalize-contact-key";
import {
  InvalidProbabilityError,
  type PartnerPipelineResult,
  type PartnerPipelineStage,
  type PartnerPriority,
  type PartnerType,
  type SafePartnerPipelineRecord,
} from "./types";

export interface UpsertPartnerPipelineRecordInput {
  partnerType: PartnerType;
  name: string;
  primaryContactId?: string | null;
  stage?: PartnerPipelineStage;
  priority?: PartnerPriority;
  estimatedValueCents?: number | null;
  probability?: number | null;
  targetCloseDate?: string | null;
  notes?: string | null;
  nextStep?: string | null;
}

export function toSafePartnerPipelineRecord(
  row: typeof partnerPipelineRecords.$inferSelect,
): SafePartnerPipelineRecord {
  return {
    id: row.id,
    partnerKey: row.partnerKey,
    partnerType: row.partnerType,
    name: row.name,
    primaryContactId: row.primaryContactId,
    stage: row.stage,
    priority: row.priority,
    estimatedValueCents: row.estimatedValueCents,
    probability: row.probability,
    targetCloseDate: row.targetCloseDate,
    nextStep: row.nextStep,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function upsertPartnerPipelineRecord(
  db: DbClient,
  input: UpsertPartnerPipelineRecordInput,
): Promise<PartnerPipelineResult> {
  assertDemoMutationAllowed();

  if (input.probability != null && (input.probability < 0 || input.probability > 100)) {
    throw new InvalidProbabilityError();
  }

  const partnerKey = buildPartnerKey(input.partnerType, input.name);

  const [existing] = await db
    .select()
    .from(partnerPipelineRecords)
    .where(eq(partnerPipelineRecords.partnerKey, partnerKey))
    .limit(1);

  const now = new Date();

  if (existing) {
    if (existing.stage === "archived" || existing.stage === "declined") {
      return {
        partnerId: existing.id,
        partnerKey: existing.partnerKey,
        partnerType: existing.partnerType,
        stage: existing.stage,
        created: false,
        updated: false,
        partner: toSafePartnerPipelineRecord(existing),
      };
    }

    await db
      .update(partnerPipelineRecords)
      .set({
        primaryContactId: input.primaryContactId ?? existing.primaryContactId,
        stage: input.stage ?? existing.stage,
        priority: input.priority ?? existing.priority,
        estimatedValueCents:
          input.estimatedValueCents ?? existing.estimatedValueCents,
        probability: input.probability ?? existing.probability,
        targetCloseDate: input.targetCloseDate ?? existing.targetCloseDate,
        notes: input.notes ?? existing.notes,
        nextStep: input.nextStep ?? existing.nextStep,
        updatedAt: now,
      })
      .where(eq(partnerPipelineRecords.id, existing.id));

    const [updated] = await db
      .select()
      .from(partnerPipelineRecords)
      .where(eq(partnerPipelineRecords.id, existing.id))
      .limit(1);

    return {
      partnerId: existing.id,
      partnerKey: existing.partnerKey,
      partnerType: updated!.partnerType,
      stage: updated!.stage,
      created: false,
      updated: true,
      partner: toSafePartnerPipelineRecord(updated!),
    };
  }

  const [row] = await db
    .insert(partnerPipelineRecords)
    .values({
      partnerKey,
      partnerType: input.partnerType,
      name: input.name,
      primaryContactId: input.primaryContactId ?? null,
      stage: input.stage ?? "identified",
      priority: input.priority ?? "medium",
      estimatedValueCents: input.estimatedValueCents ?? null,
      probability: input.probability ?? null,
      targetCloseDate: input.targetCloseDate ?? null,
      notes: input.notes ?? null,
      nextStep: input.nextStep ?? null,
    })
    .returning();

  return {
    partnerId: row!.id,
    partnerKey: row!.partnerKey,
    partnerType: row!.partnerType,
    stage: row!.stage,
    created: true,
    updated: false,
    partner: toSafePartnerPipelineRecord(row!),
  };
}
