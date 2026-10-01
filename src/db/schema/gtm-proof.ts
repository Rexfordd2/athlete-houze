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
  uuid,
} from "drizzle-orm/pg-core";
import { athletes } from "./core";
import {
  foundingAthletePackages,
  pilotCohorts,
} from "./pilot-proof";

export const gtmContactTypes = [
  "parent",
  "athlete",
  "coach",
  "school_admin",
  "club_operator",
  "facility_owner",
  "sponsor",
  "advisor",
  "investor",
  "other",
] as const;

export const gtmContactStatuses = [
  "new",
  "contacted",
  "interested",
  "qualified",
  "not_fit",
  "converted",
  "archived",
] as const;

export const gtmRelationshipStrengths = [
  "cold",
  "warm",
  "trusted",
  "champion",
] as const;

export const discoveryInterviewSegments = [
  "athlete",
  "parent",
  "coach",
  "school",
  "club",
  "facility",
  "sponsor",
  "advisor",
  "investor",
] as const;

export const discoveryInterviewStatuses = [
  "scheduled",
  "completed",
  "cancelled",
  "no_show",
  "archived",
] as const;

export const partnerTypes = [
  "school",
  "club",
  "facility",
  "sponsor",
  "advisor",
  "investor",
  "community_org",
  "other",
] as const;

export const partnerPipelineStages = [
  "identified",
  "contacted",
  "meeting_scheduled",
  "discovery_completed",
  "proposal_sent",
  "pilot_committed",
  "loi_received",
  "active",
  "declined",
  "archived",
] as const;

export const partnerPriorities = ["low", "medium", "high", "critical"] as const;

export const pilotCommitmentTypes = [
  "founding_athlete_reservation",
  "school_pilot",
  "club_pilot",
  "facility_pilot",
  "sponsor_interest",
  "sponsor_loi",
  "advisor_commitment",
  "investor_interest",
  "other",
] as const;

export const pilotCommitmentStatuses = [
  "draft",
  "verbal",
  "written",
  "loi_received",
  "active",
  "completed",
  "cancelled",
  "archived",
] as const;

export const commitmentEvidenceTypes = [
  "none",
  "note",
  "email_copy",
  "uploaded_doc_reference",
  "signed_loi_reference",
  "offline_payment_note",
] as const;

export const outreachAudiences = [
  "parent",
  "athlete",
  "coach",
  "school",
  "club",
  "facility",
  "sponsor",
  "advisor",
  "investor",
] as const;

export const outreachDraftTypes = [
  "intro",
  "follow_up",
  "pilot_invite",
  "sponsor_pitch",
  "loi_request",
  "thank_you",
  "update",
] as const;

export const outreachChannels = [
  "email_stub",
  "sms_stub",
  "call_script",
  "dm_stub",
  "in_person_script",
] as const;

export const outreachDraftStatuses = ["draft", "approved", "archived"] as const;

export const gtmContactTypeEnum = pgEnum("gtm_contact_type", gtmContactTypes);
export const gtmContactStatusEnum = pgEnum("gtm_contact_status", gtmContactStatuses);
export const gtmRelationshipStrengthEnum = pgEnum(
  "gtm_relationship_strength",
  gtmRelationshipStrengths,
);
export const discoveryInterviewSegmentEnum = pgEnum(
  "discovery_interview_segment",
  discoveryInterviewSegments,
);
export const discoveryInterviewStatusEnum = pgEnum(
  "discovery_interview_status",
  discoveryInterviewStatuses,
);
export const partnerTypeEnum = pgEnum("partner_type", partnerTypes);
export const partnerPipelineStageEnum = pgEnum(
  "partner_pipeline_stage",
  partnerPipelineStages,
);
export const partnerPriorityEnum = pgEnum("partner_priority", partnerPriorities);
export const pilotCommitmentTypeEnum = pgEnum(
  "pilot_commitment_type",
  pilotCommitmentTypes,
);
export const pilotCommitmentStatusEnum = pgEnum(
  "pilot_commitment_status",
  pilotCommitmentStatuses,
);
export const commitmentEvidenceTypeEnum = pgEnum(
  "commitment_evidence_type",
  commitmentEvidenceTypes,
);
export const outreachAudienceEnum = pgEnum("outreach_audience", outreachAudiences);
export const outreachDraftTypeEnum = pgEnum("outreach_draft_type", outreachDraftTypes);
export const outreachChannelEnum = pgEnum("outreach_channel", outreachChannels);
export const outreachDraftStatusEnum = pgEnum(
  "outreach_draft_status",
  outreachDraftStatuses,
);

