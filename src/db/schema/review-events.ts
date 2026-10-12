import { jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { athletes } from "./core";

export const reviewEntityTypes = [
  "autopilot_action",
  "agent_run",
  "autopilot_plan",
  "campaign_deliverable",
  "operating_job",
] as const;

export const reviewEventTypes = [
  "submitted",
  "approved",
  "rejected",
  "changes_requested",
  "auto_flagged",
] as const;

export const reviewEvents = pgTable("review_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  entityType: text("entity_type").notNull(),
  entityId: uuid("entity_id").notNull(),
  athleteId: uuid("athlete_id").references(() => athletes.id),
  reviewerId: text("reviewer_id"),
  reviewerLabel: text("reviewer_label"),
  eventType: text("event_type").notNull(),
  reason: text("reason"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
