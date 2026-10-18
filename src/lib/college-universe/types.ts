export const COLLEGE_UNIVERSE_COUNTRY_DEFAULT = "US";

export const COLLEGE_UNIVERSE_PROVIDERS = [
  "ipeds",
  "college_scorecard",
  "eada",
  "dapip",
  "federal_student_aid",
  "ncaa",
  "naia",
  "njcaa",
  "cccaa",
  "reviewed_official_sample",
  "legacy_public_registry",
] as const;

export type CollegeUniverseProvider = (typeof COLLEGE_UNIVERSE_PROVIDERS)[number];

export const GOVERNING_BODIES = [
  "ncaa",
  "naia",
  "njcaa",
  "cccaa",
  "unknown",
] as const;

export type GoverningBody = (typeof GOVERNING_BODIES)[number];

export const PROGRAM_STATUSES = [
  "active",
  "inactive",
  "returning",
  "provisional",
  "reclassifying",
  "hiatus",
  "discontinued",
] as const;

export type ProgramStatus = (typeof PROGRAM_STATUSES)[number];

export const INSTITUTION_STATUSES = [
  "current",
  "closed",
  "merged",
  "unknown",
] as const;

export type InstitutionStatus = (typeof INSTITUTION_STATUSES)[number];

export const EXCEPTION_KINDS = [
  "unmatched_athletics_program",
  "duplicate_institution_candidate",
  "conflicting_division",
  "conflicting_program_status",
  "renamed_institution",
  "merged_institution",
  "closed_institution",
  "new_program",
  "returning_program",
  "provisional_membership",
  "provider_conflicts_reviewed_correction",
  "branch_campus_unresolved",
  "missing_official_identifier",
  "source_row_rejected",
  "opeid_shared_across_campuses",
  "governing_body_source_blocked",
  "unresolved_legacy_football",
] as const;

export const SOURCE_ROLES = [
  "official_bulk",
  "official_directory",
  "official_institution",
  "reviewed_correction",
  "legacy_compatibility",
  "test_fixture",
] as const;

export type SourceRole = (typeof SOURCE_ROLES)[number];

export const COLLEGE_UNIVERSE_IMPORTER_VERSION = "college-universe-bulk-2026-09-03";

export type CoverageManifestRecord = {
  id: string;
  provider: CollegeUniverseProvider | "eada" | string;
  datasetName: string;
  releaseVersion: string;
  sourceUrl: string;
  sourceRole: SourceRole;
  checksum: string | null;
  importedRowCount: number;
  canonicalMatches: number;
  createdRecords: number;
  updatedRecords: number;
  unchangedRecords: number;
  rejectedRecords: number;
  unresolvedRecords: number;
  startedAt: string | null;
  finishedAt: string | null;
  importerVersion: string;
  status: string;
  summary: Record<string, unknown>;
};

export type ReconciliationExceptionKind = (typeof EXCEPTION_KINDS)[number];

export type CollegeInstitutionRecord = {
  id: string;
  publicKey: string;
  ipedsUnitid: string | null;
  scorecardId: string | null;
  opeid: string | null;
  federalSchoolCode: string | null;
  officialName: string;
  normalizedName: string;
  institutionType: string | null;
  ownershipControl: string | null;
  degreeLevels: string[];
  accreditationStatus: string | null;
  city: string | null;
  state: string | null;
  zipCode: string | null;
  country: string;
  latitude: number | null;
  longitude: number | null;
  officialWebsite: string | null;
  admissionsUrl: string | null;
  financialAidUrl: string | null;
  academicProgramUrl: string | null;
  institutionStatus: InstitutionStatus;
  studentPopulation: number | null;
  campusEnvironment: string | null;
  predominantDegree: string | null;
  avgNetPrice: number | null;
  completionRate: number | null;
  retentionRate: number | null;
  intendedMajors: string[];
  legacySchoolId: string | null;
  isPublished: boolean;
  lastVerifiedAt: string | null;
};

