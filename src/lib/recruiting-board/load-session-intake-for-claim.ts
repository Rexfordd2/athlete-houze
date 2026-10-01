import "server-only";

import { eq } from "drizzle-orm";
import {
  getDb,
  getWorkerNeonSql,
  __shouldUseNeonServerlessForTests,
} from "@/db/client";
import { recruitingBoardSessions } from "@/db/schema";

export type SessionIntakeForClaim = {
  sessionId: string;
  athleteNameOptional?: string;
  gradYear?: string | number;
  position?: string;
  currentLevel?: string;
  statesRegions?: string[];
};

/**
 * Lightweight session read for Save Board claim.
 * Avoids `select *` + package JSON parse that burns Worker CPU/memory.
 */
export async function loadSessionIntakeForClaim(
  sessionId: string,
): Promise<SessionIntakeForClaim | null> {
  const id = sessionId?.trim();
  if (!id) return null;

  let intake: Record<string, unknown> | null = null;

  if (__shouldUseNeonServerlessForTests()) {
    const sql = getWorkerNeonSql();
    const rows = (await sql`
      select id, intake_snapshot_json
      from recruiting_board_sessions
      where id = ${id}
      limit 1
    `) as Array<{ id?: string; intake_snapshot_json?: unknown }>;
    const row = rows[0];
    if (!row?.id) return null;
    intake =
      row.intake_snapshot_json &&
      typeof row.intake_snapshot_json === "object" &&
      !Array.isArray(row.intake_snapshot_json)
        ? (row.intake_snapshot_json as Record<string, unknown>)
        : {};
  } else {
    const [row] = await getDb()
      .select({
        id: recruitingBoardSessions.id,
        intakeSnapshotJson: recruitingBoardSessions.intakeSnapshotJson,
      })
      .from(recruitingBoardSessions)
      .where(eq(recruitingBoardSessions.id, id))
      .limit(1);
    if (!row) return null;
    intake =
      row.intakeSnapshotJson &&
      typeof row.intakeSnapshotJson === "object" &&
      !Array.isArray(row.intakeSnapshotJson)
        ? (row.intakeSnapshotJson as Record<string, unknown>)
        : {};
  }

  const athleteNameOptional =
    typeof intake.athleteNameOptional === "string"
      ? intake.athleteNameOptional
      : undefined;
  const gradYear =
    typeof intake.gradYear === "string" || typeof intake.gradYear === "number"
      ? intake.gradYear
      : undefined;
  const position =
    typeof intake.position === "string" ? intake.position : undefined;
  const currentLevel =
    typeof intake.currentLevel === "string" ? intake.currentLevel : undefined;
  const statesRegions = Array.isArray(intake.statesRegions)
    ? intake.statesRegions.filter((value): value is string => typeof value === "string")
    : undefined;

  return {
    sessionId: id,
    athleteNameOptional,
    gradYear,
    position,
    currentLevel,
    statesRegions,
  };
}
