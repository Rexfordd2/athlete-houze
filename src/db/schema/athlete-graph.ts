import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { athletes, guardians, users } from "./core";
import { actionPriorityEnum, approvalStatusEnum } from "./enums";
import { autopilotActions } from "./autopilot-actions";
import { performanceAssessments } from "./performance";
import {
  athleteAssessmentReports,
  passportProofCards,
} from "./passport";

/** Eight capability domains — not ecosystem DATA_FLOW_NODES */
export const athleteGraphDomains = [
  "physical_capacity",
  "movement_quality",
  "game_processing",
  "sport_skill_iq",
  "recovery_availability",
  "mindset_behavior",
  "academic_life_stability",
  "opportunity_identity",
] as const;

export const athleteDataVisibilities = [
  "athlete_private",
  "athlete_and_guardian",
  "support_team",
  "coach_relevant",
  "share_safe_passport",
  "operator_only",
] as const;

export const observationSources = [
  "athlete_self",
  "guardian",
  "coach",
  "trainer",
  "operator",
  "imported",
  "system_derived",
] as const;

export const observationValueTypes = [
  "number",
  "text",
  "boolean",
  "ordinal",
  "json",
] as const;

export const evidenceKinds = [
  "metric",
  "note",
  "media_ref",
  "assessment",
  "recruiting_citation",
  "engagement",
  "other",
] as const;

export const domainGoalStatuses = [
  "draft",
  "active",
  "paused",
  "achieved",
  "abandoned",
  "archived",
] as const;

export const domainBarrierStatuses = [
  "open",
  "mitigating",
  "resolved",
  "accepted",
  "archived",
] as const;

export const enrichmentRequestStatuses = [
  "requested",
  "reminded",
  "completed",
  "dismissed",
  "expired",
  "cancelled",
] as const;

export const stakeholderRoles = [
  "guardian",
  "coach",
  "trainer",
  "operator",
  "other",
] as const;

export const stakeholderLinkStatuses = [
  "invited",
  "active",
  "paused",
  "revoked",
] as const;

export const trendDirections = [
  "up",
  "flat",
  "down",
  "insufficient_data",
] as const;

export const trendWindows = ["7d", "28d", "90d", "season", "custom"] as const;

export const graphAuditActions = [
  "create",
  "update",
  "archive",
  "restore",
  "visibility_change",
  "read_sensitive",
  "enrichment_complete",
  "bind_action",
  "seed_import",
  "invite_issued",
  "invite_accepted",
  "invite_expired",
  "role_change",
  "operator_access",
] as const;

export const stakeholderInvitationStatuses = [
  "pending",
  "accepted",
  "expired",
  "revoked",
  "superseded",
] as const;

export const stakeholderDeliveryChannels = [
  "copy_link",
  "email",
  "operator_hand_off",
] as const;

export const stakeholderDeliveryStatuses = [
  "link_ready",
  "email_queued",
  "email_sent",
  "email_failed",
  "not_applicable",
] as const;

export const supportCheckInKinds = [
  "athlete_checkin",
  "parent_pulse",
  "coach_verification",
  "trainer_checkin",
  "operator_review",
] as const;

export const supportCheckInRequestStatuses = [
  "open",
  "completed",
  "dismissed",
  "expired",
] as const;

