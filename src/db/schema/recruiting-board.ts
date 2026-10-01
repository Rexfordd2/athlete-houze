import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const recruitingBoardSourceTypes = [
  "dev_seed",
  "local_engine",
  "external_engine",
] as const;

export const recruitingBoardSessionStatuses = [
  "pending",
  "running",
  "completed",
  "completed_empty",
  "failed",
] as const;

export const recruitingBoardTargetBoardTypes = ["best_25", "additional"] as const;

export const recruitingBoardSourceTypeEnum = pgEnum(
  "recruiting_board_source_type",
  recruitingBoardSourceTypes,
);

export const recruitingBoardSessions = pgTable(
  "recruiting_board_sessions",
  {
    id: uuid("id").primaryKey(),
    athleteId: text("athlete_id").notNull(),
    status: text("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    failedAt: timestamp("failed_at", { withTimezone: true }),
    errorPublic: text("error_public"),
    errorInternal: text("error_internal"),
    intakeSnapshotJson: jsonb("intake_snapshot_json")
      .notNull()
      .$type<Record<string, unknown>>(),
    packageSummaryJson: jsonb("package_summary_json")
      .default({})
      .notNull()
      .$type<Record<string, unknown>>(),
    outputCountsJson: jsonb("output_counts_json")
      .default({})
      .notNull()
      .$type<Record<string, unknown>>(),
    sourceType: recruitingBoardSourceTypeEnum("source_type")
      .default("local_engine")
      .notNull(),
    externalJobId: text("external_job_id"),
    engineMode: text("engine_mode"),
    engineStatus: text("engine_status"),
    lastPolledAt: timestamp("last_polled_at", { withTimezone: true }),
    nextPollAfter: timestamp("next_poll_after", { withTimezone: true }),
    enginePublicError: text("engine_public_error"),
    engineInternalErrorCode: text("engine_internal_error_code"),
    authenticatedOwnerUserId: uuid("authenticated_owner_user_id"),
  },
  (table) => [
    index("recruiting_board_sessions_athlete_id_idx").on(table.athleteId),
    index("recruiting_board_sessions_authenticated_owner_idx").on(
      table.authenticatedOwnerUserId,
    ),
    index("recruiting_board_sessions_status_idx").on(table.status),
    index("recruiting_board_sessions_created_at_idx").on(table.createdAt),
    index("recruiting_board_sessions_updated_at_idx").on(table.updatedAt),
    index("recruiting_board_sessions_source_type_idx").on(table.sourceType),
    index("recruiting_board_sessions_external_job_id_idx").on(table.externalJobId),
    index("recruiting_board_sessions_next_poll_after_idx").on(table.nextPollAfter),
  ],
);

export const recruitingBoardTargets = pgTable(
  "recruiting_board_targets",
  {
    id: text("id").primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => recruitingBoardSessions.id, { onDelete: "cascade" }),
    rank: integer("rank").notNull(),
    boardType: text("board_type").notNull(),
    organizationName: text("organization_name").notNull(),
    level: text("level").notNull().default(""),
    region: text("region").notNull().default(""),
    state: text("state"),
    sourceUrl: text("source_url").notNull(),
    fitReason: text("fit_reason").notNull().default(""),
    warningFlagsJson: jsonb("warning_flags_json")
      .default([])
      .notNull()
      .$type<string[]>(),
    status: text("status").notNull().default("new"),
    sourceOpenedAt: timestamp("source_opened_at", { withTimezone: true }),
    sourceConfirmedAt: timestamp("source_confirmed_at", { withTimezone: true }),
    doNotUseAt: timestamp("do_not_use_at", { withTimezone: true }),
    rawSafeJson: jsonb("raw_safe_json")
      .notNull()
      .$type<Record<string, unknown>>(),
  },
  (table) => [
    index("recruiting_board_targets_session_id_idx").on(table.sessionId),
    index("recruiting_board_targets_session_rank_idx").on(table.sessionId, table.rank),
    index("recruiting_board_targets_status_idx").on(table.status),
  ],
);

