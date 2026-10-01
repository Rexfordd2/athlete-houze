/**
 * In-memory FitMap decision store for tests and local json session mode.
 */
import { randomUUID } from "node:crypto";
import type { FitMapDecisionRecord } from "./decisions";
import type { FitMapDecisionStore, UpsertFitMapDecisionInput } from "./store.types";

type MemoryDb = {
  byKey: Map<string, FitMapDecisionRecord>;
};

function decisionKey(sessionId: string, targetId: string): string {
  return `${sessionId}::${targetId}`;
}

function createMemoryDb(): MemoryDb {
  return { byKey: new Map() };
}

let sharedDb: MemoryDb = createMemoryDb();

export function resetMemoryFitMapDecisionStoreForTests(): void {
  sharedDb = createMemoryDb();
}

function cloneRecord(record: FitMapDecisionRecord): FitMapDecisionRecord {
  return { ...record };
}

export function createMemoryFitMapDecisionStore(): FitMapDecisionStore {
  return {
    async listBySession(sessionId: string): Promise<FitMapDecisionRecord[]> {
      const rows: FitMapDecisionRecord[] = [];
      for (const record of sharedDb.byKey.values()) {
        if (record.sessionId === sessionId) {
          rows.push(cloneRecord(record));
        }
      }
      return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },

    async upsert(input: UpsertFitMapDecisionInput): Promise<FitMapDecisionRecord> {
      const key = decisionKey(input.sessionId, input.targetId);
      const now = new Date().toISOString();
      const existing = sharedDb.byKey.get(key);
      const next: FitMapDecisionRecord = {
        id: existing?.id ?? randomUUID(),
        sessionId: input.sessionId,
        targetId: input.targetId,
        organizationName: input.organizationName,
        organizationId: input.organizationId,
        decision: input.decision,
        explanation: input.explanation,
        sourceUrl: input.sourceUrl,
        decidedByUserId: input.decidedByUserId,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      sharedDb.byKey.set(key, next);
      return cloneRecord(next);
    },
  };
}
