import {
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { athletes } from "./core";

export const alumniFunds = pgTable("alumni_funds", {
  id: uuid("id").defaultRandom().primaryKey(),
  athleteId: uuid("athlete_id")
    .notNull()
    .references(() => athletes.id),
  fundName: text("fund_name").notNull(),
  description: text("description"),
  totalCredits: real("total_credits").notNull().default(0),
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const alumniImpactCredits = pgTable(
  "alumni_impact_credits",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    alumniFundId: uuid("alumni_fund_id")
      .notNull()
      .references(() => alumniFunds.id),
    creditAmount: real("credit_amount").notNull(),
    reason: text("reason").notNull(),
    unlockKey: text("unlock_key"),
    sourceActionId: uuid("source_action_id"),
    sourcePlanId: uuid("source_plan_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
    earnedAt: timestamp("earned_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("alumni_impact_credits_athlete_unlock_key_unique")
      .on(table.athleteId, table.unlockKey)
      .where(sql`unlock_key IS NOT NULL`),
  ],
);
