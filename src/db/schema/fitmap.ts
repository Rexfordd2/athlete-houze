import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { athletes, schools, users } from "./core";
import { recruitingBoardSessions } from "./recruiting-board";

/**
 * Athlete keep / compare / drop notes on an existing board target.
 * Planning labels only — not a fit_score table and not engine ranking.
 */
export const recruitingFitmapDecisions = pgTable(
  "recruiting_fitmap_decisions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    recruitingSessionId: uuid("recruiting_session_id")
      .notNull()
      .references(() => recruitingBoardSessions.id, { onDelete: "cascade" }),
    targetId: text("target_id").notNull(),
    organizationName: text("organization_name").notNull().default(""),
    organizationId: text("organization_id"),
    decision: text("decision").notNull(),
    explanation: text("explanation").notNull().default(""),
    sourceUrl: text("source_url"),
    decidedByUserId: text("decided_by_user_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("recruiting_fitmap_decisions_session_target_uidx").on(
      table.recruitingSessionId,
      table.targetId,
    ),
    index("recruiting_fitmap_decisions_session_idx").on(table.recruitingSessionId),
  ],
);

/**
 * Versioned institution/program research profile.
 * Reuses schools.id and engine organization_id — does not create a second orgs table.
 */
export const recruitingFitmapProgramProfiles = pgTable(
  "recruiting_fitmap_program_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    schoolId: uuid("school_id").references(() => schools.id, { onDelete: "set null" }),
    organizationId: text("organization_id"),
    sport: text("sport").notNull().default("football"),
    division: text("division"),
    conference: text("conference"),
    officialAthleticsUrl: text("official_athletics_url"),
    officialRosterUrl: text("official_roster_url"),
    officialStaffUrl: text("official_staff_url"),
    ncaaIdentifier: text("ncaa_identifier"),
    ipedsIdentifier: text("ipeds_identifier"),
    version: integer("version").notNull().default(1),
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
    verificationStatus: text("verification_status").notNull().default("unverified"),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("recruiting_fitmap_program_org_sport_version_uidx")
      .on(table.organizationId, table.sport, table.version)
      .where(sql`${table.organizationId} IS NOT NULL`),
    uniqueIndex("recruiting_fitmap_program_school_sport_version_uidx")
      .on(table.schoolId, table.sport, table.version)
      .where(sql`${table.schoolId} IS NOT NULL`),
    index("recruiting_fitmap_program_org_idx").on(table.organizationId),
    index("recruiting_fitmap_program_school_idx").on(table.schoolId),
  ],
);

export const recruitingFitmapProgramSeasons = pgTable(
  "recruiting_fitmap_program_seasons",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    programProfileId: uuid("program_profile_id")
      .notNull()
      .references(() => recruitingFitmapProgramProfiles.id, { onDelete: "cascade" }),
    season: text("season").notNull(),
    record: text("record"),
    postseasonResult: text("postseason_result"),
    conferenceOrDivisionChange: text("conference_or_division_change"),
    championships: text("championships"),
    sourceIdsJson: jsonb("source_ids_json").$type<string[]>().notNull().default([]),
    verificationStatus: text("verification_status").notNull().default("unverified"),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("recruiting_fitmap_program_seasons_profile_season_uidx").on(
      table.programProfileId,
      table.season,
    ),
    index("recruiting_fitmap_program_seasons_profile_idx").on(table.programProfileId),
  ],
);

