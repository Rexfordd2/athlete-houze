import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { athletePassports } from "@/db/schema";
import { buildPassportContext } from "./build-passport-context";
import { computePassportReadiness } from "./compute-passport-readiness";
import { assertPassportMutationAllowed } from "./passport-mutation-guard";
import type { PassportActor, ReadinessBreakdown } from "./types";

export interface RefreshPassportReadinessInput {
  athleteId: string;
  actor?: PassportActor;
}

export interface RefreshPassportReadinessResult {
  passportId: string;
  readinessScore: number;
  readiness: ReadinessBreakdown;
  updated: boolean;
}

/**
 * Persist the current completeness score without rewriting narrative,
 * approval, or shareable proof. Reads the live graph; the stored score is
 * the only passport field this updates besides metadata timestamps.
 */
export async function refreshPassportReadiness(
  db: DbClient,
  input: RefreshPassportReadinessInput,
): Promise<RefreshPassportReadinessResult> {
  assertPassportMutationAllowed(input.actor);

  const [passport] = await db
    .select()
    .from(athletePassports)
    .where(eq(athletePassports.athleteId, input.athleteId))
    .limit(1);

  if (!passport) {
    throw new Error("Passport not found");
  }

  const ctx = await buildPassportContext(db, input.athleteId);
  const readiness = computePassportReadiness(ctx);
  const now = new Date();

  await db
    .update(athletePassports)
    .set({
      readinessScore: readiness.overallScore,
      readinessBreakdown: readiness as unknown as Record<string, unknown>,
      metadata: {
        ...(passport.metadata ?? {}),
        missingDataFlags: ctx.missingDataFlags,
        readinessRefreshedAt: now.toISOString(),
      },
      updatedAt: now,
    })
    .where(eq(athletePassports.id, passport.id));

  return {
    passportId: passport.id,
    readinessScore: readiness.overallScore,
    readiness,
    updated: passport.readinessScore !== readiness.overallScore,
  };
}
