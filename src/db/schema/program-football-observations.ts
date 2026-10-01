import {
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
import { recruitingFitmapProgramProfiles } from "./fitmap";

/**
 * Canonical program football-system observations.
 * NULL usage = unknown. 0 = verified essentially absent. NULL is never coerced to 0.
 * Does not replace recruiting_fitmap_system_evidence.
 */
export const recruitingProgramFootballObservations = pgTable(
  "recruiting_program_football_observations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    programProfileId: uuid("program_profile_id").references(
      () => recruitingFitmapProgramProfiles.id,
      { onDelete: "cascade" },
    ),
    organizationId: text("organization_id"),
    season: text("season"),
    phaseCategory: text("phase_category").notNull(),
    taxonomyKey: text("taxonomy_key").notNull(),
    usageRating: integer("usage_rating"),
    evidenceClass: text("evidence_class").notNull(),
    confidence: text("confidence").notNull().default("none"),
    sourceIdsJson: jsonb("source_ids_json").$type<string[]>().notNull().default([]),
    sourceTitle: text("source_title"),
    sourceUrl: text("source_url"),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("recruiting_program_football_obs_profile_season_key_uidx")
      .on(table.programProfileId, table.season, table.taxonomyKey)
      .where(sql`${table.programProfileId} IS NOT NULL`),
    uniqueIndex("recruiting_program_football_obs_org_season_key_uidx")
      .on(table.organizationId, table.season, table.taxonomyKey)
      .where(sql`${table.programProfileId} IS NULL AND ${table.organizationId} IS NOT NULL`),
    index("recruiting_program_football_obs_profile_idx").on(table.programProfileId),
    index("recruiting_program_football_obs_org_idx").on(table.organizationId),
    index("recruiting_program_football_obs_class_idx").on(table.evidenceClass),
  ],
);
