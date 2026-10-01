import "server-only";

import { desc, eq } from "drizzle-orm";
import { getDb, type DbExecutor } from "@/db/client";
import { recruitingFitmapDecisions } from "@/db/schema/fitmap";
import { withSchemaReadiness } from "@/lib/db/schema-readiness";
import {
  isFitMapDecisionKind,
  type FitMapDecisionRecord,
} from "./decisions";
import type { FitMapDecisionStore, UpsertFitMapDecisionInput } from "./store.types";

function toIso(value: Date | string | null | undefined): string {
  if (!value) return new Date().toISOString();
  if (value instanceof Date) return value.toISOString();
  return value;
}

function rowToRecord(
  row: typeof recruitingFitmapDecisions.$inferSelect,
): FitMapDecisionRecord {
  const decision = isFitMapDecisionKind(row.decision) ? row.decision : "needs_review";
  return {
    id: row.id,
    sessionId: row.recruitingSessionId,
    targetId: row.targetId,
    organizationName: row.organizationName,
    organizationId: row.organizationId,
    decision,
    explanation: row.explanation ?? "",
    sourceUrl: row.sourceUrl,
    decidedByUserId: row.decidedByUserId,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

export function createDrizzleFitMapDecisionStore(executor?: DbExecutor): FitMapDecisionStore {
  return {
    async listBySession(sessionId: string): Promise<FitMapDecisionRecord[]> {
      return withSchemaReadiness(async () => {
        const db = executor ?? getDb();
        const rows = await db
          .select()
          .from(recruitingFitmapDecisions)
          .where(eq(recruitingFitmapDecisions.recruitingSessionId, sessionId))
          .orderBy(desc(recruitingFitmapDecisions.updatedAt));
        return rows.map(rowToRecord);
      }, "fitmap.list");
    },

    async upsert(input: UpsertFitMapDecisionInput): Promise<FitMapDecisionRecord> {
      return withSchemaReadiness(async () => {
        const db = executor ?? getDb();
        const now = new Date();
        const [row] = await db
          .insert(recruitingFitmapDecisions)
          .values({
            recruitingSessionId: input.sessionId,
            targetId: input.targetId,
            organizationName: input.organizationName,
            organizationId: input.organizationId,
            decision: input.decision,
            explanation: input.explanation,
            sourceUrl: input.sourceUrl,
            decidedByUserId: input.decidedByUserId,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [
              recruitingFitmapDecisions.recruitingSessionId,
              recruitingFitmapDecisions.targetId,
            ],
            set: {
              organizationName: input.organizationName,
              organizationId: input.organizationId,
              decision: input.decision,
              explanation: input.explanation,
              sourceUrl: input.sourceUrl,
              decidedByUserId: input.decidedByUserId,
              updatedAt: now,
            },
          })
          .returning();
        if (!row) {
          throw new Error("FitMap decision did not persist.");
        }
        return rowToRecord(row);
      }, "fitmap.upsert");
    },
  };
}
