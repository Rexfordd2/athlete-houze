import "server-only";

import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  recruitingFitmapResearchFacts,
  recruitingFitmapResearchSources,
  recruitingFitmapStaffChangeEvents,
  recruitingFitmapStaffTenures,
  recruitingFitmapVerificationQueue,
} from "@/db/schema/fitmap";
import { withSchemaReadiness } from "@/lib/db/schema-readiness";
import type { FitMapResearchStore } from "./store.types";
import type {
  FitMapKnownStaffRow,
  FitMapQueueStatus,
  FitMapResearchFactKind,
  FitMapResearchFactRecord,
  FitMapResearchReviewStatus,
  FitMapResearchSourceRecord,
  FitMapStaffChangeEventRecord,
  FitMapStaffChangeKind,
  FitMapVerificationQueueRecord,
} from "./types";
import { isFitMapResearchProviderId } from "./types";

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return value;
}

function requireIso(value: Date | string | null | undefined): string {
  return toIso(value) ?? new Date().toISOString();
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value?.trim()) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function sourceToRecord(
  row: typeof recruitingFitmapResearchSources.$inferSelect,
): FitMapResearchSourceRecord {
  if (!isFitMapResearchProviderId(row.provider)) {
    throw new Error("Stored research provider is not recognized.");
  }
  return {
    id: row.id,
    programProfileId: row.programProfileId,
    provider: row.provider,
    sourceUrl: row.sourceUrl,
    sourceTitle: row.sourceTitle,
    retrievedAt: requireIso(row.retrievedAt),
    dataYear: row.dataYear,
    applicableSeason: row.applicableSeason,
    evidenceClass: row.evidenceClass as FitMapResearchSourceRecord["evidenceClass"],
    confidence: row.confidence as FitMapResearchSourceRecord["confidence"],
    reviewerLabel: row.reviewerLabel,
    staleAt: toIso(row.staleAt),
    recheckAfter: toIso(row.recheckAfter),
    reviewStatus: row.reviewStatus as FitMapResearchReviewStatus,
    idempotencyKey: row.idempotencyKey,
  };
}

function factToRecord(
  row: typeof recruitingFitmapResearchFacts.$inferSelect,
): FitMapResearchFactRecord {
  return {
    id: row.id,
    sourceId: row.sourceId,
    programProfileId: row.programProfileId,
    factKind: row.factKind as FitMapResearchFactKind,
    factKey: row.factKey,
    factValue: row.factValueJson,
    reviewStatus: row.reviewStatus as FitMapResearchReviewStatus,
    supersededAt: toIso(row.supersededAt),
  };
}

function eventToRecord(
  row: typeof recruitingFitmapStaffChangeEvents.$inferSelect,
): FitMapStaffChangeEventRecord {
  return {
    id: row.id,
    programProfileId: row.programProfileId,
    staffTenureId: row.staffTenureId,
    sourceId: row.sourceId,
    changeKind: row.changeKind as FitMapStaffChangeKind,
    personIdentity: row.personIdentity,
    role: row.role,
    positionGroup: row.positionGroup,
    effectiveOn: toIso(row.effectiveOn),
    alertMessage: row.alertMessage,
    reviewStatus: row.reviewStatus as FitMapResearchReviewStatus,
  };
}

function queueToRecord(
  row: typeof recruitingFitmapVerificationQueue.$inferSelect,
): FitMapVerificationQueueRecord {
  return {
    id: row.id,
    programProfileId: row.programProfileId,
    queueKind: row.queueKind as FitMapVerificationQueueRecord["queueKind"],
    title: row.title,
    detail: row.detail,
    status: row.status as FitMapQueueStatus,
    relatedSourceId: row.relatedSourceId,
    relatedFactId: row.relatedFactId,
    relatedEventId: row.relatedEventId,
  };
}

