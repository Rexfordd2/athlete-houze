import {
  foreignKey,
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
 * Durable control-plane jobs. Payloads are references and redacted metadata.
 * Secrets must not be written here.
 */
export const operatingConsents = pgTable(
  "operating_consents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id),
    scope: text("scope").notNull(),
    status: text("status").notNull().default("active"),
    grantedAt: timestamp("granted_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("operating_consents_athlete_idx").on(table.athleteId, table.status),
  ],
);

export const operatingJobs = pgTable(
  "operating_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id),
    objective: text("objective").notNull(),
    taskType: text("task_type").notNull(),
    state: text("state").notNull(),
    authorizationPolicy: text("authorization_policy").notNull(),
    attemptCount: integer("attempt_count").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    idempotencyKey: text("idempotency_key").notNull(),
    provider: text("provider"),
    inputRef: jsonb("input_ref")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    resultRef: jsonb("result_ref")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    evidenceIds: jsonb("evidence_ids").$type<string[]>().notNull().default([]),
    reviewState: text("review_state").notNull().default("not_required"),
    proposalVersion: integer("proposal_version").notNull().default(0),
    approvedProposalHash: text("approved_proposal_hash"),
    authorizationPlanHash: text("authorization_plan_hash"),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    nextRetryAt: timestamp("next_retry_at", { withTimezone: true }),
    parentJobId: uuid("parent_job_id"),
    correlationId: text("correlation_id").notNull(),
    causationId: text("causation_id"),
    consentId: uuid("consent_id").references(() => operatingConsents.id),
    heartbeatAt: timestamp("heartbeat_at", { withTimezone: true }),
    lockedBy: text("locked_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    foreignKey({
      name: "operating_jobs_parent_fk",
      columns: [table.parentJobId],
      foreignColumns: [table.id],
    }),
    uniqueIndex("operating_jobs_athlete_idempotency_uidx").on(
      table.athleteId,
      table.idempotencyKey,
    ),
    index("operating_jobs_state_idx").on(table.state, table.nextRetryAt),
    index("operating_jobs_athlete_idx").on(table.athleteId, table.createdAt),
    index("operating_jobs_correlation_idx").on(table.correlationId),
  ],
);

export const operatingJobEvents = pgTable(
  "operating_job_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => operatingJobs.id, { onDelete: "cascade" }),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    fromState: text("from_state"),
    toState: text("to_state").notNull(),
    correlationId: text("correlation_id").notNull(),
    detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("operating_job_events_job_idx").on(table.jobId, table.createdAt),
  ],
);

export const evidenceReceipts = pgTable(
  "evidence_receipts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id").references(() => operatingJobs.id, {
      onDelete: "cascade",
    }),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    sourceSystem: text("source_system").notNull(),
    taskType: text("task_type").notNull(),
    status: text("status").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
    subject: text("subject").notNull(),
    payloadReference: text("payload_reference"),
    ingestRef: jsonb("ingest_ref").$type<Record<string, unknown>>(),
    integrityHash: text("integrity_hash").notNull(),
    consentId: uuid("consent_id").references(() => operatingConsents.id),
    verificationStatus: text("verification_status").notNull(),
    appReportId: uuid("app_report_id"),
    idempotencyKey: text("idempotency_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("evidence_receipts_source_idempotency_uidx").on(
      table.sourceSystem,
      table.idempotencyKey,
    ),
    index("evidence_receipts_athlete_idx").on(table.athleteId, table.receivedAt),
    index("evidence_receipts_job_idx").on(table.jobId),
  ],
);

export const athleteDeliveryItems = pgTable(
  "athlete_delivery_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    jobId: uuid("job_id").references(() => operatingJobs.id, {
      onDelete: "set null",
    }),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    evidenceIds: jsonb("evidence_ids").$type<string[]>().notNull().default([]),
    sourceSystem: text("source_system"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("athlete_delivery_items_athlete_idx").on(
      table.athleteId,
      table.createdAt,
    ),
  ],
);
