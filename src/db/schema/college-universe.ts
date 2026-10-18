import {
  boolean,
  doublePrecision,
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
import { athletes, schools } from "./core";

/**
 * Canonical U.S. postsecondary institution universe.
 * Optional schools.id link is a compatibility adapter — not a second org table.
 */
export const collegeUniverseInstitutions = pgTable(
  "college_universe_institutions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    publicKey: text("public_key").notNull(),
    ipedsUnitid: text("ipeds_unitid"),
    scorecardId: text("scorecard_id"),
    opeid: text("opeid"),
    federalSchoolCode: text("federal_school_code"),
    officialName: text("official_name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    institutionType: text("institution_type"),
    ownershipControl: text("ownership_control"),
    degreeLevelsJson: jsonb("degree_levels_json").$type<string[]>().notNull().default([]),
    accreditationStatus: text("accreditation_status"),
    city: text("city"),
    state: text("state"),
    zipCode: text("zip_code"),
    country: text("country").notNull().default("US"),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    officialWebsite: text("official_website"),
    admissionsUrl: text("admissions_url"),
    financialAidUrl: text("financial_aid_url"),
    academicProgramUrl: text("academic_program_url"),
    institutionStatus: text("institution_status").notNull().default("current"),
    studentPopulation: integer("student_population"),
    campusEnvironment: text("campus_environment"),
    predominantDegree: text("predominant_degree"),
    avgNetPrice: integer("avg_net_price"),
    completionRate: doublePrecision("completion_rate"),
    retentionRate: doublePrecision("retention_rate"),
    intendedMajorsJson: jsonb("intended_majors_json").$type<string[]>().notNull().default([]),
    legacySchoolId: uuid("legacy_school_id").references(() => schools.id, {
      onDelete: "set null",
    }),
    isPublished: boolean("is_published").notNull().default(true),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("college_universe_institutions_public_key_uidx").on(table.publicKey),
    uniqueIndex("college_universe_institutions_ipeds_uidx")
      .on(table.ipedsUnitid)
      .where(sql`${table.ipedsUnitid} IS NOT NULL`),
    uniqueIndex("college_universe_institutions_scorecard_uidx")
      .on(table.scorecardId)
      .where(sql`${table.scorecardId} IS NOT NULL`),
    index("college_universe_institutions_opeid_idx").on(table.opeid),
    index("college_universe_institutions_name_idx").on(table.normalizedName),
    index("college_universe_institutions_state_idx").on(table.state),
    index("college_universe_institutions_status_idx").on(table.institutionStatus),
    index("college_universe_institutions_country_idx").on(table.country),
  ],
);

export const collegeUniverseCampuses = pgTable(
  "college_universe_campuses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => collegeUniverseInstitutions.id, { onDelete: "cascade" }),
    campusName: text("campus_name").notNull(),
    campusKind: text("campus_kind").notNull().default("main"),
    city: text("city"),
    state: text("state"),
    country: text("country").notNull().default("US"),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    source: text("source").notNull(),
    campusStatus: text("campus_status").notNull().default("current"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("college_universe_campuses_institution_idx").on(table.institutionId),
    uniqueIndex("college_universe_campuses_inst_name_uidx").on(
      table.institutionId,
      table.campusName,
    ),
  ],
);

export const collegeUniverseAliases = pgTable(
  "college_universe_aliases",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => collegeUniverseInstitutions.id, { onDelete: "cascade" }),
    alias: text("alias").notNull(),
    normalizedAlias: text("normalized_alias").notNull(),
    aliasKind: text("alias_kind").notNull().default("common_name"),
    reviewed: boolean("reviewed").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("college_universe_aliases_inst_alias_uidx").on(
      table.institutionId,
      table.normalizedAlias,
    ),
    index("college_universe_aliases_normalized_idx").on(table.normalizedAlias),
  ],
);

