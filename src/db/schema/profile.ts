import {
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { athletes } from "./core";

export const athleteProfiles = pgTable("athlete_profiles", {
  id: uuid("id").defaultRandom().primaryKey(),
  athleteId: uuid("athlete_id")
    .notNull()
    .references(() => athletes.id)
    .unique(),
  archetype: text("archetype").notNull(),
  brandLane: text("brand_lane").notNull(),
  goals: jsonb("goals").$type<string[]>().notNull().default([]),
  strengths: jsonb("strengths").$type<string[]>().notNull().default([]),
  weaknesses: jsonb("weaknesses").$type<string[]>().notNull().default([]),
  playStyleNotes: text("play_style_notes"),
  targetOffenseStyles: jsonb("target_offense_styles")
    .$type<string[]>()
    .notNull()
    .default([]),
  sponsorFitCategories: jsonb("sponsor_fit_categories")
    .$type<string[]>()
    .notNull()
    .default([]),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const athleteGraphSnapshots = pgTable("athlete_graph_snapshots", {
  id: uuid("id").defaultRandom().primaryKey(),
  athleteId: uuid("athlete_id")
    .notNull()
    .references(() => athletes.id),
  graphJson: jsonb("graph_json").$type<Record<string, unknown>>().notNull(),
  performanceMomentum: real("performance_momentum"),
  contentMomentum: real("content_momentum"),
  audienceMomentum: real("audience_momentum"),
  recruitingMomentum: real("recruiting_momentum"),
  opportunityMomentum: real("opportunity_momentum"),
  snapshotVersion: integer("snapshot_version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