export const athleteGraphDomainEnum = pgEnum(
  "athlete_graph_domain",
  athleteGraphDomains,
);
export const athleteDataVisibilityEnum = pgEnum(
  "athlete_data_visibility",
  athleteDataVisibilities,
);
export const observationSourceEnum = pgEnum(
  "observation_source",
  observationSources,
);
export const observationValueTypeEnum = pgEnum(
  "observation_value_type",
  observationValueTypes,
);
export const evidenceKindEnum = pgEnum("evidence_kind", evidenceKinds);
export const domainGoalStatusEnum = pgEnum(
  "domain_goal_status",
  domainGoalStatuses,
);
export const domainBarrierStatusEnum = pgEnum(
  "domain_barrier_status",
  domainBarrierStatuses,
);
export const enrichmentRequestStatusEnum = pgEnum(
  "enrichment_request_status",
  enrichmentRequestStatuses,
);
export const stakeholderRoleEnum = pgEnum("stakeholder_role", stakeholderRoles);
export const stakeholderLinkStatusEnum = pgEnum(
  "stakeholder_link_status",
  stakeholderLinkStatuses,
);
export const trendDirectionEnum = pgEnum("trend_direction", trendDirections);
export const trendWindowEnum = pgEnum("trend_window", trendWindows);
export const graphAuditActionEnum = pgEnum(
  "graph_audit_action",
  graphAuditActions,
);
export const stakeholderInvitationStatusEnum = pgEnum(
  "stakeholder_invitation_status",
  stakeholderInvitationStatuses,
);
export const stakeholderDeliveryChannelEnum = pgEnum(
  "stakeholder_delivery_channel",
  stakeholderDeliveryChannels,
);
export const stakeholderDeliveryStatusEnum = pgEnum(
  "stakeholder_delivery_status",
  stakeholderDeliveryStatuses,
);
export const supportCheckInKindEnum = pgEnum(
  "support_check_in_kind",
  supportCheckInKinds,
);
export const supportCheckInRequestStatusEnum = pgEnum(
  "support_check_in_request_status",
  supportCheckInRequestStatuses,
);

export type AthleteGraphDomain = (typeof athleteGraphDomains)[number];
export type AthleteDataVisibility = (typeof athleteDataVisibilities)[number];
export type ObservationSource = (typeof observationSources)[number];
export type ObservationValueType = (typeof observationValueTypes)[number];
export type EvidenceKind = (typeof evidenceKinds)[number];
export type GraphAuditAction = (typeof graphAuditActions)[number];
export type StakeholderRole = (typeof stakeholderRoles)[number];
export type StakeholderLinkStatus = (typeof stakeholderLinkStatuses)[number];
export type StakeholderInvitationStatus =
  (typeof stakeholderInvitationStatuses)[number];
export type StakeholderDeliveryChannel =
  (typeof stakeholderDeliveryChannels)[number];
export type StakeholderDeliveryStatus =
  (typeof stakeholderDeliveryStatuses)[number];
export type SupportCheckInKind = (typeof supportCheckInKinds)[number];
export type SupportCheckInRequestStatus =
  (typeof supportCheckInRequestStatuses)[number];

export const athleteGraphAttributeDefinitions = pgTable(
  "athlete_graph_attribute_definitions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    domain: athleteGraphDomainEnum("domain").notNull(),
    attributeKey: text("attribute_key").notNull(),
    label: text("label").notNull(),
    description: text("description"),
    valueType: observationValueTypeEnum("value_type").notNull(),
    unit: text("unit"),
    ordinalLabels: jsonb("ordinal_labels").$type<string[] | null>(),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    defaultVisibility: athleteDataVisibilityEnum("default_visibility").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("athlete_graph_attr_defs_domain_key_unique").on(
      table.domain,
      table.attributeKey,
    ),
    index("athlete_graph_attr_defs_domain_active_sort_idx").on(
      table.domain,
      table.isActive,
      table.sortOrder,
    ),
  ],
);

export const athleteGraphEvidence = pgTable(
  "athlete_graph_evidence",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    domain: athleteGraphDomainEnum("domain"),
    visibility: athleteDataVisibilityEnum("visibility").notNull(),
    kind: evidenceKindEnum("kind").notNull(),
    title: text("title").notNull(),
    summary: text("summary"),
    uri: text("uri"),
    confidenceScore: real("confidence_score"),
    passportProofCardId: uuid("passport_proof_card_id").references(
      () => passportProofCards.id,
    ),
    sourceEntityType: text("source_entity_type"),
    sourceEntityId: text("source_entity_id"),
    approvalStatus: approvalStatusEnum("approval_status")
      .notNull()
      .default("draft"),
    recordedByUserId: uuid("recorded_by_user_id").references(() => users.id),
    recordedByLabel: text("recorded_by_label"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("athlete_graph_evidence_athlete_domain_created_idx").on(
      table.athleteId,
      table.domain,
      table.createdAt,
    ),
    index("athlete_graph_evidence_athlete_visibility_idx").on(
      table.athleteId,
      table.visibility,
    ),
    index("athlete_graph_evidence_passport_proof_card_idx").on(
      table.passportProofCardId,
    ),
    index("athlete_graph_evidence_source_entity_idx").on(
      table.sourceEntityType,
      table.sourceEntityId,
    ),
  ],
);

