import { randomUUID } from "node:crypto";
import type { FitMapResearchStore } from "./store.types";
import type {
  FitMapKnownStaffRow,
  FitMapResearchFactRecord,
  FitMapResearchSourceRecord,
  FitMapStaffChangeEventRecord,
  FitMapVerificationQueueRecord,
} from "./types";
import { isFitMapResearchProviderId } from "./types";

type MemoryDb = {
  sources: Map<string, FitMapResearchSourceRecord>;
  facts: Map<string, FitMapResearchFactRecord>;
  sourceKeys: Map<string, string>;
  factKeys: Map<string, string>;
  staff: FitMapKnownStaffRow[];
  events: FitMapStaffChangeEventRecord[];
  queue: FitMapVerificationQueueRecord[];
};

function createDb(): MemoryDb {
  return {
    sources: new Map(),
    facts: new Map(),
    sourceKeys: new Map(),
    factKeys: new Map(),
    staff: [],
    events: [],
    queue: [],
  };
}

let db: MemoryDb = createDb();

export function resetMemoryFitMapResearchStoreForTests(): void {
  db = createDb();
}

export function seedMemoryFitMapKnownStaff(rows: FitMapKnownStaffRow[]): void {
  db.staff = rows.map((row) => ({ ...row }));
}

function cloneSource(row: FitMapResearchSourceRecord): FitMapResearchSourceRecord {
  return { ...row };
}

function cloneFact(row: FitMapResearchFactRecord): FitMapResearchFactRecord {
  return { ...row };
}

export function createMemoryFitMapResearchStore(): FitMapResearchStore {
  return {
    async insertSource(input) {
      const existingId = db.sourceKeys.get(input.idempotencyKey);
      if (existingId) {
        return { source: cloneSource(db.sources.get(existingId)!), created: false };
      }
      if (!isFitMapResearchProviderId(input.provider)) {
        throw new Error("Unknown provider.");
      }
      const id = randomUUID();
      const row: FitMapResearchSourceRecord = {
        id,
        programProfileId: input.programProfileId ?? null,
        provider: input.provider,
        sourceUrl: input.sourceUrl,
        sourceTitle: input.sourceTitle,
        retrievedAt: input.retrievedAt,
        dataYear: input.dataYear ?? null,
        applicableSeason: input.applicableSeason ?? null,
        evidenceClass: input.evidenceClass,
        confidence: input.confidence,
        reviewerLabel: input.reviewerLabel ?? null,
        staleAt: input.staleAt ?? null,
        recheckAfter: input.recheckAfter ?? null,
        reviewStatus: "pending",
        idempotencyKey: input.idempotencyKey,
      };
      db.sources.set(id, row);
      db.sourceKeys.set(input.idempotencyKey, id);
      return { source: cloneSource(row), created: true };
    },

    async insertFact(input) {
      const key = `${input.sourceId}|${input.factKind}|${input.factKey}`;
      const existingId = db.factKeys.get(key);
      if (existingId) {
        return { fact: cloneFact(db.facts.get(existingId)!), created: false };
      }
      const id = randomUUID();
      const row: FitMapResearchFactRecord = {
        id,
        sourceId: input.sourceId,
        programProfileId: input.programProfileId ?? null,
        factKind: input.factKind,
        factKey: input.factKey,
        factValue: input.factValue,
        reviewStatus: "pending",
        supersededAt: null,
      };
      db.facts.set(id, row);
      db.factKeys.set(key, id);
      return { fact: cloneFact(row), created: true };
    },

    async listFacts(input) {
      return [...db.facts.values()]
        .filter(
          (row) =>
            row.factKind === input.factKind &&
            row.factKey === input.factKey &&
            (input.programProfileId
              ? row.programProfileId === input.programProfileId
              : true) &&
            !row.supersededAt &&
            row.reviewStatus !== "rejected",
        )
        .map(cloneFact);
    },

    async listFactsForReview(programProfileId) {
      return [...db.facts.values()]
        .filter((row) =>
          programProfileId ? row.programProfileId === programProfileId : true,
        )
        .map(cloneFact);
    },

    async listSources(programProfileId) {
      return [...db.sources.values()]
        .filter((row) =>
          programProfileId ? row.programProfileId === programProfileId : true,
        )
        .map(cloneSource);
    },

    async listKnownStaff(programProfileId) {
      return db.staff
        .filter((row) =>
          row.programProfileId
            ? row.programProfileId === programProfileId
            : true,
        )
        .map((row) => ({ ...row }));
    },

    async insertStaffChange(input) {
      const row: FitMapStaffChangeEventRecord = {
        id: randomUUID(),
        programProfileId: input.programProfileId,
        staffTenureId: input.staffTenureId ?? null,
        sourceId: input.sourceId ?? null,
        changeKind: input.changeKind,
        personIdentity: input.personIdentity,
        role: input.role,
        positionGroup: input.positionGroup ?? null,
        effectiveOn: input.effectiveOn ?? null,
        alertMessage: input.alertMessage,
        reviewStatus: "pending",
      };
      db.events.push(row);
      return { ...row };
    },

    async listStaffChanges(programProfileId) {
      return db.events
        .filter((row) => row.programProfileId === programProfileId)
        .map((row) => ({ ...row }));
    },

    async enqueue(input) {
      const row: FitMapVerificationQueueRecord = {
        id: randomUUID(),
        programProfileId: input.programProfileId ?? null,
        queueKind: input.queueKind,
        title: input.title,
        detail: input.detail,
        status: "open",
        relatedSourceId: input.relatedSourceId ?? null,
        relatedFactId: input.relatedFactId ?? null,
        relatedEventId: input.relatedEventId ?? null,
      };
      db.queue.push(row);
      return { ...row };
    },

    async listQueue(status) {
      return db.queue
        .filter((row) => (status ? row.status === status : true))
        .map((row) => ({ ...row }));
    },

    async updateFactReview(input) {
      const row = db.facts.get(input.factId);
      if (!row) return null;
      row.reviewStatus = input.reviewStatus;
      if (input.factValue !== undefined) row.factValue = input.factValue;
      if (input.reviewStatus === "stale" || input.reviewStatus === "rejected") {
        row.supersededAt = new Date().toISOString();
      }
      return cloneFact(row);
    },

    async updateQueueStatus(input) {
      const row = db.queue.find((item) => item.id === input.queueId);
      if (!row) return null;
      row.status = input.status;
      return { ...row };
    },
  };
}
