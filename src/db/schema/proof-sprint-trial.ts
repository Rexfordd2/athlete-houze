import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { athletes } from "./core";
import { foundingAthletePackages } from "./pilot-proof";
import { accessGrants } from "./access";

export const PROOF_SPRINT_TRIAL_STATUSES = [
  "pending",
  "awaiting_partner_proof",
  "active",
  "expired",
  "revoked",
  "activation_failed",
] as const;

export type ProofSprintTrialStatus =
  (typeof PROOF_SPRINT_TRIAL_STATUSES)[number];

export const PROOF_SPRINT_PARTNERS = ["vanta", "nil_roster"] as const;
export type ProofSprintPartner = (typeof PROOF_SPRINT_PARTNERS)[number];

export const proofSprintPartnerAcknowledgments = pgTable(
  "proof_sprint_partner_acknowledgments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    packageId: uuid("package_id")
      .notNull()
      .references(() => foundingAthletePackages.id, { onDelete: "cascade" }),
    partner: text("partner").notNull(),
    externalAccountId: text("external_account_id").notNull(),
    acknowledgmentId: text("acknowledgment_id").notNull(),
    signatureVerifiedAt: timestamp("signature_verified_at", {
      withTimezone: true,
    }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    uniqueIndex("proof_sprint_partner_acks_partner_ack_uidx").on(
      t.partner,
      t.acknowledgmentId,
    ),
    index("proof_sprint_partner_acks_athlete_pkg_idx").on(
      t.athleteId,
      t.packageId,
      t.partner,
    ),
  ],
);

export const proofSprintTrialActivations = pgTable(
  "proof_sprint_trial_activations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    packageId: uuid("package_id")
      .notNull()
      .references(() => foundingAthletePackages.id, { onDelete: "cascade" }),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("pending"),
    accessGrantId: uuid("access_grant_id").references(() => accessGrants.id, {
      onDelete: "set null",
    }),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    operatorUserId: text("operator_user_id"),
    evidenceSnapshot: jsonb("evidence_snapshot")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    vantaAcknowledgmentId: uuid("vanta_acknowledgment_id"),
    nilRosterAcknowledgmentId: uuid("nil_roster_acknowledgment_id"),
    failureCode: text("failure_code"),
    failureDetail: text("failure_detail"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokeReason: text("revoke_reason"),
    idempotencyKey: text("idempotency_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    uniqueIndex("proof_sprint_trial_activations_package_uidx").on(t.packageId),
    uniqueIndex("proof_sprint_trial_activations_idempotency_uidx").on(
      t.idempotencyKey,
    ),
    index("proof_sprint_trial_activations_athlete_status_idx").on(
      t.athleteId,
      t.status,
    ),
  ],
);

export type ProofSprintPartnerAcknowledgmentRow =
  typeof proofSprintPartnerAcknowledgments.$inferSelect;
export type ProofSprintTrialActivationRow =
  typeof proofSprintTrialActivations.$inferSelect;
