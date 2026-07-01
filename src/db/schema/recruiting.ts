import {
  pgTable,
  real,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { athletes, schools } from "./core";

export const recruitingTargets = pgTable("recruiting_targets", {
  id: uuid("id").defaultRandom().primaryKey(),
  athleteId: uuid("athlete_id")
    .notNull()
    .references(() => athletes.id),
  schoolId: uuid("school_id")
    .notNull()
    .references(() => schools.id),
  fitScore: real("fit_score").notNull(),
  priority: text("priority").notNull().default("medium"),
  status: text("status").notNull().default("prospect"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const coachOutreach = pgTable("coach_outreach", {
  id: uuid("id").defaultRandom().primaryKey(),
  athleteId: uuid("athlete_id")
    .notNull()
    .references(() => athletes.id),
  recruitingTargetId: uuid("recruiting_target_id").references(
    () => recruitingTargets.id,
  ),
  coachName: text("coach_name"),
  coachRole: text("coach_role"),
  messageDraft: text("message_draft"),
  status: text("status").notNull().default("draft"),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