export const athleteObservations = pgTable(
  "athlete_observations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    attributeDefinitionId: uuid("attribute_definition_id")
      .notNull()
      .references(() => athleteGraphAttributeDefinitions.id),
    domain: athleteGraphDomainEnum("domain").notNull(),
    visibility: athleteDataVisibilityEnum("visibility").notNull(),
    source: observationSourceEnum("source").notNull(),
    sourceSystem: text("source_system"),
    valueNumber: real("value_number"),
    valueText: text("value_text"),
    valueBoolean: boolean("value_boolean"),
    valueOrdinal: integer("value_ordinal"),
    valueJson: jsonb("value_json").$type<Record<string, unknown> | null>(),
    unit: text("unit"),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    recordedByUserId: uuid("recorded_by_user_id").references(() => users.id),
    recordedByLabel: text("recorded_by_label"),
    evidenceId: uuid("evidence_id").references(() => athleteGraphEvidence.id),
    confidenceScore: real("confidence_score"),
    interpretation: text("interpretation"),
    recommendedAction: text("recommended_action"),
    actionOwner: text("action_owner"),
    actionOwnerUserId: uuid("action_owner_user_id").references(() => users.id),
    recommendedAutopilotActionId: uuid(
      "recommended_autopilot_action_id",
    ).references(() => autopilotActions.id),
    reviewAt: timestamp("review_at", { withTimezone: true }),
    notes: text("notes"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("athlete_observations_athlete_domain_observed_idx").on(
      table.athleteId,
      table.domain,
      table.observedAt,
    ),
    index("athlete_observations_athlete_visibility_idx").on(
      table.athleteId,
      table.visibility,
    ),
    index("athlete_observations_attr_observed_idx").on(
      table.attributeDefinitionId,
      table.observedAt,
    ),
    index("athlete_observations_active_attr_observed_idx")
      .on(table.athleteId, table.attributeDefinitionId, table.observedAt)
      .where(sql`${table.archivedAt} IS NULL`),
  ],
);

export const athleteDomainGoals = pgTable(
  "athlete_domain_goals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    domain: athleteGraphDomainEnum("domain").notNull(),
    visibility: athleteDataVisibilityEnum("visibility").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    status: domainGoalStatusEnum("status").notNull().default("draft"),
    targetSummary: text("target_summary"),
    targetAttributeDefinitionId: uuid(
      "target_attribute_definition_id",
    ).references(() => athleteGraphAttributeDefinitions.id),
    targetValueNumber: real("target_value_number"),
    dueAt: timestamp("due_at", { withTimezone: true }),
    priority: actionPriorityEnum("priority").notNull().default("medium"),
    createdByUserId: uuid("created_by_user_id").references(() => users.id),
    createdByLabel: text("created_by_label"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("athlete_domain_goals_athlete_domain_status_idx").on(
      table.athleteId,
      table.domain,
      table.status,
    ),
    index("athlete_domain_goals_athlete_visibility_idx").on(
      table.athleteId,
      table.visibility,
    ),
    index("athlete_domain_goals_athlete_due_idx").on(
      table.athleteId,
      table.dueAt,
    ),
  ],
);