export const collegeUniverseMemberships = pgTable(
  "college_universe_memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => collegeUniverseInstitutions.id, { onDelete: "cascade" }),
    governingBody: text("governing_body").notNull(),
    division: text("division"),
    subdivision: text("subdivision"),
    conference: text("conference"),
    membershipStatus: text("membership_status").notNull().default("active"),
    provisionalOrReclassifying: boolean("provisional_or_reclassifying")
      .notNull()
      .default(false),
    effectiveStart: text("effective_start"),
    effectiveEnd: text("effective_end"),
    source: text("source").notNull(),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("college_universe_memberships_institution_idx").on(table.institutionId),
    index("college_universe_memberships_body_idx").on(table.governingBody),
    uniqueIndex("college_universe_memberships_inst_body_div_uidx").on(
      table.institutionId,
      table.governingBody,
      table.division,
      table.membershipStatus,
    ),
  ],
);

export const collegeUniverseAthleticPrograms = pgTable(
  "college_universe_athletic_programs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    publicKey: text("public_key").notNull(),
    programName: text("program_name").notNull(),
    normalizedProgramName: text("normalized_program_name").notNull(),
    sourceProvider: text("source_provider"),
    sourceProgramKey: text("source_program_key"),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => collegeUniverseInstitutions.id, { onDelete: "cascade" }),
    sport: text("sport").notNull().default("football"),
    genderCategory: text("gender_category").notNull().default("men"),
    designation: text("designation").notNull().default("varsity"),
    governingBody: text("governing_body").notNull(),
    division: text("division"),
    subdivision: text("subdivision"),
    conference: text("conference"),
    programStatus: text("program_status").notNull().default("active"),
    announcedStartSeason: text("announced_start_season"),
    lastCompetitionSeason: text("last_competition_season"),
    officialAthleticsUrl: text("official_athletics_url"),
    sportPageUrl: text("sport_page_url"),
    staffPageUrl: text("staff_page_url"),
    rosterPageUrl: text("roster_page_url"),
    schedulePageUrl: text("schedule_page_url"),
    recruitingQuestionnaireUrl: text("recruiting_questionnaire_url"),
    verificationStatus: text("verification_status").notNull().default("unverified"),
    isPublished: boolean("is_published").notNull().default(true),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("college_universe_programs_public_key_uidx").on(table.publicKey),
    uniqueIndex("college_universe_programs_source_identity_uidx")
      .on(table.sourceProvider, table.sourceProgramKey)
      .where(sql`${table.sourceProvider} IS NOT NULL AND ${table.sourceProgramKey} IS NOT NULL`),
    index("college_universe_programs_inst_sport_idx").on(
      table.institutionId,
      table.sport,
      table.genderCategory,
      table.designation,
    ),
    index("college_universe_programs_name_idx").on(table.normalizedProgramName),
    index("college_universe_programs_sport_idx").on(table.sport, table.programStatus),
    index("college_universe_programs_body_idx").on(table.governingBody),
    index("college_universe_programs_division_idx").on(table.division),
    index("college_universe_programs_conference_idx").on(table.conference),
    index("college_universe_programs_status_idx").on(table.programStatus),
    index("college_universe_programs_verified_idx").on(table.lastVerifiedAt),
  ],
);

export const collegeUniverseAthleticProgramSources = pgTable(
  "college_universe_athletic_program_sources",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleticProgramId: uuid("athletic_program_id")
      .notNull()
      .references(() => collegeUniverseAthleticPrograms.id, { onDelete: "cascade" }),
    sourceProvider: text("source_provider").notNull(),
    sourceProgramKey: text("source_program_key").notNull(),
    sourceUrl: text("source_url"),
    datasetVersion: text("dataset_version"),
    applicableSeason: text("applicable_season"),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    evidenceClass: text("evidence_class").notNull().default("official_bulk"),
    confidence: text("confidence").notNull().default("medium"),
    sourceStatus: text("source_status").notNull().default("active"),
    metadataJson: jsonb("metadata_json").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("college_universe_program_sources_identity_uidx").on(
      table.sourceProvider,
      table.sourceProgramKey,
    ),
    index("college_universe_program_sources_program_idx").on(table.athleticProgramId),
    index("college_universe_program_sources_provider_version_idx").on(
      table.sourceProvider,
      table.datasetVersion,
    ),
    index("college_universe_program_sources_provider_season_idx").on(
      table.sourceProvider,
      table.applicableSeason,
    ),
  ],
);