export type CollegeCampusRecord = {
  id: string;
  institutionId: string;
  campusName: string;
  campusKind: "main" | "branch" | "other";
  city: string | null;
  state: string | null;
  country: string;
  latitude: number | null;
  longitude: number | null;
  source: string;
  campusStatus: string;
};

export type CollegeAliasRecord = {
  id: string;
  institutionId: string;
  alias: string;
  normalizedAlias: string;
  aliasKind: string;
  reviewed: boolean;
};

export type CollegeMembershipRecord = {
  id: string;
  institutionId: string;
  governingBody: GoverningBody;
  division: string | null;
  subdivision: string | null;
  conference: string | null;
  membershipStatus: string;
  provisionalOrReclassifying: boolean;
  effectiveStart: string | null;
  effectiveEnd: string | null;
  source: string;
  lastVerifiedAt: string | null;
};

export const PROGRAM_SOURCE_EVIDENCE_CLASSES = [
  "official_bulk",
  "official_directory",
  "official_institution",
  "reviewed_correction",
  "federal_sponsorship",
  "legacy_compatibility",
] as const;

export type ProgramSourceEvidenceClass = (typeof PROGRAM_SOURCE_EVIDENCE_CLASSES)[number];

export type CollegeAthleticProgramSourceRecord = {
  id: string;
  athleticProgramId: string;
  sourceProvider: CollegeUniverseProvider;
  sourceProgramKey: string;
  sourceUrl: string | null;
  datasetVersion: string | null;
  applicableSeason: string | null;
  retrievedAt: string | null;
  verifiedAt: string | null;
  evidenceClass: ProgramSourceEvidenceClass;
  confidence: string;
  sourceStatus: string;
  metadata: Record<string, unknown>;
};

export type CollegeAthleticProgramRecord = {
  id: string;
  publicKey: string;
  programName?: string;
  normalizedProgramName?: string;
  sourceProvider?: CollegeUniverseProvider | null;
  sourceProgramKey?: string | null;
  institutionId: string;
  sport: string;
  genderCategory: string;
  designation: string;
  governingBody: GoverningBody;
  division: string | null;
  subdivision: string | null;
  conference: string | null;
  programStatus: ProgramStatus;
  announcedStartSeason: string | null;
  lastCompetitionSeason: string | null;
  officialAthleticsUrl: string | null;
  sportPageUrl: string | null;
  staffPageUrl: string | null;
  rosterPageUrl: string | null;
  schedulePageUrl: string | null;
  recruitingQuestionnaireUrl: string | null;
  verificationStatus: string;
  isPublished: boolean;
  lastVerifiedAt: string | null;
};

export type CollegeProgramSeasonRecord = {
  id: string;
  programId: string;
  season: string;
  activeThatSeason: boolean;
  division: string | null;
  conference: string | null;
  headCoach: string | null;
  scheduleStatus: string | null;
  rosterStatus: string | null;
  competitionRecord: string | null;
  source: string;
};

export type CollegeSourceFactRecord = {
  id: string;
  institutionId: string | null;
  programId: string | null;
  provider: CollegeUniverseProvider;
  sourceUrl: string;
  sourceTitle: string;
  retrievedAt: string;
  applicableDataYear: string | null;
  applicableSeason: string | null;
  effectiveDate: string | null;
  confidence: string;
  reviewStatus: string;
  staleAt: string | null;
  ingestionJobId: string | null;
  factKind: string;
  factKey: string;
  factValue: unknown;
  correctionOfFactId: string | null;
  idempotencyKey: string;
};

export type CollegeReconciliationExceptionRecord = {
  id: string;
  exceptionKind: ReconciliationExceptionKind;
  title: string;
  detail: string;
  provider: string | null;
  sourceUrl: string | null;
  institutionId: string | null;
  programId: string | null;
  payload: Record<string, unknown>;
  status: string;
  ingestionJobId: string | null;
};

export type CollegeImportJobRecord = {
  id: string;
  provider: CollegeUniverseProvider;
  sourceVersion: string;
  status: string;
  dryRun: boolean;
  cursor: Record<string, unknown>;
  summary: Record<string, unknown>;
  startedAt: string | null;
  finishedAt: string | null;
};

