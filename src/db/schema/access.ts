import {
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { athletes, users } from "./core";

/**
 * Derived Athlete Signals. Provenance lives on app_reports; this table is
 * the idempotent normalized projection Graph / Intelligence read.
 */
export const athleteSignals = pgTable(
  "athlete_signals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    source: text("source").notNull(),
    sourceRecordId: text("source_record_id").notNull(),
    category: text("category").notNull(),
    signalType: text("signal_type").notNull(),
    valueNumber: real("value_number"),
    valueText: text("value_text"),
    units: text("units"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    ingestedAt: timestamp("ingested_at", { withTimezone: true }).notNull(),
    confidence: real("confidence"),
    freshness: text("freshness").notNull(),
    sourceUrl: text("source_url"),
    visibility: text("visibility").notNull().default("unknown"),
    version: integer("version").notNull().default(1),
    eventId: text("event_id").notNull(),
    identityKey: text("identity_key").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    uniqueIndex("athlete_signals_identity_key_uidx").on(t.identityKey),
    index("athlete_signals_athlete_idx").on(t.athleteId, t.occurredAt),
    index("athlete_signals_source_idx").on(t.athleteId, t.source),
    index("athlete_signals_type_idx").on(t.athleteId, t.signalType),
  ],
);

export const accessPlans = pgTable(
  "access_plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    isActive: text("is_active").notNull().default("true"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [uniqueIndex("access_plans_code_uidx").on(t.code)],
);

export const accessPlanEntitlements = pgTable(
  "access_plan_entitlements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    planCode: text("plan_code").notNull(),
    entitlementKey: text("entitlement_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    uniqueIndex("access_plan_entitlements_plan_key_uidx").on(
      t.planCode,
      t.entitlementKey,
    ),
  ],
);

export const accessGrants = pgTable(
  "access_grants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    subjectType: text("subject_type").notNull(),
    subjectId: text("subject_id").notNull(),
    planCode: text("plan_code").notNull(),
    entitlementOverrides: jsonb("entitlement_overrides")
      .$type<string[]>()
      .default([])
      .notNull(),
    status: text("status").notNull().default("active"),
    source: text("source").notNull().default("admin_override"),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index("access_grants_subject_idx").on(t.subjectType, t.subjectId, t.status),
    uniqueIndex("access_grants_active_subject_plan_uidx")
      .on(t.subjectType, t.subjectId, t.planCode)
      .where(sql`${t.status} = 'active'`),
  ],
);

export const billingSubscriptionStates = pgTable(
  "billing_subscription_states",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    subjectType: text("subject_type").notNull(),
    subjectId: text("subject_id").notNull(),
    provider: text("provider").notNull().default("stripe"),
    providerSubscriptionId: text("provider_subscription_id").notNull(),
    status: text("status").notNull(),
    planCode: text("plan_code").notNull(),
    seatCount: integer("seat_count"),
    athleteCount: integer("athlete_count"),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    cancelAt: timestamp("cancel_at", { withTimezone: true }),
    gracePeriodEndsAt: timestamp("grace_period_ends_at", { withTimezone: true }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    uniqueIndex("billing_subscription_provider_uidx").on(
      t.provider,
      t.providerSubscriptionId,
    ),
    index("billing_subscription_subject_idx").on(t.subjectType, t.subjectId),
  ],
);

export const campusOrganizations = pgTable(
  "campus_organizations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    status: text("status").notNull().default("active"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [uniqueIndex("campus_organizations_slug_uidx").on(t.slug)],
);

export const campusMemberships = pgTable(
  "campus_memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => campusOrganizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    role: text("role").notNull(),
    status: text("status").notNull().default("invited"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("campus_memberships_org_user_uidx").on(t.organizationId, t.userId),
    index("campus_memberships_user_idx").on(t.userId, t.status),
  ],
);

/**
 * Explicit athlete authorization inside a campus. Org membership alone
 * never grants athlete rows.
 */
export const campusAthleteAuthorizations = pgTable(
  "campus_athlete_authorizations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => campusOrganizations.id, { onDelete: "cascade" }),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    status: text("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("campus_athlete_auth_active_uidx")
      .on(t.organizationId, t.athleteId, t.userId)
      .where(sql`${t.status} = 'active'`),
    index("campus_athlete_auth_user_idx").on(t.userId, t.status),
  ],
);

export type AthleteSignalRow = typeof athleteSignals.$inferSelect;
export type AccessGrantRow = typeof accessGrants.$inferSelect;
export type CampusOrganizationRow = typeof campusOrganizations.$inferSelect;
export type CampusMembershipRow = typeof campusMemberships.$inferSelect;
