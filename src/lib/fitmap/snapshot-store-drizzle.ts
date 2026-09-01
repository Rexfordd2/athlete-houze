import "server-only";

import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { recruitingFitmapEvaluationSnapshots } from "@/db/schema/fitmap";
import { withSchemaReadiness } from "@/lib/db/schema-readiness";
import { evaluationToFactorsJson, parseStoredEvaluation } from "./snapshot-parse";
import type {
  FitMapSnapshotStore,
  InsertFitMapSnapshotInput,
  PersistedFitMapSnapshot,
} from "./snapshot-store.types";

function toIso(value: Date | string | null | undefined): string {
  if (!value) return new Date().toISOString();
  if (value instanceof Date) return value.toISOString();
  return value;
}

function rowToRecord(
  row: typeof recruitingFitmapEvaluationSnapshots.$inferSelect,
): PersistedFitMapSnapshot | null {
  const evaluation = parseStoredEvaluation({
    contractVersion: row.contractVersion,
    generatedAt: toIso(row.generatedAt),
    staleAt: toIso(row.staleAt),
    targetId: row.targetId,
    factorsJson: row.factorsJson,
  });
  if (!evaluation) return null;
  return {
    id: row.id,
    sessionId: row.recruitingSessionId ?? "",
    athleteId: row.athleteId,
    targetId: row.targetId,
    evaluation,
    visibility: row.visibility,
    createdAt: toIso(row.createdAt),
  };
}

export function createDrizzleFitMapSnapshotStore(): FitMapSnapshotStore {
  return {
    async insert(input: InsertFitMapSnapshotInput): Promise<PersistedFitMapSnapshot> {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [row] = await db
          .insert(recruitingFitmapEvaluationSnapshots)
          .values({
            recruitingSessionId: input.sessionId,
            athleteId: input.athleteId ?? null,
            targetId: input.evaluation.targetId,
            programProfileId: input.programProfileId ?? null,
            preferenceSetId: input.preferenceSetId ?? null,
            contractVersion: input.evaluation.contractVersion,
            factorsJson: evaluationToFactorsJson(input.evaluation),
            generatedAt: new Date(input.evaluation.generatedAt),
            staleAt: new Date(input.evaluation.staleAt),
            visibility: input.visibility ?? "athlete_and_guardian",
          })
          .returning();
        if (!row) {
          throw new Error("FitMap snapshot did not persist.");
        }
        const parsed = rowToRecord(row);
        if (!parsed) {
          throw new Error("FitMap snapshot persisted in an unreadable shape.");
        }
        return parsed;
      }, "fitmap.snapshots.insert");
    },

    async listBySession(sessionId: string): Promise<PersistedFitMapSnapshot[]> {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const rows = await db
          .select()
          .from(recruitingFitmapEvaluationSnapshots)
          .where(eq(recruitingFitmapEvaluationSnapshots.recruitingSessionId, sessionId))
          .orderBy(desc(recruitingFitmapEvaluationSnapshots.generatedAt));
        return rows
          .map(rowToRecord)
          .filter((row): row is PersistedFitMapSnapshot => row !== null);
      }, "fitmap.snapshots.list");
    },
  };
}
