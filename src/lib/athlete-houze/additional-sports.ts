import "server-only";

import { and, eq, notInArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { athleteAdditionalSports } from "@/db/schema";
import { withSchemaReadiness } from "@/lib/db/schema-readiness";
import { isSchemaNotReadyError } from "@/lib/db/schema-readiness";
import {
  isCustomerSportCode,
  normalizeAdditionalSports,
  type CustomerSportCode,
} from "./customer-sports";

/**
 * Replace the optional sports stored beside primary_sport.
 * Does not update athletes.primary_sport and does not insert the primary sport.
 */
export async function replaceAthleteAdditionalSports(
  athleteId: string,
  primarySport: string,
  sportCodes: readonly string[],
): Promise<CustomerSportCode[]> {
  const codes = normalizeAdditionalSports(primarySport, sportCodes);
  await withSchemaReadiness(async () => {
    const db = getDb();
    if (codes.length === 0) {
      await db
        .delete(athleteAdditionalSports)
        .where(eq(athleteAdditionalSports.athleteId, athleteId));
      return;
    }
    await db
      .delete(athleteAdditionalSports)
      .where(
        and(
          eq(athleteAdditionalSports.athleteId, athleteId),
          notInArray(athleteAdditionalSports.sportCode, codes),
        ),
      );
    for (const sportCode of codes) {
      await db
        .insert(athleteAdditionalSports)
        .values({ athleteId, sportCode })
        .onConflictDoNothing({
          target: [athleteAdditionalSports.athleteId, athleteAdditionalSports.sportCode],
        });
    }
  }, "athleteAdditionalSports.replace");
  return codes;
}

export async function listAthleteAdditionalSports(
  athleteId: string,
): Promise<CustomerSportCode[]> {
  try {
    return await withSchemaReadiness(async () => {
      const rows = await getDb()
        .select({ sportCode: athleteAdditionalSports.sportCode })
        .from(athleteAdditionalSports)
        .where(eq(athleteAdditionalSports.athleteId, athleteId));
      return rows
        .map((row) => row.sportCode)
        .filter((code): code is CustomerSportCode => isCustomerSportCode(code));
    }, "athleteAdditionalSports.list");
  } catch (error) {
    if (isSchemaNotReadyError(error)) return [];
    throw error;
  }
}
