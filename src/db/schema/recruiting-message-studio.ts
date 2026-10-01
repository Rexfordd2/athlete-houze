import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { recruitingBoardSessions } from "./recruiting-board";

export const recruitingMessages = pgTable(
  "recruiting_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: text("athlete_id").notNull(),
    recruitingSessionId: uuid("recruiting_session_id")
      .notNull()
      .references(() => recruitingBoardSessions.id, { onDelete: "cascade" }),
    targetId: text("target_id").notNull(),
    sourceOutreachDraftId: text("source_outreach_draft_id"),
    organizationId: text("organization_id"),
    organizationName: text("organization_name").notNull(),
    subject: text("subject").notNull().default(""),
    body: text("body").notNull().default(""),
    greeting: text("greeting").notNull().default(""),
    closing: text("closing").notNull().default(""),
    status: text("status").notNull().default("not_started"),
    destinationType: text("destination_type").notNull().default("none"),
    destinationReference: text("destination_reference"),
    currentVersion: integer("current_version").notNull().default(1),
    versionToken: text("version_token").notNull(),
    checklistJson: jsonb("checklist_json")
      .default({})
      .notNull()
      .$type<Record<string, unknown>>(),
    composerSectionsJson: jsonb("composer_sections_json")
      .default({})
      .notNull()
      .$type<Record<string, unknown>>(),
    outcomeNotes: text("outcome_notes").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    lastEditedByUserId: text("last_edited_by_user_id"),
    copiedAt: timestamp("copied_at", { withTimezone: true }),
    manuallySentAt: timestamp("manually_sent_at", { withTimezone: true }),
    followUpDueAt: timestamp("follow_up_due_at", { withTimezone: true }),
    parentReviewRequired: boolean("parent_review_required").default(false).notNull(),
    parentReviewStatus: text("parent_review_status").notNull().default("not_required"),
    athleteApprovedAt: timestamp("athlete_approved_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    isPracticeDraft: boolean("is_practice_draft").default(false).notNull(),
  },
  (table) => [
    index("recruiting_messages_session_idx").on(table.recruitingSessionId),
    index("recruiting_messages_athlete_idx").on(table.athleteId),
    index("recruiting_messages_target_idx").on(
      table.recruitingSessionId,
      table.targetId,
    ),
    index("recruiting_messages_status_idx").on(table.status),
    uniqueIndex("recruiting_messages_session_target_active_unique")
      .on(table.recruitingSessionId, table.targetId)
      .where(sql`${table.archivedAt} IS NULL`),
    uniqueIndex("recruiting_messages_source_draft_active_unique")
      .on(table.recruitingSessionId, table.sourceOutreachDraftId)
      .where(
        sql`${table.sourceOutreachDraftId} IS NOT NULL AND ${table.archivedAt} IS NULL`,
      ),
  ],
);

export const recruitingMessageVersions = pgTable(
  "recruiting_message_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    messageId: uuid("message_id")
      .notNull()
      .references(() => recruitingMessages.id, { onDelete: "cascade" }),
    versionNumber: integer("version_number").notNull(),
    subject: text("subject").notNull().default(""),
    body: text("body").notNull().default(""),
    greeting: text("greeting").notNull().default(""),
    closing: text("closing").notNull().default(""),
    changeSource: text("change_source").notNull(),
    aiOperation: text("ai_operation"),
    createdByUserId: text("created_by_user_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    safetyResultJson: jsonb("safety_result_json")
      .default({})
      .notNull()
      .$type<Record<string, unknown>>(),
    athleteFactIdsJson: jsonb("athlete_fact_ids_json")
      .default([])
      .notNull()
      .$type<string[]>(),
    targetFactIdsJson: jsonb("target_fact_ids_json")
      .default([])
      .notNull()
      .$type<string[]>(),
    composerSectionsJson: jsonb("composer_sections_json")
      .default({})
      .notNull()
      .$type<Record<string, unknown>>(),
    accepted: boolean("accepted").default(true).notNull(),
    auditOnly: boolean("audit_only").default(false).notNull(),
  },
  (table) => [
    index("recruiting_message_versions_message_idx").on(table.messageId),
    uniqueIndex("recruiting_message_versions_message_number_unique").on(
      table.messageId,
      table.versionNumber,
    ),
  ],
);

export const recruitingMessageAiAudits = pgTable(
  "recruiting_message_ai_audits",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    messageId: uuid("message_id")
      .notNull()
      .references(() => recruitingMessages.id, { onDelete: "cascade" }),
    athleteId: text("athlete_id").notNull(),
    sessionId: uuid("session_id").notNull(),
    operation: text("operation").notNull(),
    provider: text("provider").notNull(),
    model: text("model"),
    success: boolean("success").notNull(),
    latencyMs: integer("latency_ms"),
    tokenUsageJson: jsonb("token_usage_json")
      .default({})
      .notNull()
      .$type<Record<string, unknown>>(),
    safetyOutcome: text("safety_outcome").notNull().default("unknown"),
    idempotencyKey: text("idempotency_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    errorPublic: text("error_public"),
  },
  (table) => [
    index("recruiting_message_ai_audits_message_idx").on(table.messageId),
    index("recruiting_message_ai_audits_athlete_hour_idx").on(
      table.athleteId,
      table.createdAt,
    ),
    uniqueIndex("recruiting_message_ai_audits_idempotency_unique")
      .on(table.messageId, table.idempotencyKey)
      .where(sql`${table.idempotencyKey} IS NOT NULL`),
  ],
);

export const recruitingMessageDraftTriggers = pgTable(
  "recruiting_message_draft_triggers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: text("athlete_id").notNull(),
    recruitingSessionId: uuid("recruiting_session_id")
      .notNull()
      .references(() => recruitingBoardSessions.id, { onDelete: "cascade" }),
    organizationId: text("organization_id").notNull(),
    organizationName: text("organization_name").notNull().default(""),
    triggerType: text("trigger_type").notNull(),
    triggerFamily: text("trigger_family").notNull(),
    triggerDate: timestamp("trigger_date", { withTimezone: true }).notNull(),
    fingerprint: text("fingerprint").notNull(),
    whyThisDraftExists: text("why_this_draft_exists").notNull(),
    supportingClaimsJson: jsonb("supporting_claims_json")
      .$type<string[]>()
      .notNull()
      .default([]),
    draftText: text("draft_text").notNull().default(""),
    claimsLedgerJson: jsonb("claims_ledger_json")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    status: text("status").notNull().default("suggested"),
    researchOnly: boolean("research_only").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    dismissedAt: timestamp("dismissed_at", { withTimezone: true }),
    copiedAt: timestamp("copied_at", { withTimezone: true }),
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
  },
  (table) => [
    index("recruiting_message_draft_triggers_session_idx").on(table.recruitingSessionId),
    index("recruiting_message_draft_triggers_athlete_idx").on(
      table.athleteId,
      table.organizationId,
    ),
    uniqueIndex("recruiting_message_draft_triggers_active_fingerprint_uidx")
      .on(table.athleteId, table.fingerprint)
      .where(sql`${table.status} IN ('suggested', 'editing', 'ready_to_copy')`),
  ],
);
