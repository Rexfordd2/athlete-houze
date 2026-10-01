import { randomUUID } from "node:crypto";
import type {
  AiAssistOperation,
  ComposerSections,
  MessageChangeSource,
  MessageDestinationType,
  MessageReviewChecklistState,
  MessageStatus,
  ParentReviewStatus,
  RecruitingMessageRecord,
  RecruitingMessageVersionRecord,
  MessageAiAuditRecord,
} from "./types";
import { createEmptyReviewChecklist } from "./types";

export class MessageConcurrencyError extends Error {
  readonly code = "VERSION_CONFLICT" as const;
  constructor(
    message = "This message was saved in another tab. Reload to keep the newest version.",
  ) {
    super(message);
    this.name = "MessageConcurrencyError";
  }
}

export class MessageNotFoundError extends Error {
  readonly code = "NOT_FOUND" as const;
  constructor(message = "Message not found.") {
    super(message);
    this.name = "MessageNotFoundError";
  }
}

export class MessageValidationError extends Error {
  readonly code = "VALIDATION" as const;
  constructor(message: string) {
    super(message);
    this.name = "MessageValidationError";
  }
}

export type CreateMessageInput = {
  athleteId: string;
  recruitingSessionId: string;
  targetId: string;
  sourceOutreachDraftId?: string | null;
  organizationId?: string | null;
  organizationName: string;
  subject?: string;
  body?: string;
  greeting?: string;
  closing?: string;
  status?: MessageStatus;
  destinationType: MessageDestinationType;
  destinationReference?: string | null;
  composerSections?: ComposerSections;
  parentReviewRequired?: boolean;
  parentReviewStatus?: ParentReviewStatus;
  isPracticeDraft?: boolean;
  changeSource: MessageChangeSource;
  createdByUserId?: string | null;
  athleteFactIds?: string[];
  targetFactIds?: string[];
};

export type AutosaveMessageInput = {
  messageId: string;
  sessionId: string;
  versionToken: string;
  subject: string;
  body: string;
  greeting: string;
  closing: string;
  composerSections?: ComposerSections;
  checklist?: MessageReviewChecklistState;
  status?: MessageStatus;
  editedByUserId?: string | null;
  changeSource?: MessageChangeSource;
};

export type RestoreVersionInput = {
  messageId: string;
  sessionId: string;
  versionNumber: number;
  versionToken: string;
  editedByUserId?: string | null;
};

export type LogOutcomeInput = {
  messageId: string;
  sessionId: string;
  versionToken: string;
  outcome: string;
  notes?: string;
  followUpDueAt?: string | null;
  editedByUserId?: string | null;
};

export type AcceptAiSuggestionInput = {
  messageId: string;
  sessionId: string;
  versionToken: string;
  subject: string;
  body: string;
  greeting?: string;
  closing?: string;
  changeSource: MessageChangeSource;
  aiOperation: AiAssistOperation;
  safetyResult?: Record<string, unknown>;
  athleteFactIds?: string[];
  targetFactIds?: string[];
  editedByUserId?: string | null;
};

export type CreateAiAuditInput = {
  messageId: string;
  athleteId: string;
  sessionId: string;
  operation: string;
  provider: string;
  model?: string | null;
  success: boolean;
  latencyMs?: number | null;
  tokenUsage?: Record<string, unknown>;
  safetyOutcome?: string;
  idempotencyKey?: string | null;
  errorPublic?: string | null;
};

export interface RecruitingMessageStore {
  listBySession(sessionId: string): Promise<RecruitingMessageRecord[]>;
  getById(sessionId: string, messageId: string): Promise<RecruitingMessageRecord | null>;
  findByTarget(
    sessionId: string,
    targetId: string,
  ): Promise<RecruitingMessageRecord | null>;
  findBySourceDraft(
    sessionId: string,
    sourceOutreachDraftId: string,
  ): Promise<RecruitingMessageRecord | null>;
  create(input: CreateMessageInput): Promise<RecruitingMessageRecord>;
  autosave(input: AutosaveMessageInput): Promise<RecruitingMessageRecord>;
  setParentReview(input: {
    messageId: string;
    sessionId: string;
    versionToken: string;
    parentReviewStatus: ParentReviewStatus;
    editedByUserId?: string | null;
  }): Promise<RecruitingMessageRecord>;
  restoreVersion(input: RestoreVersionInput): Promise<RecruitingMessageRecord>;
  acceptAiSuggestion(input: AcceptAiSuggestionInput): Promise<RecruitingMessageRecord>;
  logOutcome(input: LogOutcomeInput): Promise<RecruitingMessageRecord>;
  updateChecklist(input: {
    messageId: string;
    sessionId: string;
    versionToken: string;
    checklist: MessageReviewChecklistState;
    status?: MessageStatus;
    athleteApprovedAt?: string | null;
    editedByUserId?: string | null;
  }): Promise<RecruitingMessageRecord>;
  listVersions(
    messageId: string,
  ): Promise<RecruitingMessageVersionRecord[]>;
  createAiAudit(input: CreateAiAuditInput): Promise<MessageAiAuditRecord>;
  findAiAuditByIdempotency(
    messageId: string,
    idempotencyKey: string,
  ): Promise<MessageAiAuditRecord | null>;
  countAiAssistsSince(athleteId: string, sinceIso: string): Promise<number>;
  hasActiveAiRequest(messageId: string, withinMs: number): Promise<boolean>;
}

export function newVersionToken(): string {
  return randomUUID();
}

export function normalizeChecklist(
  raw: Record<string, unknown> | null | undefined,
): MessageReviewChecklistState {
  const empty = createEmptyReviewChecklist();
  if (!raw || typeof raw !== "object") return empty;
  const next = { ...empty };
  for (const key of Object.keys(empty) as Array<keyof MessageReviewChecklistState>) {
    if (typeof raw[key] === "boolean") {
      next[key] = raw[key] as boolean;
    }
  }
  return next;
}

export function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (typeof value === "string") return value;
  return value.toISOString();
}

export function nowIso(): string {
  return new Date().toISOString();
}
