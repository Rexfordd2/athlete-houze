/**
 * In-memory Recruiting Message store for tests and local json session mode.
 */
import { randomUUID } from "node:crypto";
import { AI_QUOTA_CONSUMING_OUTCOMES } from "@/lib/ai/quota-class";
import type {
  MessageAiAuditRecord,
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
  nowIso,
  type AcceptAiSuggestionInput,
  type AutosaveMessageInput,
  type CreateAiAuditInput,
  type CreateMessageInput,
  type LogOutcomeInput,
  type RecruitingMessageStore,
  type RestoreVersionInput,
} from "./store.types";

type MemoryDb = {
  messages: Map<string, RecruitingMessageRecord>;
  versions: Map<string, RecruitingMessageVersionRecord[]>;
  audits: MessageAiAuditRecord[];
  activeAiUntil: Map<string, number>;
};

function createMemoryDb(): MemoryDb {
  return {
    messages: new Map(),
    versions: new Map(),
    audits: [],
    activeAiUntil: new Map(),
  };
}

let sharedDb: MemoryDb = createMemoryDb();

export function resetMemoryMessageStoreForTests(): void {
  sharedDb = createMemoryDb();
}

function cloneMessage(m: RecruitingMessageRecord): RecruitingMessageRecord {
  return {
    ...m,
    checklist: { ...m.checklist },
    composerSections: { ...m.composerSections },
  };
}

function requireOwned(
  sessionId: string,
  messageId: string,
): RecruitingMessageRecord {
  const msg = sharedDb.messages.get(messageId);
  if (!msg || msg.recruitingSessionId !== sessionId || msg.archivedAt) {
    throw new MessageNotFoundError();
  }
  return msg;
}

function appendVersion(
  message: RecruitingMessageRecord,
  input: {
    changeSource: RecruitingMessageVersionRecord["changeSource"];
    aiOperation?: RecruitingMessageVersionRecord["aiOperation"];
    createdByUserId?: string | null;
    safetyResult?: Record<string, unknown>;
    athleteFactIds?: string[];
    targetFactIds?: string[];
    accepted?: boolean;
    auditOnly?: boolean;
  },
): RecruitingMessageVersionRecord {
  const list = sharedDb.versions.get(message.id) ?? [];
  const version: RecruitingMessageVersionRecord = {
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
    createdAt: nowIso(),
    safetyResult: input.safetyResult ?? {},
    athleteFactIds: input.athleteFactIds ?? [],
    targetFactIds: input.targetFactIds ?? [],
    composerSections: { ...message.composerSections },
    accepted: input.accepted ?? true,
    auditOnly: input.auditOnly ?? false,
  };
  list.push(version);
  sharedDb.versions.set(message.id, list);
  return version;
}

