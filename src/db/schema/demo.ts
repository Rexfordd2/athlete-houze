import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const demoAudiences = [
  "parent",
  "athlete",
  "coach",
  "school",
  "sponsor",
  "investor",
  "operator",
  "general",
] as const;

export const demoSessionStatuses = [
  "draft",
  "ready",
  "in_progress",
  "completed",
  "archived",
] as const;

export const demoWalkthroughStepStatuses = [
  "not_started",
  "ready",
  "checked",
  "needs_attention",
  "skipped",
] as const;

export const demoReadinessCheckCategories = [
  "data",
  "route",
  "privacy",
  "mutation_guard",
  "proof",
  "copy",
  "integration",
  "regression",
] as const;

export const demoReadinessCheckStatuses = [
  "pass",
  "fail",
  "warning",
  "not_run",
] as const;

export const demoFeedbackSentiments = [
  "positive",
  "neutral",
  "concern",
  "objection",
  "feature_request",
] as const;

export const demoAudienceEnum = pgEnum("demo_audience", demoAudiences);
export const demoSessionStatusEnum = pgEnum(
  "demo_session_status",
  demoSessionStatuses,
);
export const demoWalkthroughStepStatusEnum = pgEnum(
  "demo_walkthrough_step_status",
  demoWalkthroughStepStatuses,
);
export const demoReadinessCheckCategoryEnum = pgEnum(
  "demo_readiness_check_category",
  demoReadinessCheckCategories,
);
export const demoReadinessCheckStatusEnum = pgEnum(
  "demo_readiness_check_status",
  demoReadinessCheckStatuses,
);
export const demoFeedbackSentimentEnum = pgEnum(
  "demo_feedback_sentiment",
  demoFeedbackSentiments,
);

export const demoSessions = pgTable(
  "demo_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionKey: text("session_key").notNull().unique(),
    title: text("title").notNull(),
    audience: demoAudienceEnum("audience").default("general").notNull(),
    status: demoSessionStatusEnum("status").default("draft").notNull(),
    demoAthleteId: uuid("demo_athlete_id"),
    activeStepKey: text("active_step_key"),
    readinessScore: integer("readiness_score").default(0).notNull(),
    readinessBreakdown: jsonb("readiness_breakdown")
      .default({})
      .notNull()
      .$type<Record<string, unknown>>(),
    notes: text("notes"),
    metadata: jsonb("metadata").default({}).notNull().$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("demo_sessions_session_key_idx").on(table.sessionKey),
    index("demo_sessions_audience_idx").on(table.audience),
    index("demo_sessions_status_idx").on(table.status),
    index("demo_sessions_demo_athlete_id_idx").on(table.demoAthleteId),
    index("demo_sessions_created_at_idx").on(table.createdAt),
  ],
);

export const demoWalkthroughSteps = pgTable(
  "demo_walkthrough_steps",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => demoSessions.id, { onDelete: "cascade" }),
    stepKey: text("step_key").notNull(),
    stepOrder: integer("step_order").notNull(),
    title: text("title").notNull(),
    routePath: text("route_path").notNull(),
    audiencePitch: text("audience_pitch"),
    operatorNotes: text("operator_notes"),
    expectedState: jsonb("expected_state")
      .default({})
      .notNull()
      .$type<Record<string, unknown>>(),
    status: demoWalkthroughStepStatusEnum("status")
      .default("not_started")
      .notNull(),
    metadata: jsonb("metadata").default({}).notNull().$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("demo_walkthrough_steps_session_step_key_unique").on(
      table.sessionId,
      table.stepKey,
    ),
    uniqueIndex("demo_walkthrough_steps_session_step_order_unique").on(
      table.sessionId,
      table.stepOrder,
    ),
    index("demo_walkthrough_steps_session_id_idx").on(table.sessionId),
    index("demo_walkthrough_steps_status_idx").on(table.status),
    index("demo_walkthrough_steps_step_order_idx").on(table.stepOrder),
  ],
);

export const demoReadinessChecks = pgTable(
  "demo_readiness_checks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => demoSessions.id, {
        onDelete: "cascade",
      }),
    checkKey: text("check_key").notNull(),
    category: demoReadinessCheckCategoryEnum("category").notNull(),
    title: text("title").notNull(),
    status: demoReadinessCheckStatusEnum("status").default("not_run").notNull(),
    details: text("details"),
    routePath: text("route_path"),
    evidence: jsonb("evidence").default({}).notNull().$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("demo_readiness_checks_session_check_key_unique").on(
      table.sessionId,
      table.checkKey,
    ),
    index("demo_readiness_checks_session_id_idx").on(table.sessionId),
    index("demo_readiness_checks_category_idx").on(table.category),
    index("demo_readiness_checks_status_idx").on(table.status),
    index("demo_readiness_checks_created_at_idx").on(table.createdAt),
  ],
);

export const demoFeedbackNotes = pgTable(
  "demo_feedback_notes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => demoSessions.id, {
        onDelete: "cascade",
      }),
    audience: demoAudienceEnum("audience").default("general").notNull(),
    sentiment: demoFeedbackSentimentEnum("sentiment")
      .default("neutral")
      .notNull(),
    note: text("note").notNull(),
    followUpNeeded: boolean("follow_up_needed").default(false).notNull(),
    metadata: jsonb("metadata").default({}).notNull().$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("demo_feedback_notes_session_id_idx").on(table.sessionId),
    index("demo_feedback_notes_audience_idx").on(table.audience),
    index("demo_feedback_notes_sentiment_idx").on(table.sentiment),
    index("demo_feedback_notes_follow_up_needed_idx").on(table.followUpNeeded),
    index("demo_feedback_notes_created_at_idx").on(table.createdAt),
  ],
);

export type DemoSessionRow = typeof demoSessions.$inferSelect;
export type DemoWalkthroughStepRow = typeof demoWalkthroughSteps.$inferSelect;
export type DemoReadinessCheckRow = typeof demoReadinessChecks.$inferSelect;
export type DemoFeedbackNoteRow = typeof demoFeedbackNotes.$inferSelect;