export const gtmContacts = pgTable(
  "gtm_contacts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    contactKey: text("contact_key").notNull().unique(),
    contactType: gtmContactTypeEnum("contact_type").notNull(),
    displayName: text("display_name").notNull(),
    organizationName: text("organization_name"),
    roleTitle: text("role_title"),
    email: text("email"),
    phone: text("phone"),
    location: text("location"),
    source: text("source"),
    status: gtmContactStatusEnum("status").notNull().default("new"),
    relationshipStrength: gtmRelationshipStrengthEnum("relationship_strength"),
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
    index("gtm_contacts_contact_key_idx").on(table.contactKey),
    index("gtm_contacts_contact_type_idx").on(table.contactType),
    index("gtm_contacts_status_idx").on(table.status),
    index("gtm_contacts_organization_name_idx").on(table.organizationName),
    index("gtm_contacts_created_at_idx").on(table.createdAt),
  ],
);

export const customerDiscoveryInterviews = pgTable(
  "customer_discovery_interviews",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    contactId: uuid("contact_id").references(() => gtmContacts.id),
    interviewKey: text("interview_key").notNull().unique(),
    segment: discoveryInterviewSegmentEnum("segment").notNull(),
    status: discoveryInterviewStatusEnum("status").notNull().default("scheduled"),
    interviewDate: date("interview_date"),
    painScore: integer("pain_score"),
    willingnessToPayScore: integer("willingness_to_pay_score"),
    urgencyScore: integer("urgency_score"),
    trustScore: integer("trust_score"),
    summary: text("summary"),
    keyPains: jsonb("key_pains").notNull().default([]),
    objections: jsonb("objections").notNull().default([]),
    requestedFeatures: jsonb("requested_features").notNull().default([]),
    quotedLanguage: text("quoted_language"),
    followUpNeeded: boolean("follow_up_needed").notNull().default(false),
    metadata: jsonb("metadata").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("customer_discovery_interviews_contact_id_idx").on(table.contactId),
    index("customer_discovery_interviews_interview_key_idx").on(table.interviewKey),
    index("customer_discovery_interviews_segment_idx").on(table.segment),
    index("customer_discovery_interviews_status_idx").on(table.status),
    index("customer_discovery_interviews_interview_date_idx").on(table.interviewDate),
    index("customer_discovery_interviews_created_at_idx").on(table.createdAt),
  ],
);

export const partnerPipelineRecords = pgTable(
  "partner_pipeline_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    partnerKey: text("partner_key").notNull().unique(),
    partnerType: partnerTypeEnum("partner_type").notNull(),
    name: text("name").notNull(),
    primaryContactId: uuid("primary_contact_id").references(() => gtmContacts.id),
    stage: partnerPipelineStageEnum("stage").notNull().default("identified"),
    priority: partnerPriorityEnum("priority").notNull().default("medium"),
    estimatedValueCents: integer("estimated_value_cents"),
    probability: integer("probability"),
    targetCloseDate: date("target_close_date"),
    notes: text("notes"),
    nextStep: text("next_step"),
    metadata: jsonb("metadata").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("partner_pipeline_records_partner_key_idx").on(table.partnerKey),
    index("partner_pipeline_records_partner_type_idx").on(table.partnerType),
    index("partner_pipeline_records_stage_idx").on(table.stage),
    index("partner_pipeline_records_priority_idx").on(table.priority),
    index("partner_pipeline_records_created_at_idx").on(table.createdAt),
  ],
);

