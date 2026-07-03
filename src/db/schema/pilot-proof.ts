import {
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { athletes } from "./core";
import { approvalStatusEnum } from "./enums";
import {
  athleteAssessmentReports,
  athletePassports,
  passportShareLinks,
} from "./passport";

export const pilotCohortStatuses = [
  "draft",
  "active",
  "completed",
  "archived",
] as const;

export const pilotCohortAthleteStatuses = [
  "invited",
  "interested",
  "enrolled",
  "active",
  "completed",
  "dropped",
] as const;

export const assessmentEventStatuses = [
  "draft",
  "scheduled",
  "completed",
  "cancelled",
  "archived",
] as const;

export const assessmentEventRegistrationStatuses = [
  "interested",
  "registered",
  "attended",
  "completed",
  "no_show",
  "cancelled",
] as const;

export const foundingAthletePackageStatuses = [
  "offered",
  "interested",
  "reserved",
  "active",
  "completed",
  "cancelled",
] as const;

export const foundingAthletePaymentStatuses = [
  "not_collected",
  "deposit_recorded",
  "paid_offline",
  "comped",
  "refunded",
] as const;

export const sponsorReadinessStatuses = [
  "draft",
  "needs_review",
  "approved",
  "share_ready",
  "archived",
] as const;

export const pilotCohortStatusEnum = pgEnum(
  "pilot_cohort_status",
  pilotCohortStatuses,
);
export const pilotCohortAthleteStatusEnum = pgEnum(
  "pilot_cohort_athlete_status",
  pilotCohortAthleteStatuses,
);
export const assessmentEventStatusEnum = pgEnum(
  "assessment_event_status",
  assessmentEventStatuses,
);
export const assessmentEventRegistrationStatusEnum = pgEnum(
  "assessment_event_registration_status",
  assessmentEventRegistrationStatuses,
);
export const foundingAthletePackageStatusEnum = pgEnum(
  "founding_athlete_package_status",
  foundingAthletePackageStatuses,
);
export const foundingAthletePaymentStatusEnum = pgEnum(
  "founding_athlete_payment_status",
  foundingAthletePaymentStatuses,
);
export const sponsorReadinessStatusEnum = pgEnum(
  "sponsor_readiness_status",
  sponsorReadinessStatuses,
);

export const pilotCohorts = pgTable(
  "pilot_cohorts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    cohortKey: text("cohort_key").notNull().unique(),
    description: text("description"),
    status: pilotCohortStatusEnum("status").notNull().default("draft"),
    targetAthleteCount: integer("target_athlete_count").notNull().default(0),
    enrolledAthleteCount: integer("enrolled_athlete_count").notNull().default(0),
    completedPassportCount: integer("completed_passport_count")
      .notNull()
      .default(0),
    completedAssessmentCount: integer("completed_assessment_count")
      .notNull()
      .default(0),
    sponsorCampaignCount: integer("sponsor_campaign_count").notNull().default(0),
    startDate: date("start_date"),
    endDate: date("end_date"),
    metadata: jsonb("metadata").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("pilot_cohorts_cohort_key_idx").on(table.cohortKey),
    index("pilot_cohorts_status_idx").on(table.status),
    index("pilot_cohorts_created_at_idx").on(table.createdAt),
  ],
);

export const pilotCohortAthletes = pgTable(
  "pilot_cohort_athletes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => pilotCohorts.id),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    status: pilotCohortAthleteStatusEnum("status").notNull().default("invited"),
    source: text("source"),
    notes: text("notes"),
    joinedAt: timestamp("joined_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    metadata: jsonb("metadata").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("pilot_cohort_athletes_cohort_athlete_unique").on(
      table.cohortId,
      table.athleteId,
    ),
    index("pilot_cohort_athletes_cohort_id_idx").on(table.cohortId),
    index("pilot_cohort_athletes_athlete_id_idx").on(table.athleteId),
    index("pilot_cohort_athletes_status_idx").on(table.status),
    index("pilot_cohort_athletes_created_at_idx").on(table.createdAt),
  ],
);