export const collegeUniverseProgramSeasons = pgTable(
  "college_universe_program_seasons",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    programId: uuid("program_id")
      .notNull()
      .references(() => collegeUniverseAthleticPrograms.id, { onDelete: "cascade" }),
    season: text("season").notNull(),
    activeThatSeason: boolean("active_that_season").notNull().default(true),
    division: text("division"),
    conference: text("conference"),
    headCoach: text("head_coach"),
    scheduleStatus: text("schedule_status"),
    rosterStatus: text("roster_status"),
    competitionRecord: text("competition_record"),
    source: text("source").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("college_universe_program_seasons_program_season_uidx").on(
      table.programId,
      table.season,
    ),
    index("college_universe_program_seasons_program_idx").on(table.programId),
  ],
);

export const collegeUniverseSourceFacts = pgTable(
  "college_universe_source_facts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    institutionId: uuid("institution_id").references(
      () => collegeUniverseInstitutions.id,
      { onDelete: "cascade" },
    ),
    programId: uuid("program_id").references(() => collegeUniverseAthleticPrograms.id, {
      onDelete: "cascade",
    }),
    provider: text("provider").notNull(),
    sourceUrl: text("source_url").notNull(),
    sourceTitle: text("source_title").notNull(),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
    applicableDataYear: text("applicable_data_year"),
    applicableSeason: text("applicable_season"),
    effectiveDate: text("effective_date"),
    confidence: text("confidence").notNull().default("medium"),
    reviewStatus: text("review_status").notNull().default("pending"),
    staleAt: timestamp("stale_at", { withTimezone: true }),
    ingestionJobId: uuid("ingestion_job_id"),
    factKind: text("fact_kind").notNull(),
    factKey: text("fact_key").notNull(),
    factValueJson: jsonb("fact_value_json").$type<unknown>().notNull(),
    correctionOfFactId: uuid("correction_of_fact_id"),
    idempotencyKey: text("idempotency_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("college_universe_source_facts_idempotency_uidx").on(table.idempotencyKey),
    index("college_universe_source_facts_institution_idx").on(table.institutionId),
    index("college_universe_source_facts_program_idx").on(table.programId),
    index("college_universe_source_facts_provider_idx").on(table.provider),
  ],
);

export const collegeUniverseReconciliationExceptions = pgTable(
  "college_universe_reconciliation_exceptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    exceptionKind: text("exception_kind").notNull(),
    title: text("title").notNull(),
    detail: text("detail").notNull().default(""),
    provider: text("provider"),
    sourceUrl: text("source_url"),
    institutionId: uuid("institution_id").references(
      () => collegeUniverseInstitutions.id,
      { onDelete: "set null" },
    ),
    programId: uuid("program_id").references(() => collegeUniverseAthleticPrograms.id, {
      onDelete: "set null",
    }),
    payloadJson: jsonb("payload_json").$type<Record<string, unknown>>().notNull().default({}),
    status: text("status").notNull().default("open"),
    ingestionJobId: uuid("ingestion_job_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("college_universe_exceptions_status_idx").on(table.status),
    index("college_universe_exceptions_kind_idx").on(table.exceptionKind),
  ],
);

export const collegeUniverseImportJobs = pgTable(
  "college_universe_import_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: text("provider").notNull(),
    sourceVersion: text("source_version").notNull(),
    status: text("status").notNull().default("queued"),
    dryRun: boolean("dry_run").notNull().default(false),
    cursorJson: jsonb("cursor_json").$type<Record<string, unknown>>().notNull().default({}),
    summaryJson: jsonb("summary_json").$type<Record<string, unknown>>().notNull().default({}),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("college_universe_import_jobs_provider_idx").on(table.provider, table.status)],
);

export const collegeUniverseImportSnapshots = pgTable(
  "college_universe_import_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => collegeUniverseImportJobs.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    pageToken: text("page_token").notNull(),
    payloadJson: jsonb("payload_json").$type<unknown>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("college_universe_snapshots_job_page_uidx").on(table.jobId, table.pageToken),
    index("college_universe_snapshots_provider_idx").on(table.provider),
  ],
);

