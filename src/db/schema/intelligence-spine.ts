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
 * Cross-app Intelligence Spine tables.
 * Raw evidence (app_reports) is stored separately from computed briefs/snapshots.
 */

export const athleteExternalIdentities = pgTable(
  "athlete_external_identities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    sourceApp: text("source_app").notNull(),
    externalAthleteId: text("external_athlete_id").notNull(),
    status: text("status").notNull().default("linked"),
    linkedBy: text("linked_by").notNull().default("system"),
    linkedByUserId: uuid("linked_by_user_id").references(() => users.id),
    conflictNote: text("conflict_note"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}).notNull(),
    consentedAt: timestamp("consented_at", { withTimezone: true }),
    backfillConsentedAt: timestamp("backfill_consented_at", { withTimezone: true }),
    disconnectedAt: timestamp("disconnected_at", { withTimezone: true }),
    lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("athlete_external_identities_source_external_uidx").on(
      t.sourceApp,
      t.externalAthleteId,
    ),
    index("athlete_external_identities_athlete_idx").on(t.athleteId),
    index("athlete_external_identities_status_idx").on(t.status),
  ],
);

/**
 * Short-lived pairing codes. Redeemed only by the source-app server after it
 * verifies the signed-in source user. The code is bound to a Houze athlete
 * owned by the Clerk user who created it — not to a client-claimed athlete id.
 */
export const athleteSourceConnectIntents = pgTable(
  "athlete_source_connect_intents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    sourceApp: text("source_app").notNull(),
    codeHash: text("code_hash").notNull(),
    createdByUserId: uuid("created_by_user_id").references(() => users.id),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    consumedByExternalId: text("consumed_by_external_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    uniqueIndex("athlete_source_connect_intents_code_hash_uidx").on(t.codeHash),
    index("athlete_source_connect_intents_athlete_idx").on(
      t.athleteId,
      t.sourceApp,
    ),
  ],
);

export const appReports = pgTable(
  "app_reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    schemaVersion: text("schema_version").notNull(),
    eventId: text("event_id").notNull(),
    eventType: text("event_type").notNull(),
    sourceApp: text("source_app").notNull(),
    sourceEnvironment: text("source_environment").notNull(),
    externalAthleteId: text("external_athlete_id").notNull(),
    athleteId: uuid("athlete_id").references(() => athletes.id, {
      onDelete: "set null",
    }),
    identityStatus: text("identity_status").notNull().default("unresolved"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    reportedAt: timestamp("reported_at", { withTimezone: true }).notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    units: jsonb("units").$type<Record<string, string>>().default({}).notNull(),
    provenance: jsonb("provenance").$type<Record<string, unknown>>().default({}).notNull(),
    confidence: jsonb("confidence").$type<Record<string, unknown>>().default({}).notNull(),
    consent: jsonb("consent").$type<Record<string, unknown>>().default({}).notNull(),
    rawBodyHash: text("raw_body_hash").notNull(),
    processingStatus: text("processing_status").notNull().default("accepted"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    uniqueIndex("app_reports_source_idempotency_uidx").on(
      t.sourceApp,
      t.idempotencyKey,
    ),
    uniqueIndex("app_reports_source_event_uidx").on(t.sourceApp, t.eventId),
    index("app_reports_athlete_idx").on(t.athleteId),
    index("app_reports_external_athlete_idx").on(
      t.sourceApp,
      t.externalAthleteId,
    ),
    index("app_reports_occurred_idx").on(t.occurredAt),
    index("app_reports_event_type_idx").on(t.eventType),
  ],
);

export const intelligenceBriefs = pgTable(
  "intelligence_briefs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    stakeholderRole: text("stakeholder_role").notNull(),
    briefJson: jsonb("brief_json").$type<Record<string, unknown>>().notNull(),
    evidenceVersion: text("evidence_version").notNull(),
    evidenceEventIds: jsonb("evidence_event_ids")
      .$type<string[]>()
      .default([])
      .notNull(),
    generator: text("generator").notNull().default("deterministic"),
    generatedAt: timestamp("generated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    staleAfter: timestamp("stale_after", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index("intelligence_briefs_athlete_role_idx").on(
      t.athleteId,
      t.stakeholderRole,
    ),
    index("intelligence_briefs_evidence_version_idx").on(t.evidenceVersion),
  ],
);

export const appReportAuditEvents = pgTable(
  "app_report_audit_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    outcome: text("outcome").notNull(),
    sourceApp: text("source_app"),
    eventId: text("event_id"),
    idempotencyKey: text("idempotency_key"),
    athleteId: uuid("athlete_id"),
    externalAthleteId: text("external_athlete_id"),
    errorCode: text("error_code"),
    detail: text("detail"),
    requestId: text("request_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index("app_report_audit_outcome_idx").on(t.outcome),
    index("app_report_audit_created_idx").on(t.createdAt),
  ],
);

export const intelligenceSnapshots = pgTable(
  "intelligence_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    evidenceVersion: text("evidence_version").notNull(),
    graphJson: jsonb("graph_json").$type<Record<string, unknown>>().notNull(),
    passportJson: jsonb("passport_json").$type<Record<string, unknown>>().notNull(),
    momentumJson: jsonb("momentum_json").$type<Record<string, unknown>>().notNull(),
    autopilotJson: jsonb("autopilot_json").$type<Record<string, unknown>>().notNull(),
    reportCount: integer("report_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index("intelligence_snapshots_athlete_idx").on(t.athleteId),
    uniqueIndex("intelligence_snapshots_athlete_version_uidx").on(
      t.athleteId,
      t.evidenceVersion,
    ),
  ],
);

export type AthleteExternalIdentityRow =
  typeof athleteExternalIdentities.$inferSelect;
export type AthleteSourceConnectIntentRow =
  typeof athleteSourceConnectIntents.$inferSelect;
export type AppReportRow = typeof appReports.$inferSelect;
export type IntelligenceBriefRow = typeof intelligenceBriefs.$inferSelect;
export type AppReportAuditEventRow = typeof appReportAuditEvents.$inferSelect;
export type IntelligenceSnapshotRow = typeof intelligenceSnapshots.$inferSelect;
