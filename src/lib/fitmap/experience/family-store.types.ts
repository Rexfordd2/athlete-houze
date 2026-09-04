import type { FamilyDecisionWorkspace } from "./family-decision";

export interface FitMapFamilyStore {
  get(sessionId: string, targetId: string): Promise<FamilyDecisionWorkspace | null>;
  listBySession(sessionId: string): Promise<FamilyDecisionWorkspace[]>;
  upsert(workspace: FamilyDecisionWorkspace): Promise<FamilyDecisionWorkspace>;
}
