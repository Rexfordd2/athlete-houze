import type { FitMapEvaluationSnapshot } from "./engine/types";

export interface PersistedFitMapSnapshot {
  id: string;
  sessionId: string;
  athleteId: string | null;
  targetId: string | null;
  evaluation: FitMapEvaluationSnapshot;
  visibility: string;
  createdAt: string;
}

export type InsertFitMapSnapshotInput = {
  sessionId: string;
  athleteId?: string | null;
  programProfileId?: string | null;
  preferenceSetId?: string | null;
  evaluation: FitMapEvaluationSnapshot;
  visibility?: string;
};

export interface FitMapSnapshotStore {
  insert(input: InsertFitMapSnapshotInput): Promise<PersistedFitMapSnapshot>;
  listBySession(sessionId: string): Promise<PersistedFitMapSnapshot[]>;
}
