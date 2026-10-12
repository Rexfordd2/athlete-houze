import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { athletes, users } from "./core";

/**
 * Consent to store a link the athlete pasted.
 *
 * This is separate from the privacy consent enum. Withdrawing it hides the
 * links from everyone except the athlete and guardian.
 */
export const athletePortfolioConsents = pgTable("athlete_portfolio_consents", {
  athleteId: uuid("athlete_id")
    .primaryKey()
    .references(() => athletes.id, { onDelete: "cascade" }),
  grantedAt: timestamp("granted_at", { withTimezone: true }),
  grantedByUserId: uuid("granted_by_user_id").references(() => users.id),
  grantedByRole: text("granted_by_role"),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

/**
 * One Hudl film link and one SportsRecruits profile per athlete.
 *
 * `relationship` cannot be a live sync. The check constraint allows only
 * external_link_only and athlete_authorized_imported_evidence.
 */
export const athletePortfolioLinks = pgTable(
  "athlete_portfolio_links",
  {
    id: uuid("id").primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    relationship: text("relationship").notNull(),
    canonicalUrl: text("canonical_url").notNull(),
    embedUrl: text("embed_url"),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
    suppliedByUserId: uuid("supplied_by_user_id")
      .notNull()
      .references(() => users.id),
    suppliedByRole: text("supplied_by_role").notNull(),
    recheckBy: timestamp("recheck_by", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    brokenAt: timestamp("broken_at", { withTimezone: true }),
    importStatement: text("import_statement"),
    importCapturedAt: timestamp("import_captured_at", { withTimezone: true }),
    importSuppliedByUserId: uuid("import_supplied_by_user_id").references(
      () => users.id,
    ),
    importSuppliedByRole: text("import_supplied_by_role"),
    importRecheckBy: timestamp("import_recheck_by", { withTimezone: true }),
    importExpiresAt: timestamp("import_expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("athlete_portfolio_links_one_active_provider").on(
      table.athleteId,
      table.provider,
    ),
    uniqueIndex("athlete_portfolio_links_one_active_url").on(
      table.athleteId,
      table.canonicalUrl,
    ),
    index("athlete_portfolio_links_athlete_idx").on(table.athleteId),
  ],
);

export type AthletePortfolioConsentRow =
  typeof athletePortfolioConsents.$inferSelect;
export type AthletePortfolioLinkRow = typeof athletePortfolioLinks.$inferSelect;
