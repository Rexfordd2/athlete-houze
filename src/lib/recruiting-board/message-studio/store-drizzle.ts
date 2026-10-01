import "server-only";

import { and, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb } from "@/db/client";
import { AI_QUOTA_CONSUMING_OUTCOMES } from "@/lib/ai/quota-class";
import {
  recruitingMessageAiAudits,
  recruitingMessageVersions,
  recruitingMessages,
} from "@/db/schema/recruiting-message-studio";
import type {
  MessageAiAuditRecord,
  MessageChangeSource,
  MessageDestinationType,
  MessageStatus,
  ParentReviewStatus,
  RecruitingMessageRecord,
  RecruitingMessageVersionRecord,
} from "./types";
import { createEmptyReviewChecklist } from "./types";
import {
  MessageConcurrencyError,
  MessageNotFoundError,
  MessageValidationError,
  newVersionToken,
  normalizeChecklist,
  toIso,
  type AcceptAiSuggestionInput,
  type AutosaveMessageInput,
  type CreateAiAuditInput,
  type CreateMessageInput,
  type LogOutcomeInput,
  type RecruitingMessageStore,
  type RestoreVersionInput,
} from "./store.types";

type Db = ReturnType<typeof getDb>;

function rowToMessage(
  row: typeof recruitingMessages.$inferSelect,
): RecruitingMessageRecord {
  return {
    id: row.id,
    athleteId: row.athleteId,
    recruitingSessionId: row.recruitingSessionId,
    targetId: row.targetId,
    sourceOutreachDraftId: row.sourceOutreachDraftId,
    organizationId: row.organizationId,
    organizationName: row.organizationName,
    subject: row.subject,
    body: row.body,
    greeting: row.greeting,
    closing: row.closing,
    status: row.status as MessageStatus,
    destinationType: row.destinationType as MessageDestinationType,
    destinationReference: row.destinationReference,
    currentVersion: row.currentVersion,
    versionToken: row.versionToken,
    checklist: normalizeChecklist(row.checklistJson),
    composerSections: (row.composerSectionsJson ?? {}) as RecruitingMessageRecord["composerSections"],
    outcomeNotes: row.outcomeNotes,
    createdAt: toIso(row.createdAt) ?? new Date().toISOString(),
    updatedAt: toIso(row.updatedAt) ?? new Date().toISOString(),
    lastEditedByUserId: row.lastEditedByUserId,
    copiedAt: toIso(row.copiedAt),
    manuallySentAt: toIso(row.manuallySentAt),
    followUpDueAt: toIso(row.followUpDueAt),
    parentReviewRequired: row.parentReviewRequired,
    parentReviewStatus: row.parentReviewStatus as ParentReviewStatus,
    athleteApprovedAt: toIso(row.athleteApprovedAt),
    archivedAt: toIso(row.archivedAt),
    isPracticeDraft: row.isPracticeDraft,
  };
}

function rowToVersion(
  row: typeof recruitingMessageVersions.$inferSelect,
): RecruitingMessageVersionRecord {
  return {
    id: row.id,
    messageId: row.messageId,
    versionNumber: row.versionNumber,
    subject: row.subject,
    body: row.body,
    greeting: row.greeting,
    closing: row.closing,
    changeSource: row.changeSource as MessageChangeSource,
    aiOperation: row.aiOperation as RecruitingMessageVersionRecord["aiOperation"],
    createdByUserId: row.createdByUserId,
    createdAt: toIso(row.createdAt) ?? new Date().toISOString(),
    safetyResult: (row.safetyResultJson ?? {}) as Record<string, unknown>,
    athleteFactIds: row.athleteFactIdsJson ?? [],
    targetFactIds: row.targetFactIdsJson ?? [],
    composerSections: (row.composerSectionsJson ?? {}) as RecruitingMessageVersionRecord["composerSections"],
    accepted: row.accepted,
    auditOnly: row.auditOnly,
  };
}

function rowToAudit(
  row: typeof recruitingMessageAiAudits.$inferSelect,
): MessageAiAuditRecord {
  return {
    id: row.id,
    messageId: row.messageId,
    athleteId: row.athleteId,
    sessionId: row.sessionId,
    operation: row.operation,
    provider: row.provider,
    model: row.model,
    success: row.success,
    latencyMs: row.latencyMs,
    tokenUsage: (row.tokenUsageJson ?? {}) as Record<string, unknown>,
    safetyOutcome: row.safetyOutcome,
    idempotencyKey: row.idempotencyKey,
    createdAt: toIso(row.createdAt) ?? new Date().toISOString(),
    errorPublic: row.errorPublic,
  };
}