export const recruitingBoardDrafts = pgTable(
  "recruiting_board_drafts",
  {
    id: text("id").primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => recruitingBoardSessions.id, { onDelete: "cascade" }),
    targetId: text("target_id"),
    draftType: text("draft_type").notNull().default("outreach"),
    draftTextSafe: text("draft_text_safe").notNull(),
    editedTextSafe: text("edited_text_safe"),
    personalizationChecklistJson: jsonb("personalization_checklist_json")
      .default({})
      .notNull()
      .$type<Record<string, unknown>>(),
    copyUnlocked: boolean("copy_unlocked").default(false).notNull(),
    copiedAt: timestamp("copied_at", { withTimezone: true }),
    warningFlagsJson: jsonb("warning_flags_json")
      .default([])
      .notNull()
      .$type<string[]>(),
  },
  (table) => [index("recruiting_board_drafts_session_id_idx").on(table.sessionId)],
);

export const recruitingBoardProofGaps = pgTable(
  "recruiting_board_proof_gaps",
  {
    id: text("id").primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => recruitingBoardSessions.id, { onDelete: "cascade" }),
    gapType: text("gap_type").notNull().default("missing_proof"),
    title: text("title").notNull(),
    whyItMatters: text("why_it_matters").notNull(),
    howToFix: text("how_to_fix").notNull(),
    priority: text("priority").notNull().default("Medium"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (table) => [index("recruiting_board_proof_gaps_session_id_idx").on(table.sessionId)],
);

export const recruitingBoardWeeklyTasks = pgTable(
  "recruiting_board_weekly_tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => recruitingBoardSessions.id, { onDelete: "cascade" }),
    stepKey: text("step_key").notNull(),
    title: text("title").notNull(),
    status: text("status").notNull().default("not_started"),
    notes: text("notes").notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("recruiting_board_weekly_tasks_session_id_idx").on(table.sessionId),
    index("recruiting_board_weekly_tasks_step_key_idx").on(
      table.sessionId,
      table.stepKey,
    ),
  ],
);

export const recruitingBoardVerificationEvents = pgTable(
  "recruiting_board_verification_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => recruitingBoardSessions.id, { onDelete: "cascade" }),
    targetId: text("target_id").notNull(),
    eventType: text("event_type").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    metadataJson: jsonb("metadata_json")
      .default({})
      .notNull()
      .$type<Record<string, unknown>>(),
  },
  (table) => [
    index("recruiting_board_verification_events_session_id_idx").on(table.sessionId),
    index("recruiting_board_verification_events_target_id_idx").on(
      table.sessionId,
      table.targetId,
    ),
  ],
);

export const recruitingBoardCoachNotes = pgTable(
  "recruiting_board_coach_notes",
  {
    id: text("id").primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => recruitingBoardSessions.id, { onDelete: "cascade" }),
    targetId: text("target_id"),
    note: text("note").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    createdBy: text("created_by"),
  },
  (table) => [index("recruiting_board_coach_notes_session_id_idx").on(table.sessionId)],
);

export type RecruitingBoardSessionRow = typeof recruitingBoardSessions.$inferSelect;
export type RecruitingBoardTargetRow = typeof recruitingBoardTargets.$inferSelect;
export type RecruitingBoardDraftRow = typeof recruitingBoardDrafts.$inferSelect;
export type RecruitingBoardProofGapRow = typeof recruitingBoardProofGaps.$inferSelect;
export type RecruitingBoardWeeklyTaskRow = typeof recruitingBoardWeeklyTasks.$inferSelect;
export type RecruitingBoardVerificationEventRow =
  typeof recruitingBoardVerificationEvents.$inferSelect;
export type RecruitingBoardCoachNoteRow = typeof recruitingBoardCoachNotes.$inferSelect;
