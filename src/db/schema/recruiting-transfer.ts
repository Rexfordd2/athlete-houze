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
import { athletes } from "./core";

/** Durable Houze-side outbox for recruiting changes sent to NIL Roster. */
export const recruitingTransferOutbox = pgTable(
  "recruiting_transfer_outbox",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: text("event_id").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    changeKey: text("change_key").notNull(),
    sourceRevision: integer("source_revision").notNull(),
    payload: jsonb("payload").notNull(),
    status: text("status").notNull().default("pending"),
    attemptCount: integer("attempt_count").notNull().default(0),
    lastError: text("last_error"),
    nilRecordId: text("nil_record_id"),
    authorizedSummary: jsonb("authorized_summary"),
    boundAck: jsonb("bound_ack"),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("recruiting_transfer_outbox_event_id_uidx").on(t.eventId),
    uniqueIndex("recruiting_transfer_outbox_idempotency_uidx").on(t.idempotencyKey),
    index("recruiting_transfer_outbox_pending_idx").on(t.athleteId, t.status),
  ],
);

/** Restorable Houze snapshot of a recruiting change before replay. */
export const recruitingTransferSnapshots = pgTable(
  "recruiting_transfer_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    snapshotLabel: text("snapshot_label").notNull(),
    sourceRevision: integer("source_revision").notNull(),
    outboxPayload: jsonb("outbox_payload").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("recruiting_transfer_snapshots_athlete_idx").on(t.athleteId, t.createdAt),
  ],
);

/** A revoke may arrive before pairing has created an external identity. */
export const recruitingPairingFences = pgTable("recruiting_pairing_fences", {
  externalAccountId: uuid("external_account_id").primaryKey(),
  outboundRevocationId: uuid("outbound_revocation_id"),
  outboundConfirmedAt: timestamp("outbound_confirmed_at", { withTimezone: true }),
  disconnectedAt: timestamp("disconnected_at", { withTimezone: true }).defaultNow().notNull(),
});
