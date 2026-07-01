import {
  boolean,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { athletes } from "./core";
import { agentRuns } from "./agents";
import { autopilotPlans } from "./agents";

export const actionCategories = [
  "training",
  "content",
  "recruiting",
  "opportunity",
  "recovery",
  "parent",
  "admin",
] as const;

export const actionStatuses = [
  "todo",
  "in_progress",
  "submitted",
  "completed",
  "skipped",
  "needs_review",
] as const;

export const actionPriorities = ["low", "medium", "high", "urgent"] as const;

export const autopilotActions = pgTable("autopilot_actions", {
  id: uuid("id").defaultRandom().primaryKey(),
  athleteId: uuid("athlete_id")
    .notNull()
    .references(() => athletes.id),
  planId: uuid("plan_id").references(() => autopilotPlans.id),
  agentRunId: uuid("agent_run_id").references(() => agentRuns.id),
  category: text("category").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  whyItMatters: text("why_it_matters").notNull(),
  instructions: text("instructions").notNull(),
  expectedOutcome: text("expected_outcome").notNull(),
  dueDate: timestamp("due_date", { withTimezone: true }),
  status: text("status").notNull().default("todo"),
  priority: text("priority").notNull().default("medium"),
  humanReviewRequired: boolean("human_review_required").notNull().default(false),
  approvalStatus: text("approval_status").notNull().default("draft"),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
