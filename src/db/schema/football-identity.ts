import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { athletes } from "./core";
import { recruitingBoardSessions } from "./recruiting-board";

/**
 * Versioned athlete Football Identity profile.
 * Measures experience / responsibility usage — not talent or a scouting grade.
 * 0 = unknown. Unknown is never treated as verified absence.
 */
export const recruitingFootballIdentityProfiles = pgTable(
  "recruiting_football_identity_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id").references(() => athletes.id, { onDelete: "cascade" }),
    recruitingSessionId: uuid("recruiting_session_id").references(
      () => recruitingBoardSessions.id,
      { onDelete: "cascade" },
    ),
    primaryPosition: text("primary_position"),
    secondaryPositionsJson: jsonb("secondary_positions_json")
      .$type<string[]>()
      .notNull()
      .default([]),
    includeSpecialTeams: boolean("include_special_teams").notNull().default(false),
    taxonomyVersion: text("taxonomy_version").notNull().default("football-taxonomy-v1"),
    profileVersion: text("profile_version").notNull().default("football-identity-v1"),
    version: integer("version").notNull().default(1),
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("recruiting_football_identity_athlete_current_uidx")
      .on(table.athleteId)
      .where(sql`${table.athleteId} IS NOT NULL AND ${table.supersededAt} IS NULL`),
    uniqueIndex("recruiting_football_identity_session_current_uidx")
      .on(table.recruitingSessionId)
      .where(
        sql`${table.athleteId} IS NULL AND ${table.recruitingSessionId} IS NOT NULL AND ${table.supersededAt} IS NULL`,
      ),
    index("recruiting_football_identity_athlete_idx").on(table.athleteId),
    index("recruiting_football_identity_session_idx").on(table.recruitingSessionId),
  ],
);

export const recruitingFootballIdentityRatings = pgTable(
  "recruiting_football_identity_ratings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => recruitingFootballIdentityProfiles.id, { onDelete: "cascade" }),
    taxonomyKey: text("taxonomy_key").notNull(),
    rating: integer("rating").notNull(),
    evidenceState: text("evidence_state").notNull().default("self_declared"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("recruiting_football_identity_ratings_profile_key_uidx").on(
      table.profileId,
      table.taxonomyKey,
    ),
    index("recruiting_football_identity_ratings_profile_idx").on(table.profileId),
  ],
);
