import { sql } from "drizzle-orm";
import {
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { athletes, users } from "./core";

export {
  accountStatuses,
  accountStatusEnum,
  type AccountStatus,
} from "./ownership-enums";

export const athleteRelationshipTypes = [
  "athlete_self",
  "guardian",
  "coach",
  "trainer",
  "authorized_operator",
] as const;
export const athleteRelationshipTypeEnum = pgEnum(
  "athlete_relationship_type",
  athleteRelationshipTypes,
);

export const athleteRelationshipStatuses = [
  "pending",
  "active",
  "revoked",
] as const;
export const athleteRelationshipStatusEnum = pgEnum(
  "athlete_relationship_status",
  athleteRelationshipStatuses,
);

export const anonymousClaimStatuses = [
  "open",
  "claimed",
  "expired",
  "invalidated",
] as const;
export const anonymousClaimStatusEnum = pgEnum(
  "anonymous_claim_status",
  anonymousClaimStatuses,
);

export const ownershipAuditActions = [
  "internal_user_created",
  "athlete_ownership_created",
  "anonymous_claim_completed",
  "claim_replay_rejected",
  "relationship_granted",
  "relationship_revoked",
  "unauthorized_access_attempt",
  "ownership_changed",
  "guardian_relationship_accepted",
] as const;
export const ownershipAuditActionEnum = pgEnum(
  "ownership_audit_action",
  ownershipAuditActions,
);

/**
 * Explicit user↔athlete access grants.
 * Presence of an internal user alone never grants athlete access.
 */
export const athleteUserRelationships = pgTable(
  "athlete_user_relationships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    relationshipType: athleteRelationshipTypeEnum("relationship_type").notNull(),
    permissionScope: jsonb("permission_scope")
      .$type<{
        read: string[];
        write: string[];
      }>()
      .notNull()
      .default({ read: [], write: [] }),
    status: athleteRelationshipStatusEnum("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdByUserId: uuid("created_by_user_id").references(() => users.id),
  },
  (table) => [
    index("athlete_user_relationships_athlete_idx").on(table.athleteId),
    index("athlete_user_relationships_user_idx").on(table.userId),
    index("athlete_user_relationships_status_idx").on(table.status),
    uniqueIndex("athlete_user_relationships_active_unique")
      .on(table.athleteId, table.userId, table.relationshipType)
      .where(sql`${table.status} = 'active'`),
  ],
);

/**
 * Single-use anonymous → authenticated board claim.
 * Raw claim tokens are never stored — only SHA-256 hashes.
 */
export const anonymousAthleteClaims = pgTable(
  "anonymous_athlete_claims",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    claimTokenHash: text("claim_token_hash").notNull().unique(),
    recruitingSessionId: uuid("recruiting_session_id").notNull(),
    anonymousAthleteKey: text("anonymous_athlete_key").notNull(),
    athleteId: uuid("athlete_id").references(() => athletes.id),
    userId: uuid("user_id").references(() => users.id),
    status: anonymousClaimStatusEnum("status").notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    invalidatedAt: timestamp("invalidated_at", { withTimezone: true }),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
  },
  (table) => [
    index("anonymous_athlete_claims_session_idx").on(table.recruitingSessionId),
    index("anonymous_athlete_claims_status_idx").on(table.status),
    index("anonymous_athlete_claims_expires_idx").on(table.expiresAt),
  ],
);

export const ownershipAuditEvents = pgTable(
  "ownership_audit_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    action: ownershipAuditActionEnum("action").notNull(),
    actorUserId: uuid("actor_user_id").references(() => users.id),
    athleteId: uuid("athlete_id").references(() => athletes.id),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    summary: text("summary"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("ownership_audit_events_action_created_idx").on(
      table.action,
      table.createdAt,
    ),
    index("ownership_audit_events_athlete_created_idx").on(
      table.athleteId,
      table.createdAt,
    ),
  ],
);

export type AthleteUserRelationshipRow =
  typeof athleteUserRelationships.$inferSelect;
export type AnonymousAthleteClaimRow = typeof anonymousAthleteClaims.$inferSelect;
export type OwnershipAuditEventRow = typeof ownershipAuditEvents.$inferSelect;
export type AthleteRelationshipType = (typeof athleteRelationshipTypes)[number];
export type AthleteRelationshipStatus =
  (typeof athleteRelationshipStatuses)[number];
export type AnonymousClaimStatus = (typeof anonymousClaimStatuses)[number];
export type OwnershipAuditAction = (typeof ownershipAuditActions)[number];
