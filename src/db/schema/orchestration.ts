import {
  boolean,
  date,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { athletes } from "./core";
import { approvalStatusEnum } from "./enums";

export const orchestrationRunTypes = [
  "daily",
  "weekly",
  "manual",
  "event_triggered",
] as const;

export const orchestrationRunStatuses = [
  "pending",
  "running",
  "completed",
  "failed",
  "needs_review",
] as const;

export const notificationAudiences = [
  "athlete",
  "parent",
  "operator",
  "coach",
  "sponsor",
] as const;

export const notificationChannels = ["in_app", "email_stub", "sms_stub"] as const;

export const notificationDraftStatuses = ["draft", "approved", "archived"] as const;

export const orchestrationRunTypeEnum = pgEnum(
  "orchestration_run_type",
  orchestrationRunTypes,
);
export const orchestrationRunStatusEnum = pgEnum(
  "orchestration_run_status",
  orchestrationRunStatuses,
);
export const notificationAudienceEnum = pgEnum(
  "notification_audience",
  notificationAudiences,
);
export const notificationChannelEnum = pgEnum(
  "notification_channel",
  notificationChannels,
);
export const notificationDraftStatusEnum = pgEnum(
  "notification_draft_status",
  notificationDraftStatuses,
);

export const orchestrationRuns = pgTable(
  "orchestration_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    runType: orchestrationRunTypeEnum("run_type").notNull(),
    status: orchestrationRunStatusEnum("status").notNull().default("pending"),
    triggerSource: text("trigger_source"),
    summary: text("summary"),
    gmRecommendation: jsonb("gm_recommendation")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    specialistOutputs: jsonb("specialist_outputs")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    selectedPriorities: jsonb("selected_priorities")
      .$type<unknown[]>()
      .notNull()
      .default([]),
    createdActionIds: jsonb("created_action_ids")
      .$type<string[]>()
      .notNull()
      .default([]),
    humanReviewRequired: boolean("human_review_required").notNull().default(true),
    approvalStatus: approvalStatusEnum("approval_status").notNull().default("draft"),
    errorMessage: text("error_message"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("orchestration_runs_athlete_id_idx").on(table.athleteId),
    index("orchestration_runs_run_type_idx").on(table.runType),
    index("orchestration_runs_status_idx").on(table.status),
    index("orchestration_runs_approval_status_idx").on(table.approvalStatus),
    index("orchestration_runs_created_at_idx").on(table.createdAt),
    index("orchestration_runs_athlete_id_created_at_idx").on(
      table.athleteId,
      table.createdAt,
    ),
    index("orchestration_runs_athlete_id_status_idx").on(
      table.athleteId,
      table.status,
    ),
  ],
);

export const weeklyAutopilotReviews = pgTable(
  "weekly_autopilot_reviews",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    orchestrationRunId: uuid("orchestration_run_id").references(
      () => orchestrationRuns.id,
    ),
    weekStart: date("week_start").notNull(),
    weekEnd: date("week_end").notNull(),
    headline: text("headline").notNull(),
    summary: text("summary").notNull(),
    performanceSummary: jsonb("performance_summary")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    contentSummary: jsonb("content_summary")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    recruitingSummary: jsonb("recruiting_summary")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    opportunitySummary: jsonb("opportunity_summary")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    parentSummary: text("parent_summary").notNull(),
    operatorNotes: text("operator_notes").notNull(),
    risks: jsonb("risks").$type<unknown[]>().notNull().default([]),
    wins: jsonb("wins").$type<unknown[]>().notNull().default([]),
    nextWeekPriorities: jsonb("next_week_priorities")
      .$type<unknown[]>()
      .notNull()
      .default([]),
    recommendedActions: jsonb("recommended_actions")
      .$type<unknown[]>()
      .notNull()
      .default([]),
    humanReviewRequired: boolean("human_review_required").notNull().default(true),
    approvalStatus: approvalStatusEnum("approval_status").notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("weekly_autopilot_reviews_athlete_week_start_unique").on(
      table.athleteId,
      table.weekStart,
    ),
    index("weekly_autopilot_reviews_athlete_id_idx").on(table.athleteId),
    index("weekly_autopilot_reviews_week_start_idx").on(table.weekStart),
    index("weekly_autopilot_reviews_approval_status_idx").on(table.approvalStatus),
    index("weekly_autopilot_reviews_created_at_idx").on(table.createdAt),
  ],
);

export const notificationDrafts = pgTable(
  "notification_drafts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    orchestrationRunId: uuid("orchestration_run_id").references(
      () => orchestrationRuns.id,
    ),
    reviewId: uuid("review_id").references(() => weeklyAutopilotReviews.id),
    audience: notificationAudienceEnum("audience").notNull(),
    channel: notificationChannelEnum("channel").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    status: notificationDraftStatusEnum("status").notNull().default("draft"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("notification_drafts_athlete_id_idx").on(table.athleteId),
    index("notification_drafts_audience_idx").on(table.audience),
    index("notification_drafts_status_idx").on(table.status),
    index("notification_drafts_created_at_idx").on(table.createdAt),
    index("notification_drafts_orchestration_run_id_idx").on(
      table.orchestrationRunId,
    ),
    index("notification_drafts_review_id_idx").on(table.reviewId),
  ],
);