export const assessmentEvents = pgTable(
  "assessment_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id").references(() => pilotCohorts.id),
    eventKey: text("event_key").notNull().unique(),
    title: text("title").notNull(),
    description: text("description"),
    location: text("location"),
    eventDate: date("event_date"),
    status: assessmentEventStatusEnum("status").notNull().default("draft"),
    targetAthleteCount: integer("target_athlete_count").notNull().default(0),
    registeredAthleteCount: integer("registered_athlete_count")
      .notNull()
      .default(0),
    completedAssessmentCount: integer("completed_assessment_count")
      .notNull()
      .default(0),
    completedPassportCount: integer("completed_passport_count")
      .notNull()
      .default(0),
    offerName: text("offer_name"),
    offerPriceCents: integer("offer_price_cents"),
    metadata: jsonb("metadata").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("assessment_events_cohort_id_idx").on(table.cohortId),
    index("assessment_events_event_key_idx").on(table.eventKey),
    index("assessment_events_status_idx").on(table.status),
    index("assessment_events_event_date_idx").on(table.eventDate),
    index("assessment_events_created_at_idx").on(table.createdAt),
  ],
);

export const assessmentEventRegistrations = pgTable(
  "assessment_event_registrations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => assessmentEvents.id),
    athleteId: uuid("athlete_id").references(() => athletes.id),
    prospectName: text("prospect_name"),
    prospectEmail: text("prospect_email"),
    prospectPhone: text("prospect_phone"),
    parentName: text("parent_name"),
    parentEmail: text("parent_email"),
    sport: text("sport"),
    graduationYear: text("graduation_year"),
    registrationKey: text("registration_key").notNull(),
    status: assessmentEventRegistrationStatusEnum("status")
      .notNull()
      .default("interested"),
    source: text("source"),
    notes: text("notes"),
    metadata: jsonb("metadata").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("assessment_event_registrations_event_athlete_unique").on(
      table.eventId,
      table.athleteId,
    ),
    uniqueIndex("assessment_event_registrations_event_registration_key_unique").on(
      table.eventId,
      table.registrationKey,
    ),
    index("assessment_event_registrations_event_id_idx").on(table.eventId),
    index("assessment_event_registrations_athlete_id_idx").on(table.athleteId),
    index("assessment_event_registrations_status_idx").on(table.status),
    index("assessment_event_registrations_created_at_idx").on(table.createdAt),
  ],
);

export const foundingAthletePackages = pgTable(
  "founding_athlete_packages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    cohortId: uuid("cohort_id").references(() => pilotCohorts.id),
    eventId: uuid("event_id").references(() => assessmentEvents.id),
    packageKey: text("package_key").notNull(),
    packageName: text("package_name").notNull(),
    status: foundingAthletePackageStatusEnum("status").notNull().default("offered"),
    priceCents: integer("price_cents"),
    paymentStatus: foundingAthletePaymentStatusEnum("payment_status")
      .notNull()
      .default("not_collected"),
    depositAmountCents: integer("deposit_amount_cents"),
    offlinePaymentNote: text("offline_payment_note"),
    deliverables: jsonb("deliverables").notNull().default([]),
    completedDeliverables: jsonb("completed_deliverables").notNull().default([]),
    passportId: uuid("passport_id").references(() => athletePassports.id),
    assessmentReportId: uuid("assessment_report_id").references(
      () => athleteAssessmentReports.id,
    ),
    shareLinkId: uuid("share_link_id").references(() => passportShareLinks.id),
    metadata: jsonb("metadata").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("founding_athlete_packages_athlete_package_key_unique").on(
      table.athleteId,
      table.packageKey,
    ),
    index("founding_athlete_packages_athlete_id_idx").on(table.athleteId),
    index("founding_athlete_packages_cohort_id_idx").on(table.cohortId),
    index("founding_athlete_packages_event_id_idx").on(table.eventId),
    index("founding_athlete_packages_status_idx").on(table.status),
    index("founding_athlete_packages_payment_status_idx").on(table.paymentStatus),
    index("founding_athlete_packages_created_at_idx").on(table.createdAt),
  ],
);