/** Barriers are separate from GTM/pilot commitment evidence. */
export const athleteDomainBarriers = pgTable(
  "athlete_domain_barriers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    domain: athleteGraphDomainEnum("domain").notNull(),
    goalId: uuid("goal_id").references(() => athleteDomainGoals.id),
    visibility: athleteDataVisibilityEnum("visibility").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    status: domainBarrierStatusEnum("status").notNull().default("open"),
    mitigationNotes: text("mitigation_notes"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("athlete_domain_barriers_athlete_domain_status_idx").on(
      table.athleteId,
      table.domain,
      table.status,
    ),
    index("athlete_domain_barriers_goal_idx").on(table.goalId),
    index("athlete_domain_barriers_athlete_visibility_idx").on(
      table.athleteId,
      table.visibility,
    ),
  ],
);

export const athleteGraphActionBindings = pgTable(
  "athlete_graph_action_bindings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    autopilotActionId: uuid("autopilot_action_id")
      .notNull()
      .references(() => autopilotActions.id),
    domain: athleteGraphDomainEnum("domain").notNull(),
    goalId: uuid("goal_id").references(() => athleteDomainGoals.id),
    barrierId: uuid("barrier_id").references(() => athleteDomainBarriers.id),
    visibility: athleteDataVisibilityEnum("visibility").notNull(),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("athlete_graph_action_bindings_action_domain_unique").on(
      table.autopilotActionId,
      table.domain,
    ),
    index("athlete_graph_action_bindings_athlete_domain_idx").on(
      table.athleteId,
      table.domain,
    ),
    index("athlete_graph_action_bindings_goal_idx").on(table.goalId),
    index("athlete_graph_action_bindings_barrier_idx").on(table.barrierId),
  ],
);

export const athleteDomainAssessmentLinks = pgTable(
  "athlete_domain_assessment_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    domain: athleteGraphDomainEnum("domain").notNull(),
    visibility: athleteDataVisibilityEnum("visibility").notNull(),
    performanceAssessmentId: uuid("performance_assessment_id").references(
      () => performanceAssessments.id,
    ),
    assessmentReportId: uuid("assessment_report_id").references(
      () => athleteAssessmentReports.id,
    ),
    evidenceId: uuid("evidence_id").references(() => athleteGraphEvidence.id),
    label: text("label"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("athlete_domain_assessment_links_athlete_domain_idx").on(
      table.athleteId,
      table.domain,
    ),
    index("athlete_domain_assessment_links_perf_idx").on(
      table.performanceAssessmentId,
    ),
    index("athlete_domain_assessment_links_report_idx").on(
      table.assessmentReportId,
    ),
  ],
);

export const athleteDomainTrends = pgTable(
  "athlete_domain_trends",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    domain: athleteGraphDomainEnum("domain").notNull(),
    attributeDefinitionId: uuid("attribute_definition_id").references(
      () => athleteGraphAttributeDefinitions.id,
    ),
    attributeKey: text("attribute_key"),
    visibility: athleteDataVisibilityEnum("visibility").notNull(),
    window: trendWindowEnum("window").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    windowEnd: timestamp("window_end", { withTimezone: true }).notNull(),
    direction: trendDirectionEnum("direction").notNull(),
    scoreDelta: real("score_delta"),
    sampleCount: integer("sample_count").notNull().default(0),
    inputsJson: jsonb("inputs_json")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    computedAt: timestamp("computed_at", { withTimezone: true }).notNull(),
    computedByLabel: text("computed_by_label"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("athlete_domain_trends_athlete_domain_computed_idx").on(
      table.athleteId,
      table.domain,
      table.computedAt,
    ),
    index("athlete_domain_trends_attr_window_computed_idx").on(
      table.athleteId,
      table.attributeDefinitionId,
      table.window,
      table.computedAt,
    ),
  ],
);

