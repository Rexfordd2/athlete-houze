import {
  boolean,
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

export const passportStatuses = [
  "draft",
  "pending_review",
  "published",
  "archived",
] as const;

export const passportVisibilities = [
  "internal",
  "private_share",
  "public_demo",
] as const;

export const proofTypes = [
  "performance",
  "training",
  "content",
  "recruiting",
  "opportunity",
  "recovery",
  "review",
  "alumni_impact",
] as const;

export const shareLinkAudiences = [
  "parent",
  "coach",
  "recruiter",
  "sponsor",
  "operator",
  "demo",
] as const;

export const shareLinkStatuses = ["active", "revoked", "expired"] as const;

export const assessmentReportStatuses = [
  "draft",
  "pending_review",
  "approved",
  "archived",
] as const;

export const passportStatusEnum = pgEnum("passport_status", passportStatuses);
export const passportVisibilityEnum = pgEnum(
  "passport_visibility",
  passportVisibilities,
);
export const proofTypeEnum = pgEnum("proof_type", proofTypes);
export const shareLinkAudienceEnum = pgEnum(
  "share_link_audience",
  shareLinkAudiences,
);
export const shareLinkStatusEnum = pgEnum("share_link_status", shareLinkStatuses);
export const assessmentReportStatusEnum = pgEnum(
  "assessment_report_status",
  assessmentReportStatuses,
);

export const athletePassports = pgTable(
  "athlete_passports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    status: passportStatusEnum("status").notNull().default("draft"),
    visibility: passportVisibilityEnum("visibility")
      .notNull()
      .default("internal"),
    slug: text("slug"),
    displayName: text("display_name").notNull(),
    headline: text("headline"),
    sport: text("sport"),
    primaryPosition: text("primary_position"),
    secondaryPositions: jsonb("secondary_positions")
      .$type<string[]>()
      .default([])
      .notNull(),
    graduationYear: text("graduation_year"),
    schoolName: text("school_name"),
    location: text("location"),
    height: text("height"),
    weight: text("weight"),
    bio: text("bio"),
    athleteStory: text("athlete_story"),
    strengths: jsonb("strengths").$type<string[]>().default([]).notNull(),
    developmentFocus: jsonb("development_focus")
      .$type<string[]>()
      .default([])
      .notNull(),
    brandLane: text("brand_lane"),
    recruitingFitSummary: text("recruiting_fit_summary"),
    sponsorFitSummary: text("sponsor_fit_summary"),
    proofSummary: jsonb("proof_summary")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    readinessScore: integer("readiness_score").default(0).notNull(),
    readinessBreakdown: jsonb("readiness_breakdown")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    mediaSummary: jsonb("media_summary")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    humanReviewRequired: boolean("human_review_required").default(true).notNull(),
    approvalStatus: approvalStatusEnum("approval_status")
      .notNull()
      .default("draft"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewedBy: text("reviewed_by"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("athlete_passports_athlete_id_unique").on(table.athleteId),
    uniqueIndex("athlete_passports_slug_unique").on(table.slug),
    index("athlete_passports_status_idx").on(table.status),
    index("athlete_passports_approval_status_idx").on(table.approvalStatus),
    index("athlete_passports_created_at_idx").on(table.createdAt),
  ],
);

export const passportProofCards = pgTable(
  "passport_proof_cards",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    passportId: uuid("passport_id").references(() => athletePassports.id),
    proofKey: text("proof_key").notNull(),
    proofType: proofTypeEnum("proof_type").notNull(),
    sourceType: text("source_type"),
    sourceId: text("source_id"),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    metricLabel: text("metric_label"),
    metricValue: text("metric_value"),
    evidenceUrl: text("evidence_url"),
    confidenceScore: integer("confidence_score"),
    visibility: passportVisibilityEnum("visibility")
      .notNull()
      .default("internal"),
    approvalStatus: approvalStatusEnum("approval_status")
      .notNull()
      .default("draft"),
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
  (table) => [
    uniqueIndex("passport_proof_cards_athlete_proof_key_unique").on(
      table.athleteId,
      table.proofKey,
    ),
    index("passport_proof_cards_athlete_id_idx").on(table.athleteId),
    index("passport_proof_cards_passport_id_idx").on(table.passportId),
    index("passport_proof_cards_proof_type_idx").on(table.proofType),
    index("passport_proof_cards_approval_status_idx").on(table.approvalStatus),
    index("passport_proof_cards_created_at_idx").on(table.createdAt),
  ],
);

export const passportShareLinks = pgTable(
  "passport_share_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    passportId: uuid("passport_id")
      .notNull()
      .references(() => athletePassports.id),
    shareToken: text("share_token").notNull(),
    audience: shareLinkAudienceEnum("audience").notNull().default("demo"),
    status: shareLinkStatusEnum("status").notNull().default("active"),
    title: text("title"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    accessCount: integer("access_count").default(0).notNull(),
    lastAccessedAt: timestamp("last_accessed_at", { withTimezone: true }),
    createdByLabel: text("created_by_label"),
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
  (table) => [
    uniqueIndex("passport_share_links_share_token_unique").on(table.shareToken),
    index("passport_share_links_athlete_id_idx").on(table.athleteId),
    index("passport_share_links_passport_id_idx").on(table.passportId),
    index("passport_share_links_status_idx").on(table.status),
    index("passport_share_links_audience_idx").on(table.audience),
    index("passport_share_links_created_at_idx").on(table.createdAt),
  ],
);

export const athleteAssessmentReports = pgTable(
  "athlete_assessment_reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    passportId: uuid("passport_id").references(() => athletePassports.id),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    assessmentDate: date("assessment_date"),
    performanceMetrics: jsonb("performance_metrics")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    movementSummary: jsonb("movement_summary")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    growthPlan: jsonb("growth_plan")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    coachNotes: text("coach_notes"),
    parentSummary: text("parent_summary"),
    status: assessmentReportStatusEnum("status").notNull().default("draft"),
    approvalStatus: approvalStatusEnum("approval_status")
      .notNull()
      .default("draft"),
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
  (table) => [
    index("athlete_assessment_reports_athlete_id_idx").on(table.athleteId),
    index("athlete_assessment_reports_passport_id_idx").on(table.passportId),
    index("athlete_assessment_reports_status_idx").on(table.status),
    index("athlete_assessment_reports_approval_status_idx").on(
      table.approvalStatus,
    ),
    index("athlete_assessment_reports_created_at_idx").on(table.createdAt),
  ],
);

export type AthletePassportRow = typeof athletePassports.$inferSelect;
export type PassportProofCardRow = typeof passportProofCards.$inferSelect;
export type PassportShareLinkRow = typeof passportShareLinks.$inferSelect;
export type AthleteAssessmentReportRow =
  typeof athleteAssessmentReports.$inferSelect;
