import {
  boolean,
  integer,
  pgTable,
  real,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { athletes } from "./core";

export const performanceAssessments = pgTable("performance_assessments", {
  id: uuid("id").defaultRandom().primaryKey(),
  athleteId: uuid("athlete_id")
    .notNull()
    .references(() => athletes.id),
  assessmentType: text("assessment_type").notNull(),
  summary: text("summary").notNull(),
  focusAreas: text("focus_areas").array().notNull().default([]),
  score: real("score"),
  assessedAt: timestamp("assessed_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const movementMetrics = pgTable("movement_metrics", {
  id: uuid("id").defaultRandom().primaryKey(),
  athleteId: uuid("athlete_id")
    .notNull()
    .references(() => athletes.id),
  metricName: text("metric_name").notNull(),
  value: real("value").notNull(),
  unit: text("unit").notNull(),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const gamespeedScores = pgTable("gamespeed_scores", {
  id: uuid("id").defaultRandom().primaryKey(),
  athleteId: uuid("athlete_id")
    .notNull()
    .references(() => athletes.id),
  overallScore: real("overall_score").notNull(),
  accelerationScore: real("acceleration_score"),
  agilityScore: real("agility_score"),
  separationScore: real("separation_score"),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const trainingSessions = pgTable("training_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  athleteId: uuid("athlete_id")
    .notNull()
    .references(() => athletes.id),
  sessionType: text("session_type").notNull(),
  focus: text("focus").notNull(),
  durationMinutes: integer("duration_minutes"),
  completed: boolean("completed").notNull().default(false),
  notes: text("notes"),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const recoveryLogs = pgTable("recovery_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  athleteId: uuid("athlete_id")
    .notNull()
    .references(() => athletes.id),
  recoveryType: text("recovery_type").notNull(),
  durationMinutes: integer("duration_minutes"),
  notes: text("notes"),
  loggedAt: timestamp("logged_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