export type CollegeResearchSaveRecord = {
  id: string;
  ownerSubject: string;
  /** Null marks a legacy owner-scoped row that was never assigned to an athlete. */
  athleteId: string | null;
  institutionPublicKey: string;
  listKind: string;
  createdAt: string;
};

export type CollegeVerificationRequestRecord = {
  id: string;
  ownerSubject: string;
  /** Null marks a legacy owner-scoped request that was never assigned to an athlete. */
  athleteId: string | null;
  institutionPublicKey: string;
  detail: string;
  status: string;
  createdAt: string;
};

export type InstitutionDraft = {
  publicKey?: string;
  ipedsUnitid?: string | null;
  scorecardId?: string | null;
  opeid?: string | null;
  federalSchoolCode?: string | null;
  officialName: string;
  institutionType?: string | null;
  ownershipControl?: string | null;
  degreeLevels?: string[];
  accreditationStatus?: string | null;
  city?: string | null;
  state?: string | null;
  zipCode?: string | null;
  country?: string;
  latitude?: number | null;
  longitude?: number | null;
  officialWebsite?: string | null;
  admissionsUrl?: string | null;
  financialAidUrl?: string | null;
  academicProgramUrl?: string | null;
  institutionStatus?: InstitutionStatus;
  studentPopulation?: number | null;
  campusEnvironment?: string | null;
  predominantDegree?: string | null;
  avgNetPrice?: number | null;
  completionRate?: number | null;
  retentionRate?: number | null;
  intendedMajors?: string[];
  lastVerifiedAt?: string | null;
  aliases?: Array<{ alias: string; aliasKind?: string; reviewed?: boolean }>;
  campuses?: Array<{
    campusName: string;
    campusKind?: "main" | "branch" | "other";
    city?: string | null;
    state?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    source: string;
    campusStatus?: string;
  }>;
};

export type AthleticProgramDraft = {
  publicKey?: string;
  programName?: string;
  sourceProvider?: CollegeUniverseProvider | null;
  sourceProgramKey?: string | null;
  institutionPublicKey?: string;
  ipedsUnitid?: string | null;
  scorecardId?: string | null;
  officialName?: string;
  city?: string | null;
  state?: string | null;
  sport?: string;
  genderCategory?: string;
  designation?: string;
  governingBody: GoverningBody;
  division?: string | null;
  subdivision?: string | null;
  conference?: string | null;
  programStatus?: ProgramStatus;
  announcedStartSeason?: string | null;
  lastCompetitionSeason?: string | null;
  officialAthleticsUrl?: string | null;
  sportPageUrl?: string | null;
  staffPageUrl?: string | null;
  rosterPageUrl?: string | null;
  schedulePageUrl?: string | null;
  recruitingQuestionnaireUrl?: string | null;
  verificationStatus?: string;
  lastVerifiedAt?: string | null;
  season?: {
    season: string;
    activeThatSeason?: boolean;
    division?: string | null;
    conference?: string | null;
    headCoach?: string | null;
    scheduleStatus?: string | null;
    rosterStatus?: string | null;
    competitionRecord?: string | null;
    source: string;
  };
};

export type ProviderPage<T> = {
  items: T[];
  nextPageToken: string | null;
  totalFromSource?: number;
};

export type ImportSummary = {
  provider: CollegeUniverseProvider;
  sourceVersion: string;
  dryRun: boolean;
  pagesProcessed: number;
  sourceRecordsSeen: number;
  institutionsCreated: number;
  institutionsUpdated: number;
  programsCreated: number;
  programsUpdated: number;
  aliasesCreated: number;
  exceptionsCreated: number;
  factsCreated: number;
  resumedFromPage: string | null;
  failedAtPage: string | null;
};

export const NO_VERIFIED_FOOTBALL_COPY =
  "No verified varsity football program is currently associated with this institution.";

export const COLLEGE_UNIVERSE_BROWSE_PATH =
  "/dashboard/recruiting-fitmap/colleges";
