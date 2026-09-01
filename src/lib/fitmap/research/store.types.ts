import type {
  FitMapKnownStaffRow,
  FitMapQueueKind,
  FitMapQueueStatus,
  FitMapResearchFactKind,
  FitMapResearchFactRecord,
  FitMapResearchReviewStatus,
  FitMapResearchSourceInput,
  FitMapResearchSourceRecord,
  FitMapStaffChangeEventRecord,
  FitMapStaffChangeKind,
  FitMapVerificationQueueRecord,
} from "./types";

export interface FitMapResearchStore {
  insertSource(
    input: FitMapResearchSourceInput & {
      programProfileId?: string | null;
      idempotencyKey: string;
    },
  ): Promise<{ source: FitMapResearchSourceRecord; created: boolean }>;
  insertFact(input: {
    sourceId: string;
    programProfileId?: string | null;
    factKind: FitMapResearchFactKind;
    factKey: string;
    factValue: unknown;
  }): Promise<{ fact: FitMapResearchFactRecord; created: boolean }>;
  listFacts(input: {
    programProfileId?: string | null;
    factKind: FitMapResearchFactKind;
    factKey: string;
  }): Promise<FitMapResearchFactRecord[]>;
  listFactsForReview(programProfileId?: string | null): Promise<FitMapResearchFactRecord[]>;
  listSources(programProfileId?: string | null): Promise<FitMapResearchSourceRecord[]>;
  listKnownStaff(programProfileId: string): Promise<FitMapKnownStaffRow[]>;
  insertStaffChange(input: {
    programProfileId: string;
    staffTenureId?: string | null;
    sourceId?: string | null;
    changeKind: FitMapStaffChangeKind;
    personIdentity: string;
    role: string;
    positionGroup?: string | null;
    effectiveOn?: string | null;
    alertMessage: string;
  }): Promise<FitMapStaffChangeEventRecord>;
  listStaffChanges(programProfileId: string): Promise<FitMapStaffChangeEventRecord[]>;
  enqueue(input: {
    programProfileId?: string | null;
    queueKind: FitMapQueueKind;
    title: string;
    detail: string;
    relatedSourceId?: string | null;
    relatedFactId?: string | null;
    relatedEventId?: string | null;
  }): Promise<FitMapVerificationQueueRecord>;
  listQueue(status?: FitMapQueueStatus): Promise<FitMapVerificationQueueRecord[]>;
  updateFactReview(input: {
    factId: string;
    reviewStatus: FitMapResearchReviewStatus;
    factValue?: unknown;
  }): Promise<FitMapResearchFactRecord | null>;
  updateQueueStatus(input: {
    queueId: string;
    status: FitMapQueueStatus;
  }): Promise<FitMapVerificationQueueRecord | null>;
}