export const recruitingFitmapStaffTenures = pgTable(
  "recruiting_fitmap_staff_tenures",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    programProfileId: uuid("program_profile_id")
      .notNull()
      .references(() => recruitingFitmapProgramProfiles.id, { onDelete: "cascade" }),
    personIdentity: text("person_identity").notNull(),
    role: text("role").notNull(),
    positionGroup: text("position_group"),
    startedOn: timestamp("started_on", { withTimezone: true }),
    endedOn: timestamp("ended_on", { withTimezone: true }),
    priorStopsJson: jsonb("prior_stops_json").$type<string[]>().notNull().default([]),
    isActive: boolean("is_active").notNull().default(true),
    officialSourceUrl: text("official_source_url"),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    verificationStatus: text("verification_status").notNull().default("unverified"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("recruiting_fitmap_staff_profile_idx").on(table.programProfileId),
    index("recruiting_fitmap_staff_active_idx").on(table.programProfileId, table.isActive),
  ],
);

export const recruitingFitmapSystemEvidence = pgTable(
  "recruiting_fitmap_system_evidence",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    programProfileId: uuid("program_profile_id")
      .notNull()
      .references(() => recruitingFitmapProgramProfiles.id, { onDelete: "cascade" }),
    sport: text("sport").notNull().default("football"),
    season: text("season"),
    phaseCategory: text("phase_category").notNull(),
    schemeTagsJson: jsonb("scheme_tags_json").$type<string[]>().notNull().default([]),
    formationPersonnelTagsJson: jsonb("formation_personnel_tags_json")
      .$type<string[]>()
      .notNull()
      .default([]),
    tempoUsageNotes: text("tempo_usage_notes"),
    evidenceClass: text("evidence_class").notNull(),
    sourceIdsJson: jsonb("source_ids_json").$type<string[]>().notNull().default([]),
    confidence: text("confidence").notNull().default("none"),
    authorUserId: uuid("author_user_id").references(() => users.id, { onDelete: "set null" }),
    reviewerUserId: uuid("reviewer_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("recruiting_fitmap_system_profile_idx").on(table.programProfileId),
    index("recruiting_fitmap_system_class_idx").on(table.evidenceClass),
  ],
);

/**
 * Versioned athlete/family FitMap preferences.
 * athlete_id reuses athletes; session_id covers board-scoped prefs before a UUID athlete exists.
 */
export const recruitingFitmapPreferenceSets = pgTable(
  "recruiting_fitmap_preference_sets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id").references(() => athletes.id, { onDelete: "cascade" }),
    recruitingSessionId: uuid("recruiting_session_id").references(
      () => recruitingBoardSessions.id,
      { onDelete: "cascade" },
    ),
    academicPrioritiesJson: jsonb("academic_priorities_json")
      .$type<string[]>()
      .notNull()
      .default([]),
    sportPositionPrioritiesJson: jsonb("sport_position_priorities_json")
      .$type<string[]>()
      .notNull()
      .default([]),
    geographyJson: jsonb("geography_json").$type<string[]>().notNull().default([]),
    distanceFromHomeJson: jsonb("distance_from_home_json")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    climate: text("climate"),
    campusSize: text("campus_size"),
    cityType: text("city_type"),
    costBoundariesJson: jsonb("cost_boundaries_json")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    faithCulturePreferencesJson: jsonb("faith_culture_preferences_json")
      .$type<string[]>()
      .notNull()
      .default([]),
    playingTimeDevelopmentJson: jsonb("playing_time_development_json")
      .$type<string[]>()
      .notNull()
      .default([]),
    intendedMajorsJson: jsonb("intended_majors_json").$type<string[]>().notNull().default([]),
    hardConstraintsJson: jsonb("hard_constraints_json")
      .$type<Array<Record<string, unknown>>>()
      .notNull()
      .default([]),
    guardianApprovalState: text("guardian_approval_state").notNull().default("not_required"),
    version: integer("version").notNull().default(1),
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
    visibility: text("visibility").notNull().default("athlete_and_guardian"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("recruiting_fitmap_prefs_athlete_idx").on(table.athleteId),
    index("recruiting_fitmap_prefs_session_idx").on(table.recruitingSessionId),
  ],
);

