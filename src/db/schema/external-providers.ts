import { sql } from "drizzle-orm";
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
import { athletes, users } from "./core";

/**
 * One row per athlete per outside app.
 * - OAuth providers (Polar, WHOOP): status "connected", tokens AES-256-GCM
 *   sealed by the app before they reach this table.
 * - Profile links and IDs (Hudl, MaxPreps, Opendorse, NCAA ID): status
 *   "self_reported", the normalized reference in external_user_id, never
 *   verified by Houze. Kept per athlete so nobody can claim another
 *   athlete's link first and block them.
 */
export const EXTERNAL_CONNECTION_STATUSES = [
  "connected",
  "self_reported",
  "authorization_expired",
  "error",
  "disconnected",
] as const;
export type ExternalConnectionStatus = (typeof EXTERNAL_CONNECTION_STATUSES)[number];

export const externalProviderConnections = pgTable(
  "external_provider_connections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    status: text("status").$type<ExternalConnectionStatus>().notNull().default("connected"),
    externalUserId: text("external_user_id"),
    scopes: text("scopes"),
    accessTokenSealed: text("access_token_sealed"),
    refreshTokenSealed: text("refresh_token_sealed"),
    tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
    connectedByUserId: uuid("connected_by_user_id").references(() => users.id),
    consentedAt: timestamp("consented_at", { withTimezone: true }).notNull(),
    lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
    lastSyncStatus: text("last_sync_status"),
    lastErrorCode: text("last_error_code"),
    disconnectedAt: timestamp("disconnected_at", { withTimezone: true }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("external_provider_connections_athlete_provider_uidx").on(t.athleteId, t.provider),
    uniqueIndex("external_provider_connections_provider_user_uidx")
      .on(t.provider, t.externalUserId)
      .where(sql`${t.status} = 'connected' AND ${t.externalUserId} IS NOT NULL`),
    index("external_provider_connections_status_idx").on(t.provider, t.status),
  ],
);

/** One row per uploaded file. The file itself is not kept, only its hash and counts. */
export const externalImportBatches = pgTable(
  "external_import_batches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    kind: text("kind").notNull(),
    fileSha256: text("file_sha256").notNull(),
    fileBytes: integer("file_bytes").notNull(),
    rowsRead: integer("rows_read").notNull().default(0),
    rowsUsed: integer("rows_used").notNull().default(0),
    rowsSkipped: integer("rows_skipped").notNull().default(0),
    signalsWritten: integer("signals_written").notNull().default(0),
    status: text("status").notNull(),
    errorCode: text("error_code"),
    createdByUserId: uuid("created_by_user_id").references(() => users.id),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("external_import_batches_athlete_idx").on(t.athleteId, t.createdAt),
  ],
);

export type ExternalProviderConnectionRow = typeof externalProviderConnections.$inferSelect;
export type ExternalImportBatchRow = typeof externalImportBatches.$inferSelect;
