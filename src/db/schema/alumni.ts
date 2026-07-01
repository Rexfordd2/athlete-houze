import {
  pgTable,
  real,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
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

export const alumniImpactCredits = pgTable("alumni_impact_credits", {
  id: uuid("id").defaultRandom().primaryKey(),
  athleteId: uuid("athlete_id")
    .notNull()
    .references(() => athletes.id),
  alumniFundId: uuid("alumni_fund_id")
    .notNull()
    .references(() => alumniFunds.id),
  creditAmount: real("credit_amount").notNull(),
  reason: text("reason").notNull(),
  earnedAt: timestamp("earned_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