export const recruitingFitmapShortlistEntries = pgTable(
  "recruiting_fitmap_shortlist_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    recruitingSessionId: uuid("recruiting_session_id")
      .notNull()
      .references(() => recruitingBoardSessions.id, { onDelete: "cascade" }),
    targetId: text("target_id").notNull(),
    programProfileId: uuid("program_profile_id").references(
      () => recruitingFitmapProgramProfiles.id,
      { onDelete: "set null" },
    ),
    athleteId: uuid("athlete_id").references(() => athletes.id, { onDelete: "cascade" }),
    stage: text("stage").notNull().default("researching"),
    familyNotes: text("family_notes").notNull().default(""),
    visibility: text("visibility").notNull().default("athlete_and_guardian"),
    closedReason: text("closed_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("recruiting_fitmap_shortlist_session_target_uidx").on(
      table.recruitingSessionId,
      table.targetId,
    ),
    index("recruiting_fitmap_shortlist_session_idx").on(table.recruitingSessionId),
    index("recruiting_fitmap_shortlist_stage_idx").on(table.stage),
  ],
);

/**
 * Immutable factor-level evaluation snapshot. No aggregate score column.
 */
export const recruitingFitmapEvaluationSnapshots = pgTable(
  "recruiting_fitmap_evaluation_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    recruitingSessionId: uuid("recruiting_session_id").references(
      () => recruitingBoardSessions.id,
      { onDelete: "cascade" },
    ),
    athleteId: uuid("athlete_id").references(() => athletes.id, { onDelete: "cascade" }),
    targetId: text("target_id"),
    programProfileId: uuid("program_profile_id").references(
      () => recruitingFitmapProgramProfiles.id,
      { onDelete: "set null" },
    ),
    preferenceSetId: uuid("preference_set_id").references(
      () => recruitingFitmapPreferenceSets.id,
      { onDelete: "set null" },
    ),
    contractVersion: text("contract_version").notNull(),
    factorsJson: jsonb("factors_json")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    generatedAt: timestamp("generated_at", { withTimezone: true }).defaultNow().notNull(),
    staleAt: timestamp("stale_at", { withTimezone: true }).notNull(),
    visibility: text("visibility").notNull().default("athlete_and_guardian"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("recruiting_fitmap_eval_session_idx").on(table.recruitingSessionId),
    index("recruiting_fitmap_eval_athlete_idx").on(table.athleteId),
    index("recruiting_fitmap_eval_target_idx").on(
      table.recruitingSessionId,
      table.targetId,
    ),
  ],
);

/**
 * Provenance record for every stored FitMap research fact.
 * Provider + official URL + dates are required. No scrape body is stored.
 */
export const recruitingFitmapResearchSources = pgTable(
  "recruiting_fitmap_research_sources",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    programProfileId: uuid("program_profile_id").references(
      () => recruitingFitmapProgramProfiles.id,
      { onDelete: "cascade" },
    ),
    provider: text("provider").notNull(),
    sourceUrl: text("source_url").notNull(),
    sourceTitle: text("source_title").notNull(),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
    dataYear: text("data_year"),
    applicableSeason: text("applicable_season"),
    evidenceClass: text("evidence_class").notNull(),
    confidence: text("confidence").notNull().default("none"),
    reviewerUserId: uuid("reviewer_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    reviewerLabel: text("reviewer_label"),
    staleAt: timestamp("stale_at", { withTimezone: true }),
    recheckAfter: timestamp("recheck_after", { withTimezone: true }),
    reviewStatus: text("review_status").notNull().default("pending"),
    idempotencyKey: text("idempotency_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("recruiting_fitmap_research_sources_idempotency_uidx").on(
      table.idempotencyKey,
    ),
    index("recruiting_fitmap_research_sources_program_idx").on(table.programProfileId),
    index("recruiting_fitmap_research_sources_provider_idx").on(table.provider),
    index("recruiting_fitmap_research_sources_status_idx").on(table.reviewStatus),
  ],
);

