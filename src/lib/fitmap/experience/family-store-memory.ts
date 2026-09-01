import type { FamilyDecisionWorkspace } from "./family-decision";
import type { FitMapFamilyStore } from "./family-store.types";

const db = new Map<string, FamilyDecisionWorkspace>();

function key(sessionId: string, targetId: string): string {
  return `${sessionId}::${targetId}`;
}

export function resetMemoryFitMapFamilyStoreForTests(): void {
  db.clear();
}

export function createMemoryFitMapFamilyStore(): FitMapFamilyStore {
  return {
    async get(sessionId, targetId) {
      const row = db.get(key(sessionId, targetId));
      return row ? structuredClone(row) : null;
    },
    async listBySession(sessionId) {
      return [...db.values()]
        .filter((row) => row.sessionId === sessionId)
        .map((row) => structuredClone(row));
    },
    async upsert(workspace) {
      db.set(key(workspace.sessionId, workspace.targetId), structuredClone(workspace));
      return structuredClone(workspace);
    },
  };
}
