import { and, eq } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import { alumniFunds, alumniImpactCredits } from "@/db/schema";

export interface AwardAlumniCreditInput {
  athleteId: string;
  alumniFundId: string;
  sourceActionId: string;
  sourcePlanId?: string;
  unlockKey: string;
  reason: string;
  creditAmount?: number;
}

export interface AwardAlumniCreditResult {
  awarded: boolean;
  existing: boolean;
  creditId?: string;
  unlockKey: string;
}

/**
 * Idempotent alumni credit award — one credit per athlete/unlock key.
 * TODO: Payment integrations will reconcile credits with external ledger.
 */
export async function awardAlumniImpactCredit(
  db: DbExecutor,
  input: AwardAlumniCreditInput,
): Promise<AwardAlumniCreditResult> {
  const baseResult = {
    unlockKey: input.unlockKey,
  };

  try {
    const [credit] = await db
      .insert(alumniImpactCredits)
      .values({
        athleteId: input.athleteId,
        alumniFundId: input.alumniFundId,
        creditAmount: input.creditAmount ?? 1,
        reason: input.reason,
        unlockKey: input.unlockKey,
        sourceActionId: input.sourceActionId,
        sourcePlanId: input.sourcePlanId ?? null,
        metadata: {
          sourceActionId: input.sourceActionId,
          sourcePlanId: input.sourcePlanId,
          unlockKey: input.unlockKey,
        },
        earnedAt: new Date(),
      })
      .onConflictDoNothing({
        target: [alumniImpactCredits.athleteId, alumniImpactCredits.unlockKey],
      })
      .returning({ id: alumniImpactCredits.id });

    if (credit) {
      return {
        ...baseResult,
        awarded: true,
        existing: false,
        creditId: credit.id,
      };
    }

    const [existing] = await db
      .select({ id: alumniImpactCredits.id })
      .from(alumniImpactCredits)
      .where(
        and(
          eq(alumniImpactCredits.athleteId, input.athleteId),
          eq(alumniImpactCredits.unlockKey, input.unlockKey),
        ),
      )
      .limit(1);

    if (existing) {
      return {
        ...baseResult,
        awarded: false,
        existing: true,
        creditId: existing.id,
      };
    }

    throw new Error("Failed to award alumni impact credit");
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (/unique|duplicate|23505/i.test(message)) {
      const [conflict] = await db
        .select({ id: alumniImpactCredits.id })
        .from(alumniImpactCredits)
        .where(
          and(
            eq(alumniImpactCredits.athleteId, input.athleteId),
            eq(alumniImpactCredits.unlockKey, input.unlockKey),
          ),
        )
        .limit(1);
      if (conflict) {
        return {
          ...baseResult,
          awarded: false,
          existing: true,
          creditId: conflict.id,
        };
      }
    }
    throw err;
  }
}

export async function resolveAlumniFundId(
  db: DbExecutor,
  athleteId: string,
): Promise<string | null> {
  const [fund] = await db
    .select({ id: alumniFunds.id })
    .from(alumniFunds)
    .where(eq(alumniFunds.athleteId, athleteId))
    .limit(1);
  return fund?.id ?? null;
}
