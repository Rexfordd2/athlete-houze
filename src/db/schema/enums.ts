import { pgEnum } from "drizzle-orm/pg-core";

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

export const approvalStatuses = [
  "draft",
  "needs_review",
  "approved",
  "rejected",
] as const;

export const actionCategoryEnum = pgEnum("action_category", actionCategories);
export const actionStatusEnum = pgEnum("action_status", actionStatuses);
export const actionPriorityEnum = pgEnum("action_priority", actionPriorities);
export const approvalStatusEnum = pgEnum("approval_status", approvalStatuses);
