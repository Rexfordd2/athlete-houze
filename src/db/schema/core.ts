import {
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { accountStatusEnum } from "./ownership-enums";

export const userRoleEnum = pgEnum("user_role", [
  "athlete",
  "guardian",
  "admin",
]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  fullName: text("full_name").notNull(),
  role: userRoleEnum("role").notNull().default("athlete"),
  /**
   * Clerk provider subject — server-only. Never serialize to clients.
   * Legacy demo users may remain null.
   */
  clerkSubject: text("clerk_subject").unique(),
  accountStatus: accountStatusEnum("account_status")
    .notNull()
    .default("active"),
  /** Selected athlete for authenticated product context. */
  activeAthleteId: uuid("active_athlete_id"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const sports = pgTable("sports", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull().unique(),
  slug: text("slug").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const positions = pgTable("positions", {
  id: uuid("id").defaultRandom().primaryKey(),
  sportId: uuid("sport_id")
    .notNull()
    .references(() => sports.id),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const schools = pgTable("schools", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  level: text("level").notNull(),
  city: text("city"),
  state: text("state"),
  offenseStyle: text("offense_style"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const teams = pgTable("teams", {
  id: uuid("id").defaultRandom().primaryKey(),
  schoolId: uuid("school_id")
    .notNull()
    .references(() => schools.id),
  sportId: uuid("sport_id")
    .notNull()
    .references(() => sports.id),
  name: text("name").notNull(),
  season: text("season"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const athletes = pgTable("athletes", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  teamId: uuid("team_id").references(() => teams.id),
  positionId: uuid("position_id").references(() => positions.id),
  gradYear: integer("grad_year").notNull(),
  displayName: text("display_name").notNull(),
  /** Canonical Setup classification: adult | high_school. */
  classification: text("classification").notNull().default("adult"),
  primarySport: text("primary_sport").notNull().default("football"),
  positionCode: text("position_code"),
  homeState: text("home_state"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const athleteAdditionalSports = pgTable(
  "athlete_additional_sports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    sportCode: text("sport_code").notNull(),
    roleCode: text("role_code"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("athlete_additional_sports_athlete_sport_uidx").on(
      table.athleteId,
      table.sportCode,
    ),
    index("athlete_additional_sports_athlete_idx").on(table.athleteId),
  ],
);

export const guardians = pgTable("guardians", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  athleteId: uuid("athlete_id")
    .notNull()
    .references(() => athletes.id),
  relationship: text("relationship").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
