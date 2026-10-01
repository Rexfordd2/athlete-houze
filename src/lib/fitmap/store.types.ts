import type { FitMapDecisionKind, FitMapDecisionRecord } from "./decisions";

export type UpsertFitMapDecisionInput = {
  sessionId: string;
  targetId: string;
  organizationName: string;
  organizationId: string | null;
  decision: FitMapDecisionKind;
  explanation: string;
  sourceUrl: string | null;
  decidedByUserId: string | null;
};

export interface FitMapDecisionStore {
  listBySession(sessionId: string): Promise<FitMapDecisionRecord[]>;
  upsert(input: UpsertFitMapDecisionInput): Promise<FitMapDecisionRecord>;
}
