import {
  boolean,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { athletes } from "./core";
import { agentRuns } from "./agents";
import { autopilotPlans } from "./agents";
import {
  actionCategoryEnum,
  actionPriorityEnum,
  actionStatusEnum,
  approvalStatusEnum,
} from "./enums";

export {
  actionCategories,
  actionPriorities,
  actionStatuses,
  approvalStatuses,
} from "./enums";

export const ACTION_KEYS = {
  training: "training-primary",
  content: "content-capture",
  recruiting: "recruiting-outreach",
  opportunity: "opportunity-unlock",
  recovery: "recovery-support",
  parent: "parent-review",
} as const;

export type ActionKey = (typeof ACTION_KEYS)[keyof typeof ACTION_KEYS];

export const autopilotActions = pgTable(
  "autopilot_actions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    planId: uuid("plan_id").references(() => autopilotPlans.id),
    agentRunId: uuid("agent_run_id").references(() => agentRuns.id),
    actionKey: text("action_key").notNull(),
    category: actionCategoryEnum("category").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    whyItMatters: text("why_it_matters").notNull(),
    instructions: text("instructions").notNull(),
    expectedOutcome: text("expected_outcome").notNull(),
    dueDate: timestamp("due_date", { withTimezone: true }),
    status: actionStatusEnum("status").notNull().default("todo"),
    priority: actionPriorityEnum("priority").notNull().default("medium"),
    humanReviewRequired: boolean("human_review_required").notNull().default(false),
    approvalStatus: approvalStatusEnum("approval_status").notNull().default("draft"),
    reviewReason: text("review_reason"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewedBy: text("reviewed_by"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("autopilot_actions_plan_action_key_unique")
      .on(table.planId, table.actionKey)
      .where(sql`plan_id IS NOT NULL`),
  ],
);