export const collegeUniverseResearchSaves = pgTable(
  "college_universe_research_saves",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerSubject: text("owner_subject").notNull(),
    athleteId: uuid("athlete_id").references(() => athletes.id, { onDelete: "cascade" }),
    institutionPublicKey: text("institution_public_key").notNull(),
    listKind: text("list_kind").notNull().default("research"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("college_universe_research_saves_athlete_inst_uidx")
      .on(table.athleteId, table.institutionPublicKey, table.listKind)
      .where(sql`${table.athleteId} IS NOT NULL`),
    uniqueIndex("college_universe_research_saves_legacy_owner_inst_uidx")
      .on(table.ownerSubject, table.institutionPublicKey, table.listKind)
      .where(sql`${table.athleteId} IS NULL`),
    index("college_universe_research_saves_owner_idx").on(table.ownerSubject),
    index("college_universe_research_saves_athlete_idx").on(table.athleteId),
  ],
);

export const collegeUniverseVerificationRequests = pgTable(
  "college_universe_verification_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerSubject: text("owner_subject").notNull(),
    athleteId: uuid("athlete_id").references(() => athletes.id, { onDelete: "cascade" }),
    institutionPublicKey: text("institution_public_key").notNull(),
    detail: text("detail").notNull().default(""),
    status: text("status").notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("college_universe_verification_athlete_open_uidx")
      .on(table.athleteId, table.institutionPublicKey)
      .where(sql`${table.athleteId} IS NOT NULL AND ${table.status} = 'open'`),
    uniqueIndex("college_universe_verification_legacy_open_uidx")
      .on(table.ownerSubject, table.institutionPublicKey)
      .where(sql`${table.athleteId} IS NULL AND ${table.status} = 'open'`),
    index("college_universe_verification_requests_owner_idx").on(table.ownerSubject),
    index("college_universe_verification_requests_status_idx").on(table.status),
    index("college_universe_verification_requests_athlete_idx").on(table.athleteId),
  ],
);

export const collegeUniverseCoverageManifests = pgTable(
  "college_universe_coverage_manifests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: text("provider").notNull(),
    datasetName: text("dataset_name").notNull(),
    releaseVersion: text("release_version").notNull(),
    sourceUrl: text("source_url").notNull(),
    sourceRole: text("source_role").notNull(),
    checksum: text("checksum"),
    importedRowCount: integer("imported_row_count").notNull().default(0),
    canonicalMatches: integer("canonical_matches").notNull().default(0),
    createdRecords: integer("created_records").notNull().default(0),
    updatedRecords: integer("updated_records").notNull().default(0),
    unchangedRecords: integer("unchanged_records").notNull().default(0),
    rejectedRecords: integer("rejected_records").notNull().default(0),
    unresolvedRecords: integer("unresolved_records").notNull().default(0),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    importerVersion: text("importer_version").notNull(),
    status: text("status").notNull().default("queued"),
    summaryJson: jsonb("summary_json").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("college_universe_coverage_manifests_provider_dataset_uidx").on(
      table.provider,
      table.datasetName,
      table.releaseVersion,
    ),
    index("college_universe_coverage_manifests_role_idx").on(table.sourceRole),
    index("college_universe_coverage_manifests_status_idx").on(table.status),
  ],
);

export const collegeUniverseSourceTotals = pgTable(
  "college_universe_source_totals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: text("provider").notNull(),
    datasetName: text("dataset_name").notNull(),
    releaseVersion: text("release_version").notNull(),
    sourceUrl: text("source_url").notNull(),
    metric: text("metric").notNull(),
    expectedCount: integer("expected_count"),
    importedCount: integer("imported_count").notNull().default(0),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }),
    status: text("status").notNull().default("blocked"),
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("college_universe_source_totals_provider_metric_uidx").on(
      table.provider,
      table.datasetName,
      table.releaseVersion,
      table.metric,
    ),
  ],
);