export const athleteStakeholderLinks = pgTable(
  "athlete_stakeholder_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    userId: uuid("user_id").references(() => users.id),
    guardianId: uuid("guardian_id").references(() => guardians.id),
    role: stakeholderRoleEnum("role").notNull(),
    status: stakeholderLinkStatusEnum("status").notNull().default("invited"),
    displayLabel: text("display_label"),
    canReadScopes: jsonb("can_read_scopes")
      .$type<AthleteDataVisibility[]>()
      .notNull()
      .default([]),
    canWriteScopes: jsonb("can_write_scopes")
      .$type<AthleteDataVisibility[]>()
      .notNull()
      .default([]),
    authorizedDomains: jsonb("authorized_domains")
      .$type<AthleteGraphDomain[]>()
      .notNull()
      .default([]),
    invitedAt: timestamp("invited_at", { withTimezone: true }),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("athlete_stakeholder_links_active_user_role_unique")
      .on(table.athleteId, table.userId, table.role)
      .where(
        sql`${table.userId} IS NOT NULL AND ${table.status} IN ('invited', 'active', 'paused')`,
      ),
    index("athlete_stakeholder_links_athlete_status_idx").on(
      table.athleteId,
      table.status,
    ),
    index("athlete_stakeholder_links_user_status_idx").on(
      table.userId,
      table.status,
    ),
    index("athlete_stakeholder_links_guardian_idx").on(table.guardianId),
  ],
);

export const athleteStakeholderInvitations = pgTable(
  "athlete_stakeholder_invitations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    stakeholderLinkId: uuid("stakeholder_link_id")
      .notNull()
      .references(() => athleteStakeholderLinks.id),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    role: stakeholderRoleEnum("role").notNull(),
    tokenHash: text("token_hash").notNull(),
    tokenPrefix: text("token_prefix"),
    status: stakeholderInvitationStatusEnum("status")
      .notNull()
      .default("pending"),
    deliveryChannel: stakeholderDeliveryChannelEnum("delivery_channel")
      .notNull()
      .default("copy_link"),
    deliveryStatus: stakeholderDeliveryStatusEnum("delivery_status")
      .notNull()
      .default("link_ready"),
    deliveryDetail: text("delivery_detail"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    acceptedUserId: uuid("accepted_user_id").references(() => users.id),
    createdByUserId: uuid("created_by_user_id").references(() => users.id),
    createdByLabel: text("created_by_label"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("athlete_stakeholder_invitations_token_hash_unique").on(
      table.tokenHash,
    ),
    index("athlete_stakeholder_invitations_link_status_idx").on(
      table.stakeholderLinkId,
      table.status,
    ),
    index("athlete_stakeholder_invitations_athlete_status_expires_idx").on(
      table.athleteId,
      table.status,
      table.expiresAt,
    ),
  ],
);

export const athleteSupportCheckInRequests = pgTable(
  "athlete_support_check_in_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    stakeholderLinkId: uuid("stakeholder_link_id").references(
      () => athleteStakeholderLinks.id,
    ),
    kind: supportCheckInKindEnum("kind").notNull(),
    triggerKey: text("trigger_key").notNull(),
    status: supportCheckInRequestStatusEnum("status")
      .notNull()
      .default("open"),
    visibility: athleteDataVisibilityEnum("visibility").notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    completedCheckInId: uuid("completed_check_in_id"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("athlete_support_check_in_requests_athlete_status_idx").on(
      table.athleteId,
      table.status,
    ),
    index("athlete_support_check_in_requests_kind_status_idx").on(
      table.kind,
      table.status,
    ),
  ],
);

export const athleteSupportCheckIns = pgTable(
  "athlete_support_check_ins",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    stakeholderLinkId: uuid("stakeholder_link_id").references(
      () => athleteStakeholderLinks.id,
    ),
    requestId: uuid("request_id").references(
      () => athleteSupportCheckInRequests.id,
    ),
    kind: supportCheckInKindEnum("kind").notNull(),
    role: stakeholderRoleEnum("role"),
    visibility: athleteDataVisibilityEnum("visibility").notNull(),
    payload: jsonb("payload")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    actorUserId: uuid("actor_user_id").references(() => users.id),
    actorLabel: text("actor_label"),
    submittedAt: timestamp("submitted_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("athlete_support_check_ins_athlete_submitted_idx").on(
      table.athleteId,
      table.submittedAt,
    ),
    index("athlete_support_check_ins_kind_idx").on(table.kind),
    index("athlete_support_check_ins_visibility_idx").on(table.visibility),
  ],
);