export function createMemoryMessageStore(): RecruitingMessageStore {
  return {
    async listBySession(sessionId) {
      return [...sharedDb.messages.values()]
        .filter((m) => m.recruitingSessionId === sessionId && !m.archivedAt)
        .map(cloneMessage)
        .sort((a, b) => a.organizationName.localeCompare(b.organizationName));
    },

    async getById(sessionId, messageId) {
      const msg = sharedDb.messages.get(messageId);
      if (!msg || msg.recruitingSessionId !== sessionId || msg.archivedAt) {
        return null;
      }
      return cloneMessage(msg);
    },

    async findByTarget(sessionId, targetId) {
      const found = [...sharedDb.messages.values()].find(
        (m) =>
          m.recruitingSessionId === sessionId &&
          m.targetId === targetId &&
          !m.archivedAt,
      );
      return found ? cloneMessage(found) : null;
    },

    async findBySourceDraft(sessionId, sourceOutreachDraftId) {
      const found = [...sharedDb.messages.values()].find(
        (m) =>
          m.recruitingSessionId === sessionId &&
          m.sourceOutreachDraftId === sourceOutreachDraftId &&
          !m.archivedAt,
      );
      return found ? cloneMessage(found) : null;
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

      const now = nowIso();
      const message: RecruitingMessageRecord = {
        id: randomUUID(),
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
        status: input.status ?? (input.subject || input.body ? "writing" : "not_started"),
        destinationType: input.destinationType,
        destinationReference: input.destinationReference ?? null,
        currentVersion: 1,
        versionToken: newVersionToken(),
        checklist: createEmptyReviewChecklist(),
        composerSections: input.composerSections ?? {},
        outcomeNotes: "",
        createdAt: now,
        updatedAt: now,
        lastEditedByUserId: input.createdByUserId ?? null,
        copiedAt: null,
        manuallySentAt: null,
        followUpDueAt: null,
        parentReviewRequired: input.parentReviewRequired ?? false,
        parentReviewStatus: input.parentReviewStatus ?? "not_required",
        athleteApprovedAt: null,
        archivedAt: null,
        isPracticeDraft: input.isPracticeDraft ?? false,
      };
      sharedDb.messages.set(message.id, message);
      appendVersion(message, {
        changeSource: input.changeSource,
        createdByUserId: input.createdByUserId,
        athleteFactIds: input.athleteFactIds,
        targetFactIds: input.targetFactIds,
      });
      return cloneMessage(message);
    },

    async autosave(input: AutosaveMessageInput) {
      const msg = requireOwned(input.sessionId, input.messageId);
      if (msg.versionToken !== input.versionToken) {
        throw new MessageConcurrencyError();
      }
      msg.subject = input.subject;
      msg.body = input.body;
      msg.greeting = input.greeting;
      msg.closing = input.closing;
      if (input.composerSections) {
        msg.composerSections = { ...input.composerSections };
      }
      if (input.checklist) {
        msg.checklist = normalizeChecklist(input.checklist);
      }
      if (input.status) {
        msg.status = input.status;
      } else if (msg.status === "not_started" && (input.subject || input.body)) {
        msg.status = "writing";
      }
      msg.currentVersion += 1;
      msg.versionToken = newVersionToken();
      msg.updatedAt = nowIso();
      msg.lastEditedByUserId = input.editedByUserId ?? msg.lastEditedByUserId;
      appendVersion(msg, {
        changeSource: input.changeSource ?? "athlete_edit",
        createdByUserId: input.editedByUserId,
      });
      sharedDb.messages.set(msg.id, msg);
      return cloneMessage(msg);
    },

    async restoreVersion(input: RestoreVersionInput) {
      const msg = requireOwned(input.sessionId, input.messageId);
      if (msg.versionToken !== input.versionToken) {
        throw new MessageConcurrencyError();
      }
      const versions = sharedDb.versions.get(msg.id) ?? [];
      const version = versions.find((v) => v.versionNumber === input.versionNumber);
      if (!version) {
        throw new MessageValidationError("Version not found.");
      }
      msg.subject = version.subject;
      msg.body = version.body;
      msg.greeting = version.greeting;
      msg.closing = version.closing;
      msg.composerSections = { ...version.composerSections };
      msg.currentVersion += 1;
      msg.versionToken = newVersionToken();
      msg.updatedAt = nowIso();
      msg.lastEditedByUserId = input.editedByUserId ?? msg.lastEditedByUserId;
      if (msg.status === "not_started") msg.status = "writing";
      appendVersion(msg, {
        changeSource: "restored_version",
        createdByUserId: input.editedByUserId,
      });
      sharedDb.messages.set(msg.id, msg);
      return cloneMessage(msg);
    },

    async acceptAiSuggestion(input: AcceptAiSuggestionInput) {
      const msg = requireOwned(input.sessionId, input.messageId);
      if (msg.versionToken !== input.versionToken) {
        throw new MessageConcurrencyError();
      }
      msg.subject = input.subject;
      msg.body = input.body;
      if (input.greeting != null) msg.greeting = input.greeting;
      if (input.closing != null) msg.closing = input.closing;
      msg.currentVersion += 1;
      msg.versionToken = newVersionToken();
      msg.updatedAt = nowIso();
      msg.lastEditedByUserId = input.editedByUserId ?? msg.lastEditedByUserId;
      if (msg.status === "not_started") msg.status = "writing";
      appendVersion(msg, {
        changeSource: input.changeSource,
        aiOperation: input.aiOperation,
        createdByUserId: input.editedByUserId,
        safetyResult: input.safetyResult,
        athleteFactIds: input.athleteFactIds,
        targetFactIds: input.targetFactIds,
      });
      sharedDb.messages.set(msg.id, msg);
      return cloneMessage(msg);
    },

    async logOutcome(input: LogOutcomeInput) {
      const msg = requireOwned(input.sessionId, input.messageId);
      if (msg.versionToken !== input.versionToken) {
        throw new MessageConcurrencyError();
      }
      const now = nowIso();
      msg.outcomeNotes = input.notes ?? msg.outcomeNotes;
      msg.updatedAt = now;
      msg.lastEditedByUserId = input.editedByUserId ?? msg.lastEditedByUserId;
      msg.versionToken = newVersionToken();

      switch (input.outcome) {
        case "copied":
          msg.status = "copied";
          msg.copiedAt = now;
          break;
        case "sent_manually":
          msg.status = "sent_manually";
          msg.manuallySentAt = now;
          msg.followUpDueAt =
            input.followUpDueAt ??
            new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
          break;
        case "follow_up_planned":
          msg.status = "follow_up_due";
          msg.followUpDueAt =
            input.followUpDueAt ??
            new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
          break;
        case "response_received":
        case "coach_requested_more_info":
          msg.status = "response_received";
          break;
        case "do_not_contact":
          msg.status = "do_not_use";
          break;
        case "wrong_contact_path":
          msg.status = "needs_athlete_review";
          break;
        case "questionnaire_completed":
          msg.status = "sent_manually";
          msg.manuallySentAt = now;
          break;
        case "no_response":
          msg.status = "follow_up_due";
          break;
        default:
          throw new MessageValidationError("Unknown outcome.");
      }
      sharedDb.messages.set(msg.id, msg);
      return cloneMessage(msg);
    },

    async setParentReview(input) {
      const msg = requireOwned(input.sessionId, input.messageId);
      if (msg.versionToken !== input.versionToken) {
        throw new MessageConcurrencyError();
      }
      if (!msg.parentReviewRequired) {
        throw new MessageValidationError("Parent review is not required for this message.");
      }
      msg.parentReviewStatus = input.parentReviewStatus;
      if (input.parentReviewStatus === "approved" && msg.status === "needs_parent_review") {
        msg.status = "writing";
      }
      if (input.parentReviewStatus === "changes_requested") {
        msg.status = "needs_parent_review";
      }
      msg.versionToken = newVersionToken();
      msg.updatedAt = nowIso();
      msg.lastEditedByUserId = input.editedByUserId ?? msg.lastEditedByUserId;
      sharedDb.messages.set(msg.id, msg);
      return cloneMessage(msg);
    },

    async updateChecklist(input) {
      const msg = requireOwned(input.sessionId, input.messageId);
      if (msg.versionToken !== input.versionToken) {
        throw new MessageConcurrencyError();
      }
      msg.checklist = normalizeChecklist(input.checklist);
      if (input.status) msg.status = input.status;
      if (input.athleteApprovedAt !== undefined) {
        msg.athleteApprovedAt = input.athleteApprovedAt;
      }
      msg.versionToken = newVersionToken();
      msg.updatedAt = nowIso();
      msg.lastEditedByUserId = input.editedByUserId ?? msg.lastEditedByUserId;
      sharedDb.messages.set(msg.id, msg);
      return cloneMessage(msg);
    },

    async listVersions(messageId) {
      return [...(sharedDb.versions.get(messageId) ?? [])].sort(
        (a, b) => b.versionNumber - a.versionNumber,
      );
    },

    async createAiAudit(input: CreateAiAuditInput) {
      if (input.idempotencyKey) {
        const existing = await this.findAiAuditByIdempotency(
          input.messageId,
          input.idempotencyKey,
        );
        if (existing) return existing;
      }
      const audit: MessageAiAuditRecord = {
        id: randomUUID(),
        messageId: input.messageId,
        athleteId: input.athleteId,
        sessionId: input.sessionId,
        operation: input.operation,
        provider: input.provider,
        model: input.model ?? null,
        success: input.success,
        latencyMs: input.latencyMs ?? null,
        tokenUsage: input.tokenUsage ?? {},
        safetyOutcome: input.safetyOutcome ?? "unknown",
        idempotencyKey: input.idempotencyKey ?? null,
        createdAt: nowIso(),
        errorPublic: input.errorPublic ?? null,
      };
      sharedDb.audits.push(audit);
      if (!input.success) {
        sharedDb.activeAiUntil.delete(input.messageId);
      } else {
        sharedDb.activeAiUntil.set(input.messageId, Date.now() + 2_000);
      }
      return { ...audit };
    },

    async findAiAuditByIdempotency(messageId, idempotencyKey) {
      return (
        sharedDb.audits.find(
          (a) => a.messageId === messageId && a.idempotencyKey === idempotencyKey,
        ) ?? null
      );
    },

    async countAiAssistsSince(athleteId, sinceIso) {
      const since = Date.parse(sinceIso);
      return sharedDb.audits.filter(
        (a) =>
          a.athleteId === athleteId &&
          Date.parse(a.createdAt) >= since &&
          AI_QUOTA_CONSUMING_OUTCOMES.has(a.safetyOutcome),
      ).length;
    },

    async hasActiveAiRequest(messageId, withinMs) {
      const until = sharedDb.activeAiUntil.get(messageId) ?? 0;
      if (until > Date.now()) return true;
      const recent = sharedDb.audits
        .filter((a) => a.messageId === messageId)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
      if (!recent) return false;
      // Consider in-flight if last audit is very recent and we marked active
      return Date.now() - Date.parse(recent.createdAt) < withinMs && false;
    },
  };
}

/** Mark a message as having an in-flight AI request (tests / assist flow). */
export function markMemoryAiActive(messageId: string, ms = 30_000): void {
  sharedDb.activeAiUntil.set(messageId, Date.now() + ms);
}

export function clearMemoryAiActive(messageId: string): void {
  sharedDb.activeAiUntil.delete(messageId);
}
