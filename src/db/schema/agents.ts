import {
  boolean,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { athletes } from "./core";
import { approvalStatusEnum } from "./enums";

export const agentRuns = pgTable("agent_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  athleteId: uuid("athlete_id")
    .notNull()
    .references(() => athletes.id),
  agentId: text("agent_id").notNull(),
  inputJson: jsonb("input_json").$type<Record<string, unknown>>().notNull(),
  outputJson: jsonb("output_json").$type<Record<string, unknown>>().notNull(),
  confidenceScore: real("confidence_score").notNull(),
  requiresHumanReview: boolean("requires_human_review").notNull().default(false),
  humanReviewRequired: boolean("human_review_required").notNull().default(false),
  reviewReason: text("review_reason"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewedBy: text("reviewed_by"),
  approvalStatus: approvalStatusEnum("approval_status").notNull().default("draft"),
  status: text("status").notNull().default("completed"),
  errorMessage: text("error_message"),
  providerName: text("provider_name"),
  modelName: text("model_name"),
  inputContextSummary: text("input_context_summary"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const autopilotPlans = pgTable(
  "autopilot_plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    planDate: timestamp("plan_date", { withTimezone: true }).notNull(),
    planJson: jsonb("plan_json").$type<Record<string, unknown>>().notNull(),
    confidenceScore: real("confidence_score").notNull(),
    humanReviewRequired: boolean("human_review_required").notNull().default(false),
    reviewReason: text("review_reason"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewedBy: text("reviewed_by"),
    approvalStatus: approvalStatusEnum("approval_status").notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("autopilot_plans_athlete_plan_date_unique").on(
      table.athleteId,
      table.planDate,
    ),
  ],
);