export const pilotCommitments = pgTable(
  "pilot_commitments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    commitmentKey: text("commitment_key").notNull().unique(),
    commitmentType: pilotCommitmentTypeEnum("commitment_type").notNull(),
    contactId: uuid("contact_id").references(() => gtmContacts.id),
    partnerId: uuid("partner_id").references(() => partnerPipelineRecords.id),
    cohortId: uuid("cohort_id").references(() => pilotCohorts.id),
    athleteId: uuid("athlete_id").references(() => athletes.id),
    packageId: uuid("package_id").references(() => foundingAthletePackages.id),
    status: pilotCommitmentStatusEnum("status").notNull().default("draft"),
    amountCents: integer("amount_cents"),
    isRevenueConfirmed: boolean("is_revenue_confirmed").notNull().default(false),
    evidenceType: commitmentEvidenceTypeEnum("evidence_type")
      .notNull()
      .default("none"),
    evidenceSummary: text("evidence_summary"),
    startDate: date("start_date"),
    endDate: date("end_date"),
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
    index("pilot_commitments_commitment_key_idx").on(table.commitmentKey),
    index("pilot_commitments_commitment_type_idx").on(table.commitmentType),
    index("pilot_commitments_status_idx").on(table.status),
    index("pilot_commitments_contact_id_idx").on(table.contactId),
    index("pilot_commitments_partner_id_idx").on(table.partnerId),
    index("pilot_commitments_cohort_id_idx").on(table.cohortId),
    index("pilot_commitments_athlete_id_idx").on(table.athleteId),
    index("pilot_commitments_created_at_idx").on(table.createdAt),
  ],
);

export const outreachDrafts = pgTable(
  "outreach_drafts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    contactId: uuid("contact_id").references(() => gtmContacts.id),
    partnerId: uuid("partner_id").references(() => partnerPipelineRecords.id),
    audience: outreachAudienceEnum("audience").notNull(),
    draftType: outreachDraftTypeEnum("draft_type").notNull(),
    channel: outreachChannelEnum("channel").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    status: outreachDraftStatusEnum("status").notNull().default("draft"),
    metadata: jsonb("metadata").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("outreach_drafts_contact_id_idx").on(table.contactId),
    index("outreach_drafts_partner_id_idx").on(table.partnerId),
    index("outreach_drafts_audience_idx").on(table.audience),
    index("outreach_drafts_draft_type_idx").on(table.draftType),
    index("outreach_drafts_status_idx").on(table.status),
    index("outreach_drafts_created_at_idx").on(table.createdAt),
  ],
);

export const gtmProofMetrics = pgTable(
  "gtm_proof_metrics",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    metricKey: text("metric_key").notNull().unique(),
    metricDate: date("metric_date").notNull(),
    cohortId: uuid("cohort_id").references(() => pilotCohorts.id),
    interviewsCompletedCount: integer("interviews_completed_count")
      .notNull()
      .default(0),
    parentInterviewsCount: integer("parent_interviews_count").notNull().default(0),
    athleteInterviewsCount: integer("athlete_interviews_count")
      .notNull()
      .default(0),
    coachInterviewsCount: integer("coach_interviews_count").notNull().default(0),
    sponsorInterviewsCount: integer("sponsor_interviews_count")
      .notNull()
      .default(0),
    qualifiedContactsCount: integer("qualified_contacts_count")
      .notNull()
      .default(0),
    foundingReservationsCount: integer("founding_reservations_count")
      .notNull()
      .default(0),
    activePackagesCount: integer("active_packages_count").notNull().default(0),
    completedPassportsCount: integer("completed_passports_count")
      .notNull()
      .default(0),
    publishedPassportsCount: integer("published_passports_count")
      .notNull()
      .default(0),
    pilotCommitmentsCount: integer("pilot_commitments_count").notNull().default(0),
    sponsorPipelineCount: integer("sponsor_pipeline_count").notNull().default(0),
    sponsorLoiCount: integer("sponsor_loi_count").notNull().default(0),
    confirmedRevenueCents: integer("confirmed_revenue_cents").notNull().default(0),
    pipelineValueCents: integer("pipeline_value_cents").notNull().default(0),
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
    index("gtm_proof_metrics_metric_date_idx").on(table.metricDate),
    index("gtm_proof_metrics_cohort_id_idx").on(table.cohortId),
    index("gtm_proof_metrics_metric_key_idx").on(table.metricKey),
    index("gtm_proof_metrics_created_at_idx").on(table.createdAt),
  ],
);

export type GtmContactRow = typeof gtmContacts.$inferSelect;
export type CustomerDiscoveryInterviewRow =
  typeof customerDiscoveryInterviews.$inferSelect;
export type PartnerPipelineRecordRow = typeof partnerPipelineRecords.$inferSelect;
export type PilotCommitmentRow = typeof pilotCommitments.$inferSelect;
export type OutreachDraftRow = typeof outreachDrafts.$inferSelect;
export type GtmProofMetricsRow = typeof gtmProofMetrics.$inferSelect;
