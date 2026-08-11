import {
  boolean,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const consentSources = [
  "football_save",
  "progressive_guardian",
  "privacy_page",
  "privacy_request",
] as const;

export const ageGateValues = [
  "thirteen_plus",
  "under_thirteen",
  "prefer_not",
] as const;

export const dsarRequestTypes = ["delete", "export"] as const;

export const dsarRequestStatuses = [
  "received",
  "in_review",
  "completed",
  "rejected",
] as const;

export const consentSourceEnum = pgEnum("consent_source", consentSources);
export const ageGateEnum = pgEnum("age_gate_value", ageGateValues);
export const dsarRequestTypeEnum = pgEnum("dsar_request_type", dsarRequestTypes);
export const dsarRequestStatusEnum = pgEnum(
  "dsar_request_status",
  dsarRequestStatuses,
);

export const consentRecords = pgTable(
  "consent_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id"),
    sessionId: text("session_id"),
    source: consentSourceEnum("source").notNull(),
    version: text("version").notNull(),
    policyVersion: text("policy_version").notNull(),
    youthPath: boolean("youth_path").notNull().default(false),
    guardianAcknowledged: boolean("guardian_acknowledged")
      .notNull()
      .default(false),
    ageGate: ageGateEnum("age_gate"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("consent_records_session_id_idx").on(table.sessionId),
    index("consent_records_athlete_id_idx").on(table.athleteId),
    index("consent_records_created_at_idx").on(table.createdAt),
  ],
);

export const dataSubjectRequests = pgTable(
  "data_subject_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    requestType: dsarRequestTypeEnum("request_type").notNull(),
    status: dsarRequestStatusEnum("status").notNull().default("received"),
    contactEmail: text("contact_email").notNull(),
    athleteRef: text("athlete_ref"),
    sessionId: text("session_id"),
    notes: text("notes"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("data_subject_requests_status_idx").on(table.status),
    index("data_subject_requests_created_at_idx").on(table.createdAt),
  ],
);

export type ConsentRecordRow = typeof consentRecords.$inferSelect;
export type DataSubjectRequestRow = typeof dataSubjectRequests.$inferSelect;