export const athleteProfileEnrichmentRequests = pgTable(
  "athlete_profile_enrichment_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    domain: athleteGraphDomainEnum("domain").notNull(),
    attributeDefinitionId: uuid("attribute_definition_id").references(
      () => athleteGraphAttributeDefinitions.id,
    ),
    attributeKey: text("attribute_key"),
    visibility: athleteDataVisibilityEnum("visibility").notNull(),
    reason: text("reason").notNull(),
    status: enrichmentRequestStatusEnum("status")
      .notNull()
      .default("requested"),
    priority: actionPriorityEnum("priority").notNull().default("medium"),
    requestedByUserId: uuid("requested_by_user_id").references(() => users.id),
    requestedByLabel: text("requested_by_label"),
    dueAt: timestamp("due_at", { withTimezone: true }),
    completedObservationId: uuid("completed_observation_id").references(
      () => athleteObservations.id,
    ),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("athlete_profile_enrichment_athlete_status_due_idx").on(
      table.athleteId,
      table.status,
      table.dueAt,
    ),
    index("athlete_profile_enrichment_athlete_domain_idx").on(
      table.athleteId,
      table.domain,
    ),
    index("athlete_profile_enrichment_attr_idx").on(table.attributeDefinitionId),
  ],
);

export const athleteEngagementEvidence = pgTable(
  "athlete_engagement_evidence",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id")
      .notNull()
      .references(() => athletes.id),
    domain: athleteGraphDomainEnum("domain"),
    visibility: athleteDataVisibilityEnum("visibility").notNull(),
    stageKey: text("stage_key").notNull(),
    title: text("title").notNull(),
    summary: text("summary"),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
    evidenceId: uuid("evidence_id").references(() => athleteGraphEvidence.id),
    sourceEntityType: text("source_entity_type"),
    sourceEntityId: text("source_entity_id"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("athlete_engagement_evidence_athlete_stage_observed_idx").on(
      table.athleteId,
      table.stageKey,
      table.observedAt,
    ),
    index("athlete_engagement_evidence_athlete_visibility_idx").on(
      table.athleteId,
      table.visibility,
    ),
    index("athlete_engagement_evidence_evidence_idx").on(table.evidenceId),
  ],
);

export const athleteGraphAuditEvents = pgTable(
  "athlete_graph_audit_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id").references(() => athletes.id),
    actorUserId: uuid("actor_user_id").references(() => users.id),
    actorLabel: text("actor_label"),
    action: graphAuditActionEnum("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    visibilityBefore: athleteDataVisibilityEnum("visibility_before"),
    visibilityAfter: athleteDataVisibilityEnum("visibility_after"),
    summary: text("summary"),
    beforeJson: jsonb("before_json").$type<Record<string, unknown> | null>(),
    afterJson: jsonb("after_json").$type<Record<string, unknown> | null>(),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("athlete_graph_audit_events_athlete_created_idx").on(
      table.athleteId,
      table.createdAt,
    ),
    index("athlete_graph_audit_events_entity_idx").on(
      table.entityType,
      table.entityId,
    ),
    index("athlete_graph_audit_events_action_created_idx").on(
      table.action,
      table.createdAt,
    ),
  ],
);

export type AthleteObservationRow = typeof athleteObservations.$inferSelect;
export type AthleteGraphEvidenceRow = typeof athleteGraphEvidence.$inferSelect;
export type AthleteDomainBarrierRow = typeof athleteDomainBarriers.$inferSelect;
export type AthleteDomainTrendRow = typeof athleteDomainTrends.$inferSelect;
export type AthleteGraphAuditEventRow =
  typeof athleteGraphAuditEvents.$inferSelect;
export type AthleteGraphAttributeDefinitionRow =
  typeof athleteGraphAttributeDefinitions.$inferSelect;