export function createDrizzleFitMapResearchStore(): FitMapResearchStore {
  return {
    async insertSource(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const now = new Date();
        const [row] = await db
          .insert(recruitingFitmapResearchSources)
          .values({
            programProfileId: input.programProfileId ?? null,
            provider: input.provider,
            sourceUrl: input.sourceUrl,
            sourceTitle: input.sourceTitle,
            retrievedAt: parseDate(input.retrievedAt) ?? now,
            dataYear: input.dataYear ?? null,
            applicableSeason: input.applicableSeason ?? null,
            evidenceClass: input.evidenceClass,
            confidence: input.confidence,
            reviewerLabel: input.reviewerLabel ?? null,
            staleAt: parseDate(input.staleAt ?? null),
            recheckAfter: parseDate(input.recheckAfter ?? null),
            reviewStatus: "pending",
            idempotencyKey: input.idempotencyKey,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoNothing({
            target: [recruitingFitmapResearchSources.idempotencyKey],
          })
          .returning();
        if (row) return { source: sourceToRecord(row), created: true };
        const [existing] = await db
          .select()
          .from(recruitingFitmapResearchSources)
          .where(eq(recruitingFitmapResearchSources.idempotencyKey, input.idempotencyKey))
          .limit(1);
        return { source: sourceToRecord(existing), created: false };
      }, "fitmap.research.insertSource");
    },

    async insertFact(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const now = new Date();
        const [row] = await db
          .insert(recruitingFitmapResearchFacts)
          .values({
            sourceId: input.sourceId,
            programProfileId: input.programProfileId ?? null,
            factKind: input.factKind,
            factKey: input.factKey,
            factValueJson: input.factValue,
            reviewStatus: "pending",
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoNothing({
            target: [
              recruitingFitmapResearchFacts.sourceId,
              recruitingFitmapResearchFacts.factKind,
              recruitingFitmapResearchFacts.factKey,
            ],
          })
          .returning();
        if (row) return { fact: factToRecord(row), created: true };
        const [existing] = await db
          .select()
          .from(recruitingFitmapResearchFacts)
          .where(
            and(
              eq(recruitingFitmapResearchFacts.sourceId, input.sourceId),
              eq(recruitingFitmapResearchFacts.factKind, input.factKind),
              eq(recruitingFitmapResearchFacts.factKey, input.factKey),
            ),
          )
          .limit(1);
        return { fact: factToRecord(existing), created: false };
      }, "fitmap.research.insertFact");
    },

    async listFacts(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const rows = await db
          .select()
          .from(recruitingFitmapResearchFacts)
          .where(
            and(
              eq(recruitingFitmapResearchFacts.factKind, input.factKind),
              eq(recruitingFitmapResearchFacts.factKey, input.factKey),
              input.programProfileId
                ? eq(
                    recruitingFitmapResearchFacts.programProfileId,
                    input.programProfileId,
                  )
                : undefined,
            ),
          );
        return rows
          .filter((row) => !row.supersededAt && row.reviewStatus !== "rejected")
          .map(factToRecord);
      }, "fitmap.research.listFacts");
    },

    async listFactsForReview(programProfileId) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const rows = await db
          .select()
          .from(recruitingFitmapResearchFacts)
          .where(
            programProfileId
              ? eq(recruitingFitmapResearchFacts.programProfileId, programProfileId)
              : undefined,
          )
          .orderBy(desc(recruitingFitmapResearchFacts.updatedAt));
        return rows.map(factToRecord);
      }, "fitmap.research.listFactsForReview");
    },

    async listSources(programProfileId) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const rows = await db
          .select()
          .from(recruitingFitmapResearchSources)
          .where(
            programProfileId
              ? eq(recruitingFitmapResearchSources.programProfileId, programProfileId)
              : undefined,
          )
          .orderBy(desc(recruitingFitmapResearchSources.retrievedAt));
        return rows.map(sourceToRecord);
      }, "fitmap.research.listSources");
    },

    async listKnownStaff(programProfileId) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const rows = await db
          .select()
          .from(recruitingFitmapStaffTenures)
          .where(eq(recruitingFitmapStaffTenures.programProfileId, programProfileId));
        return rows.map(
          (row): FitMapKnownStaffRow => ({
            id: row.id,
            programProfileId: row.programProfileId,
            personIdentity: row.personIdentity,
            role: row.role,
            positionGroup: row.positionGroup,
            isActive: row.isActive,
            endedOn: toIso(row.endedOn),
          }),
        );
      }, "fitmap.research.listKnownStaff");
    },

    async insertStaffChange(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const now = new Date();
        const [row] = await db
          .insert(recruitingFitmapStaffChangeEvents)
          .values({
            programProfileId: input.programProfileId,
            staffTenureId: input.staffTenureId ?? null,
            sourceId: input.sourceId ?? null,
            changeKind: input.changeKind,
            personIdentity: input.personIdentity,
            role: input.role,
            positionGroup: input.positionGroup ?? null,
            effectiveOn: parseDate(input.effectiveOn ?? null),
            alertMessage: input.alertMessage,
            reviewStatus: "pending",
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        return eventToRecord(row);
      }, "fitmap.research.insertStaffChange");
    },

    async listStaffChanges(programProfileId) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const rows = await db
          .select()
          .from(recruitingFitmapStaffChangeEvents)
          .where(eq(recruitingFitmapStaffChangeEvents.programProfileId, programProfileId))
          .orderBy(desc(recruitingFitmapStaffChangeEvents.createdAt));
        return rows.map(eventToRecord);
      }, "fitmap.research.listStaffChanges");
    },

    async enqueue(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const now = new Date();
        const [row] = await db
          .insert(recruitingFitmapVerificationQueue)
          .values({
            programProfileId: input.programProfileId ?? null,
            queueKind: input.queueKind,
            title: input.title,
            detail: input.detail,
            status: "open",
            relatedSourceId: input.relatedSourceId ?? null,
            relatedFactId: input.relatedFactId ?? null,
            relatedEventId: input.relatedEventId ?? null,
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        return queueToRecord(row);
      }, "fitmap.research.enqueue");
    },

    async listQueue(status) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const rows = await db
          .select()
          .from(recruitingFitmapVerificationQueue)
          .where(
            status ? eq(recruitingFitmapVerificationQueue.status, status) : undefined,
          )
          .orderBy(desc(recruitingFitmapVerificationQueue.createdAt));
        return rows.map(queueToRecord);
      }, "fitmap.research.listQueue");
    },

    async updateFactReview(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const now = new Date();
        const [row] = await db
          .update(recruitingFitmapResearchFacts)
          .set({
            reviewStatus: input.reviewStatus,
            ...(input.factValue !== undefined
              ? { factValueJson: input.factValue }
              : {}),
            supersededAt:
              input.reviewStatus === "stale" || input.reviewStatus === "rejected"
                ? now
                : null,
            updatedAt: now,
          })
          .where(eq(recruitingFitmapResearchFacts.id, input.factId))
          .returning();
        return row ? factToRecord(row) : null;
      }, "fitmap.research.updateFactReview");
    },

    async updateQueueStatus(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [row] = await db
          .update(recruitingFitmapVerificationQueue)
          .set({
            status: input.status,
            updatedAt: new Date(),
          })
          .where(eq(recruitingFitmapVerificationQueue.id, input.queueId))
          .returning();
        return row ? queueToRecord(row) : null;
      }, "fitmap.research.updateQueueStatus");
    },
  };
}
