import { randomUUID } from "node:crypto";
import type {
  FitMapSnapshotStore,
  InsertFitMapSnapshotInput,
  PersistedFitMapSnapshot,
} from "./snapshot-store.types";

let rows: PersistedFitMapSnapshot[] = [];

export function resetMemoryFitMapSnapshotStoreForTests(): void {
  rows = [];
}

function clone(record: PersistedFitMapSnapshot): PersistedFitMapSnapshot {
  return {
    ...record,
    evaluation: {
      ...record.evaluation,
      factors: record.evaluation.factors.map((factor) => ({
        ...factor,
        sourceIds: [...factor.sourceIds],
        missingInformation: [...factor.missingInformation],
      })),
    },
  };
}

export function createMemoryFitMapSnapshotStore(): FitMapSnapshotStore {
  return {
    async insert(input: InsertFitMapSnapshotInput): Promise<PersistedFitMapSnapshot> {
      const now = new Date().toISOString();
      const record: PersistedFitMapSnapshot = {
        id: randomUUID(),
        sessionId: input.sessionId,
        athleteId: input.athleteId ?? null,
        targetId: input.evaluation.targetId,
        evaluation: {
          ...input.evaluation,
          factors: input.evaluation.factors.map((factor) => ({
            ...factor,
            sourceIds: [...factor.sourceIds],
            missingInformation: [...factor.missingInformation],
          })),
        },
        visibility: input.visibility ?? "athlete_and_guardian",
        createdAt: now,
      };
      rows.push(record);
      return clone(record);
    },

    async listBySession(sessionId: string): Promise<PersistedFitMapSnapshot[]> {
      return rows
        .filter((row) => row.sessionId === sessionId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(clone);
    },
  };
}