export const sponsorReadinessRecords = pgTable(
  "sponsor_readiness_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    passportId: uuid("passport_id").references(() => athletePassports.id),
    readinessKey: text("readiness_key").notNull(),
    status: sponsorReadinessStatusEnum("status").notNull().default("draft"),
    sponsorCategories: jsonb("sponsor_categories").notNull().default([]),
    brandSafeSummary: text("brand_safe_summary"),
    recommendedCampaignTypes: jsonb("recommended_campaign_types")
      .notNull()
      .default([]),
    deliverableReadiness: jsonb("deliverable_readiness").notNull().default({}),
    riskFlags: jsonb("risk_flags").notNull().default([]),
    approvalStatus: approvalStatusEnum("approval_status")
      .notNull()
      .default("draft"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewedBy: text("reviewed_by"),
    metadata: jsonb("metadata").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("sponsor_readiness_records_athlete_readiness_key_unique").on(
      table.athleteId,
      table.readinessKey,
    ),
    index("sponsor_readiness_records_athlete_id_idx").on(table.athleteId),
    index("sponsor_readiness_records_passport_id_idx").on(table.passportId),
    index("sponsor_readiness_records_status_idx").on(table.status),
    index("sponsor_readiness_records_approval_status_idx").on(
      table.approvalStatus,
    ),
    index("sponsor_readiness_records_created_at_idx").on(table.createdAt),
  ],
);

export const pilotProofMetrics = pgTable(
  "pilot_proof_metrics",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id").references(() => pilotCohorts.id),
    metricDate: date("metric_date").notNull(),
    paidAthletesCount: integer("paid_athletes_count").notNull().default(0),
    interestedAthletesCount: integer("interested_athletes_count")
      .notNull()
      .default(0),
    registeredAthletesCount: integer("registered_athletes_count")
      .notNull()
      .default(0),
    completedProfilesCount: integer("completed_profiles_count")
      .notNull()
      .default(0),
    completedAssessmentsCount: integer("completed_assessments_count")
      .notNull()
      .default(0),
    publishedPassportsCount: integer("published_passports_count")
      .notNull()
      .default(0),
    shareLinksCreatedCount: integer("share_links_created_count")
      .notNull()
      .default(0),
    sponsorReadyAthletesCount: integer("sponsor_ready_athletes_count")
      .notNull()
      .default(0),
    offlineRevenueCents: integer("offline_revenue_cents").notNull().default(0),
    sponsorPipelineCents: integer("sponsor_pipeline_cents").notNull().default(0),
    notes: text("notes"),
    metadata: jsonb("metadata").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("pilot_proof_metrics_cohort_metric_date_unique").on(
      table.cohortId,
      table.metricDate,
    ),
    index("pilot_proof_metrics_cohort_id_idx").on(table.cohortId),
    index("pilot_proof_metrics_metric_date_idx").on(table.metricDate),
    index("pilot_proof_metrics_created_at_idx").on(table.createdAt),
  ],
);

export type PilotCohortRow = typeof pilotCohorts.$inferSelect;
export type PilotCohortAthleteRow = typeof pilotCohortAthletes.$inferSelect;
export type AssessmentEventRow = typeof assessmentEvents.$inferSelect;
export type AssessmentEventRegistrationRow =
  typeof assessmentEventRegistrations.$inferSelect;
export type FoundingAthletePackageRow = typeof foundingAthletePackages.$inferSelect;
export type SponsorReadinessRecordRow = typeof sponsorReadinessRecords.$inferSelect;
export type PilotProofMetricsRow = typeof pilotProofMetrics.$inferSelect;
