import { eq } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import { schools, teams } from "@/db/schema";

/**
 * The athlete's actual current school, or null.
 *
 * Passport generation used to read `targetSchoolNames[0]` for `schoolName`,
 * which is the highest-fit *recruiting target*. That turned a college the
 * athlete hopes to attend into the school they currently attend — on a
 * document meant to be shared with coaches.
 *
 * The only supported record for a current school is the athlete's team, so
 * that is the only thing consulted. An athlete with no team has no current
 * school on file, and the field stays unknown rather than being inferred.
 */
export async function resolveCurrentSchoolName(
  db: DbExecutor,
  teamId: string | null,
): Promise<string | null> {
  if (!teamId) return null;

  const [row] = await db
    .select({ name: schools.name })
    .from(teams)
    .innerJoin(schools, eq(schools.id, teams.schoolId))
    .where(eq(teams.id, teamId))
    .limit(1);

  return row?.name?.trim() || null;
}
