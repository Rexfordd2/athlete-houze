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
import { athletes, users } from "./core";

/**
 * Current and historical partner consent. The authoritative grant for an
 * athlete and provider is the highest version, not an identity row or an
 * audit sample. One active row per athlete and provider.
 */
export const partnerConsentGrants = pgTable(
  "partner_consent_grants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    sourceApp: text("source_app").notNull(),
    version: integer("version").notNull(),
    status: text("status").notNull(),
    evidenceCategories: jsonb("evidence_categories").$type<string[]>().notNull(),
    purpose: text("purpose").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    historicalBackfill: boolean("historical_backfill").notNull().default(false),
    consentedAt: timestamp("consented_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("partner_consent_grants_athlete_source_version_uidx").on(
      t.athleteId,
      t.sourceApp,
      t.version,
    ),
    index("partner_consent_grants_current_idx").on(t.athleteId, t.sourceApp, t.version),
  ],
);