async function insertVersion(
  db: Db,
  message: RecruitingMessageRecord,
  input: {
    changeSource: MessageChangeSource;
    aiOperation?: RecruitingMessageVersionRecord["aiOperation"];
    createdByUserId?: string | null;
    safetyResult?: Record<string, unknown>;
    athleteFactIds?: string[];
    targetFactIds?: string[];
    accepted?: boolean;
    auditOnly?: boolean;
  },
) {
  await db.insert(recruitingMessageVersions).values({
    id: randomUUID(),
    messageId: message.id,
    versionNumber: message.currentVersion,
    subject: message.subject,
    body: message.body,
    greeting: message.greeting,
    closing: message.closing,
    changeSource: input.changeSource,
    aiOperation: input.aiOperation ?? null,
    createdByUserId: input.createdByUserId ?? null,
    safetyResultJson: input.safetyResult ?? {},
    athleteFactIdsJson: input.athleteFactIds ?? [],
    targetFactIdsJson: input.targetFactIds ?? [],
    composerSectionsJson: message.composerSections,
    accepted: input.accepted ?? true,
    auditOnly: input.auditOnly ?? false,
  });
}

export function createDrizzleMessageStore(db: Db = getDb()): RecruitingMessageStore {
  return {
    async listBySession(sessionId) {
      const rows = await db
        .select()
        .from(recruitingMessages)
        .where(
          and(
            eq(recruitingMessages.recruitingSessionId, sessionId),
            isNull(recruitingMessages.archivedAt),
          ),
        )
        .orderBy(recruitingMessages.organizationName);
      return rows.map(rowToMessage);
    },

    async getById(sessionId, messageId) {
      const rows = await db
        .select()
        .from(recruitingMessages)
        .where(
          and(
            eq(recruitingMessages.id, messageId),
            eq(recruitingMessages.recruitingSessionId, sessionId),
            isNull(recruitingMessages.archivedAt),
          ),
        )
        .limit(1);
      return rows[0] ? rowToMessage(rows[0]) : null;
    },

    async findByTarget(sessionId, targetId) {
      const rows = await db
        .select()
        .from(recruitingMessages)
        .where(
          and(
            eq(recruitingMessages.recruitingSessionId, sessionId),
            eq(recruitingMessages.targetId, targetId),
            isNull(recruitingMessages.archivedAt),
          ),
        )
        .limit(1);
      return rows[0] ? rowToMessage(rows[0]) : null;
    },

    async findBySourceDraft(sessionId, sourceOutreachDraftId) {
      const rows = await db
        .select()
        .from(recruitingMessages)
        .where(
          and(
            eq(recruitingMessages.recruitingSessionId, sessionId),
            eq(recruitingMessages.sourceOutreachDraftId, sourceOutreachDraftId),
            isNull(recruitingMessages.archivedAt),
          ),
        )
        .limit(1);
      return rows[0] ? rowToMessage(rows[0]) : null;
    },

    async create(input: CreateMessageInput) {
      if (input.sourceOutreachDraftId) {
        const existing = await this.findBySourceDraft(
          input.recruitingSessionId,
          input.sourceOutreachDraftId,
        );
        if (existing) return existing;
      }
      const byTarget = await this.findByTarget(
        input.recruitingSessionId,
        input.targetId,
      );
      if (byTarget) return byTarget;

      const id = randomUUID();
      const versionToken = newVersionToken();
      const status =
        input.status ??
        (input.subject || input.body ? "writing" : "not_started");

      try {
        await db.insert(recruitingMessages).values({
          id,
          athleteId: input.athleteId,
          recruitingSessionId: input.recruitingSessionId,
          targetId: input.targetId,
          sourceOutreachDraftId: input.sourceOutreachDraftId ?? null,
          organizationId: input.organizationId ?? null,
          organizationName: input.organizationName,
          subject: input.subject ?? "",
          body: input.body ?? "",
          greeting: input.greeting ?? "",
          closing: input.closing ?? "",
          status,
          destinationType: input.destinationType,
          destinationReference: input.destinationReference ?? null,
          currentVersion: 1,
          versionToken,
          checklistJson: createEmptyReviewChecklist(),
          composerSectionsJson: input.composerSections ?? {},
          parentReviewRequired: input.parentReviewRequired ?? false,
          parentReviewStatus: input.parentReviewStatus ?? "not_required",
          isPracticeDraft: input.isPracticeDraft ?? false,
          lastEditedByUserId: input.createdByUserId ?? null,
        });
      } catch (error) {
        // Race: another request created the same workspace
        const raced =
          (input.sourceOutreachDraftId &&
            (await this.findBySourceDraft(
              input.recruitingSessionId,
              input.sourceOutreachDraftId,
            ))) ||
          (await this.findByTarget(input.recruitingSessionId, input.targetId));
        if (raced) return raced;
        throw error;
      }

      const created = await this.getById(input.recruitingSessionId, id);
      if (!created) throw new MessageNotFoundError("Failed to create message.");
      await insertVersion(db, created, {
        changeSource: input.changeSource,
        createdByUserId: input.createdByUserId,
        athleteFactIds: input.athleteFactIds,
        targetFactIds: input.targetFactIds,
      });
      return created;
    },

    async autosave(input: AutosaveMessageInput) {
      const existing = await this.getById(input.sessionId, input.messageId);
      if (!existing) throw new MessageNotFoundError();
      if (existing.versionToken !== input.versionToken) {
        throw new MessageConcurrencyError();
      }

      const nextStatus: MessageStatus =
        input.status ??
        (existing.status === "not_started" && (input.subject || input.body)
          ? "writing"
          : existing.status);
      const nextVersion = existing.currentVersion + 1;
      const nextToken = newVersionToken();

      const updated = await db
        .update(recruitingMessages)
        .set({
          subject: input.subject,
          body: input.body,
          greeting: input.greeting,
          closing: input.closing,
          composerSectionsJson: input.composerSections ?? existing.composerSections,
          checklistJson: input.checklist ?? existing.checklist,
          status: nextStatus,
          currentVersion: nextVersion,
          versionToken: nextToken,
          updatedAt: new Date(),
          lastEditedByUserId: input.editedByUserId ?? existing.lastEditedByUserId,
        })
        .where(
          and(
            eq(recruitingMessages.id, input.messageId),
            eq(recruitingMessages.recruitingSessionId, input.sessionId),
            eq(recruitingMessages.versionToken, input.versionToken),
          ),
        )
        .returning();

      if (!updated[0]) {
        throw new MessageConcurrencyError();
      }
      const message = rowToMessage(updated[0]);
      await insertVersion(db, message, {
        changeSource: input.changeSource ?? "athlete_edit",
        createdByUserId: input.editedByUserId,
      });
      return message;
    },

    async restoreVersion(input: RestoreVersionInput) {
      const existing = await this.getById(input.sessionId, input.messageId);
      if (!existing) throw new MessageNotFoundError();
      if (existing.versionToken !== input.versionToken) {
        throw new MessageConcurrencyError();
      }
      const versions = await db
        .select()
        .from(recruitingMessageVersions)
        .where(
          and(
            eq(recruitingMessageVersions.messageId, input.messageId),
            eq(recruitingMessageVersions.versionNumber, input.versionNumber),
          ),
        )
        .limit(1);
      const version = versions[0];
      if (!version) throw new MessageValidationError("Version not found.");

      return this.autosave({
        messageId: input.messageId,
        sessionId: input.sessionId,
        versionToken: input.versionToken,
        subject: version.subject,
        body: version.body,
        greeting: version.greeting,
        closing: version.closing,
        composerSections: (version.composerSectionsJson ??
          {}) as RecruitingMessageRecord["composerSections"],
        editedByUserId: input.editedByUserId,
        changeSource: "restored_version",
      });
    },

    async acceptAiSuggestion(input: AcceptAiSuggestionInput) {
      const existing = await this.getById(input.sessionId, input.messageId);
      if (!existing) throw new MessageNotFoundError();
      if (existing.versionToken !== input.versionToken) {
        throw new MessageConcurrencyError();
      }
      const saved = await this.autosave({
        messageId: input.messageId,
        sessionId: input.sessionId,
        versionToken: input.versionToken,
        subject: input.subject,
        body: input.body,
        greeting: input.greeting ?? existing.greeting,
        closing: input.closing ?? existing.closing,
        editedByUserId: input.editedByUserId,
        changeSource: input.changeSource,
      });
      // Replace last version metadata with AI fields
      await db
        .update(recruitingMessageVersions)
        .set({
          aiOperation: input.aiOperation,
          safetyResultJson: input.safetyResult ?? {},
          athleteFactIdsJson: input.athleteFactIds ?? [],
          targetFactIdsJson: input.targetFactIds ?? [],
          changeSource: input.changeSource,
        })
        .where(
          and(
            eq(recruitingMessageVersions.messageId, saved.id),
            eq(recruitingMessageVersions.versionNumber, saved.currentVersion),
          ),
        );
      return saved;
    },

    async logOutcome(input: LogOutcomeInput) {
      const existing = await this.getById(input.sessionId, input.messageId);
      if (!existing) throw new MessageNotFoundError();
      if (existing.versionToken !== input.versionToken) {
        throw new MessageConcurrencyError();
      }

      const now = new Date();
      const patch: Partial<typeof recruitingMessages.$inferInsert> = {
        outcomeNotes: input.notes ?? existing.outcomeNotes,
        updatedAt: now,
        lastEditedByUserId: input.editedByUserId ?? existing.lastEditedByUserId,
        versionToken: newVersionToken(),
      };

      switch (input.outcome) {
        case "copied":
          patch.status = "copied";
          patch.copiedAt = now;
          break;
        case "sent_manually":
          patch.status = "sent_manually";
          patch.manuallySentAt = now;
          patch.followUpDueAt = input.followUpDueAt
            ? new Date(input.followUpDueAt)
            : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
          break;
        case "follow_up_planned":
          patch.status = "follow_up_due";
          patch.followUpDueAt = input.followUpDueAt
            ? new Date(input.followUpDueAt)
            : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
          break;
        case "response_received":
        case "coach_requested_more_info":
          patch.status = "response_received";
          break;
        case "do_not_contact":
          patch.status = "do_not_use";
          break;
        case "wrong_contact_path":
          patch.status = "needs_athlete_review";
          break;
        case "questionnaire_completed":
          patch.status = "sent_manually";
          patch.manuallySentAt = now;
          break;
        case "no_response":
          patch.status = "follow_up_due";
          break;
        default:
          throw new MessageValidationError("Unknown outcome.");
      }

      const updated = await db
        .update(recruitingMessages)
        .set(patch)
        .where(
          and(
            eq(recruitingMessages.id, input.messageId),
            eq(recruitingMessages.recruitingSessionId, input.sessionId),
            eq(recruitingMessages.versionToken, input.versionToken),
          ),
        )
        .returning();
      if (!updated[0]) throw new MessageConcurrencyError();
      return rowToMessage(updated[0]);
    },

    async setParentReview(input) {
      const existing = await this.getById(input.sessionId, input.messageId);
      if (!existing) throw new MessageNotFoundError();
      if (existing.versionToken !== input.versionToken) {
        throw new MessageConcurrencyError();
      }
      if (!existing.parentReviewRequired) {
        throw new MessageValidationError(
          "Parent review is not required for this message.",
        );
      }
      const nextStatus =
        input.parentReviewStatus === "approved" &&
        existing.status === "needs_parent_review"
          ? "writing"
          : input.parentReviewStatus === "changes_requested"
            ? "needs_parent_review"
            : existing.status;
      const updated = await db
        .update(recruitingMessages)
        .set({
          parentReviewStatus: input.parentReviewStatus,
          status: nextStatus,
          versionToken: newVersionToken(),
          updatedAt: new Date(),
          lastEditedByUserId: input.editedByUserId ?? existing.lastEditedByUserId,
        })
        .where(
          and(
            eq(recruitingMessages.id, input.messageId),
            eq(recruitingMessages.recruitingSessionId, input.sessionId),
            eq(recruitingMessages.versionToken, input.versionToken),
          ),
        )
        .returning();
      if (!updated[0]) throw new MessageConcurrencyError();
      return rowToMessage(updated[0]);
    },

    async updateChecklist(input) {
      const existing = await this.getById(input.sessionId, input.messageId);
      if (!existing) throw new MessageNotFoundError();
      if (existing.versionToken !== input.versionToken) {
        throw new MessageConcurrencyError();
      }
      const updated = await db
        .update(recruitingMessages)
        .set({
          checklistJson: input.checklist,
          status: input.status ?? existing.status,
          athleteApprovedAt:
            input.athleteApprovedAt !== undefined
              ? input.athleteApprovedAt
                ? new Date(input.athleteApprovedAt)
                : null
              : existing.athleteApprovedAt
                ? new Date(existing.athleteApprovedAt)
                : null,
          versionToken: newVersionToken(),
          updatedAt: new Date(),
          lastEditedByUserId: input.editedByUserId ?? existing.lastEditedByUserId,
        })
        .where(
          and(
            eq(recruitingMessages.id, input.messageId),
            eq(recruitingMessages.recruitingSessionId, input.sessionId),
            eq(recruitingMessages.versionToken, input.versionToken),
          ),
        )
        .returning();
      if (!updated[0]) throw new MessageConcurrencyError();
      return rowToMessage(updated[0]);
    },

    async listVersions(messageId) {
      const rows = await db
        .select()
        .from(recruitingMessageVersions)
        .where(eq(recruitingMessageVersions.messageId, messageId))
        .orderBy(desc(recruitingMessageVersions.versionNumber));
      return rows.map(rowToVersion);
    },

    async createAiAudit(input: CreateAiAuditInput) {
      if (input.idempotencyKey) {
        const existing = await this.findAiAuditByIdempotency(
          input.messageId,
          input.idempotencyKey,
        );
        if (existing) return existing;
      }
      const id = randomUUID();
      try {
        await db.insert(recruitingMessageAiAudits).values({
          id,
          messageId: input.messageId,
          athleteId: input.athleteId,
          sessionId: input.sessionId,
          operation: input.operation,
          provider: input.provider,
          model: input.model ?? null,
          success: input.success,
          latencyMs: input.latencyMs ?? null,
          tokenUsageJson: input.tokenUsage ?? {},
          safetyOutcome: input.safetyOutcome ?? "unknown",
          idempotencyKey: input.idempotencyKey ?? null,
          errorPublic: input.errorPublic ?? null,
        });
      } catch (error) {
        if (input.idempotencyKey) {
          const raced = await this.findAiAuditByIdempotency(
            input.messageId,
            input.idempotencyKey,
          );
          if (raced) return raced;
        }
        throw error;
      }
      const rows = await db
        .select()
        .from(recruitingMessageAiAudits)
        .where(eq(recruitingMessageAiAudits.id, id))
        .limit(1);
      return rowToAudit(rows[0]!);
    },

    async findAiAuditByIdempotency(messageId, idempotencyKey) {
      const rows = await db
        .select()
        .from(recruitingMessageAiAudits)
        .where(
          and(
            eq(recruitingMessageAiAudits.messageId, messageId),
            eq(recruitingMessageAiAudits.idempotencyKey, idempotencyKey),
          ),
        )
        .limit(1);
      return rows[0] ? rowToAudit(rows[0]) : null;
    },

    async countAiAssistsSince(athleteId, sinceIso) {
      // Only count real provider attempts toward athlete hour/day limits.
      // Cloudflare allocation failures, unavailability, and busy locks do not.
      const consuming = [...AI_QUOTA_CONSUMING_OUTCOMES];
      const rows = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(recruitingMessageAiAudits)
        .where(
          and(
            eq(recruitingMessageAiAudits.athleteId, athleteId),
            gte(recruitingMessageAiAudits.createdAt, new Date(sinceIso)),
            inArray(recruitingMessageAiAudits.safetyOutcome, consuming),
          ),
        );
      return Number(rows[0]?.count ?? 0);
    },

    async hasActiveAiRequest(messageId, withinMs) {
      const since = new Date(Date.now() - withinMs);
      const rows = await db
        .select()
        .from(recruitingMessageAiAudits)
        .where(
          and(
            eq(recruitingMessageAiAudits.messageId, messageId),
            gte(recruitingMessageAiAudits.createdAt, since),
            eq(recruitingMessageAiAudits.success, false),
            eq(recruitingMessageAiAudits.safetyOutcome, "in_flight"),
          ),
        )
        .limit(1);
      return Boolean(rows[0]);
    },
  };
}