export const recruitingFitmapResearchFacts = pgTable(
  "recruiting_fitmap_research_facts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => recruitingFitmapResearchSources.id, { onDelete: "cascade" }),
    programProfileId: uuid("program_profile_id").references(
      () => recruitingFitmapProgramProfiles.id,
      { onDelete: "cascade" },
    ),
    factKind: text("fact_kind").notNull(),
    factKey: text("fact_key").notNull(),
    factValueJson: jsonb("fact_value_json").$type<unknown>().notNull(),
    reviewStatus: text("review_status").notNull().default("pending"),
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("recruiting_fitmap_research_facts_source_key_uidx").on(
      table.sourceId,
      table.factKind,
      table.factKey,
    ),
    index("recruiting_fitmap_research_facts_program_kind_idx").on(
      table.programProfileId,
      table.factKind,
      table.factKey,
    ),
    index("recruiting_fitmap_research_facts_status_idx").on(table.reviewStatus),
  ],
);

export const recruitingFitmapStaffChangeEvents = pgTable(
  "recruiting_fitmap_staff_change_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    programProfileId: uuid("program_profile_id")
      .notNull()
      .references(() => recruitingFitmapProgramProfiles.id, { onDelete: "cascade" }),
    staffTenureId: uuid("staff_tenure_id").references(
      () => recruitingFitmapStaffTenures.id,
      { onDelete: "set null" },
    ),
    sourceId: uuid("source_id").references(() => recruitingFitmapResearchSources.id, {
      onDelete: "set null",
    }),
    changeKind: text("change_kind").notNull(),
    personIdentity: text("person_identity").notNull(),
    role: text("role").notNull(),
    positionGroup: text("position_group"),
    effectiveOn: timestamp("effective_on", { withTimezone: true }),
    alertMessage: text("alert_message").notNull().default(""),
    reviewStatus: text("review_status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("recruiting_fitmap_staff_events_program_idx").on(table.programProfileId),
    index("recruiting_fitmap_staff_events_kind_idx").on(table.changeKind),
  ],
);

export const recruitingFitmapVerificationQueue = pgTable(
  "recruiting_fitmap_verification_queue",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    programProfileId: uuid("program_profile_id").references(
      () => recruitingFitmapProgramProfiles.id,
      { onDelete: "cascade" },
    ),
    queueKind: text("queue_kind").notNull(),
    title: text("title").notNull(),
    detail: text("detail").notNull().default(""),
    status: text("status").notNull().default("open"),
    relatedSourceId: uuid("related_source_id").references(
      () => recruitingFitmapResearchSources.id,
      { onDelete: "set null" },
    ),
    relatedFactId: uuid("related_fact_id").references(
      () => recruitingFitmapResearchFacts.id,
      { onDelete: "set null" },
    ),
    relatedEventId: uuid("related_event_id").references(
      () => recruitingFitmapStaffChangeEvents.id,
      { onDelete: "set null" },
    ),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("recruiting_fitmap_verification_queue_status_idx").on(table.status),
    index("recruiting_fitmap_verification_queue_program_idx").on(table.programProfileId),
    index("recruiting_fitmap_verification_queue_kind_idx").on(table.queueKind),
  ],
);

/**
 * Family Decision Center workspace. JSON document per session + target.
 * Private athlete/guardian notes are filtered in the API — never public.
 */
export const recruitingFitmapFamilyWorkspaces = pgTable(
  "recruiting_fitmap_family_workspaces",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    recruitingSessionId: uuid("recruiting_session_id")
      .notNull()
      .references(() => recruitingBoardSessions.id, { onDelete: "cascade" }),
    targetId: text("target_id").notNull(),
    workspaceJson: jsonb("workspace_json")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("recruiting_fitmap_family_session_target_uidx").on(
      table.recruitingSessionId,
      table.targetId,
    ),
    index("recruiting_fitmap_family_session_idx").on(table.recruitingSessionId),
  ],
);
