import type {
  AthleticProgramDraft,
  CollegeAliasRecord,
  CollegeAthleticProgramRecord,
  CollegeAthleticProgramSourceRecord,
  CollegeCampusRecord,
  CollegeImportJobRecord,
  CollegeInstitutionRecord,
  CollegeMembershipRecord,
  CollegeProgramSeasonRecord,
  CollegeReconciliationExceptionRecord,
  CollegeResearchSaveRecord,
  CollegeSourceFactRecord,
  CollegeUniverseProvider,
  CollegeVerificationRequestRecord,
  CoverageManifestRecord,
  InstitutionDraft,
  ReconciliationExceptionKind,
  SourceRole,
} from "./types";

export type UpsertInstitutionInput = InstitutionDraft & {
  isPublished?: boolean;
};

export type UpsertProgramInput = AthleticProgramDraft & {
  institutionId: string;
  isPublished?: boolean;
};

export type UpsertProgramSourceInput = {
  athleticProgramId: string;
  sourceProvider: import("./types").CollegeUniverseProvider;
  sourceProgramKey: string;
  sourceUrl?: string | null;
  datasetVersion?: string | null;
  applicableSeason?: string | null;
  retrievedAt?: string | null;
  verifiedAt?: string | null;
  evidenceClass?: import("./types").ProgramSourceEvidenceClass;
  confidence?: string;
  sourceStatus?: string;
  metadata?: Record<string, unknown>;
};

export type InsertFactInput = Omit<CollegeSourceFactRecord, "id">;

export type InsertExceptionInput = {
  exceptionKind: ReconciliationExceptionKind;
  title: string;
  detail?: string;
  provider?: string | null;
  sourceUrl?: string | null;
  institutionId?: string | null;
  programId?: string | null;
  payload?: Record<string, unknown>;
  status?: string;
  ingestionJobId?: string | null;
};

export type CollegeUniverseStore = {
  listInstitutions(): Promise<CollegeInstitutionRecord[]>;
  /**
   * Program-centric matcher read. Implementations should join football programs
   * to current published institutions in the data store instead of hydrating the
   * full institution universe in the Worker.
   */
  listFootballProgramInstitutionPairs?(): Promise<
    Array<{
      program: CollegeAthleticProgramRecord;
      institution: CollegeInstitutionRecord;
    }>
  >;
  searchInstitutionsPage?(
    filters: import("./search").CollegeSearchFilters,
    paging: { page: number; pageSize: number },
  ): Promise<{ ids: string[]; total: number }>;
  searchProgramsPage?(
    filters: import("./search").CollegeSearchFilters,
    paging: { page: number; pageSize: number },
  ): Promise<{ hits: Array<{ programId: string; institutionId: string }>; total: number }>;
  getInstitutionByPublicKey(
    publicKey: string,
  ): Promise<CollegeInstitutionRecord | null>;
  getInstitutionById(id: string): Promise<CollegeInstitutionRecord | null>;
  upsertInstitution(
    input: UpsertInstitutionInput,
  ): Promise<{ record: CollegeInstitutionRecord; created: boolean }>;
  listAliases(institutionId?: string): Promise<CollegeAliasRecord[]>;
  addAlias(input: {
    institutionId: string;
    alias: string;
    aliasKind?: string;
    reviewed?: boolean;
  }): Promise<{ record: CollegeAliasRecord; created: boolean }>;
  listCampuses(institutionId?: string): Promise<CollegeCampusRecord[]>;
  upsertCampus(input: {
    institutionId: string;
    campusName: string;
    campusKind?: "main" | "branch" | "other";
    city?: string | null;
    state?: string | null;
    country?: string;
    latitude?: number | null;
    longitude?: number | null;
    source: string;
    campusStatus?: string;
  }): Promise<{ record: CollegeCampusRecord; created: boolean }>;
  listMemberships(institutionId?: string): Promise<CollegeMembershipRecord[]>;
  upsertMembership(input: {
    institutionId: string;
    governingBody: CollegeMembershipRecord["governingBody"];
    division?: string | null;
    subdivision?: string | null;
    conference?: string | null;
    membershipStatus?: string;
    provisionalOrReclassifying?: boolean;
    effectiveStart?: string | null;
    effectiveEnd?: string | null;
    source: string;
    lastVerifiedAt?: string | null;
  }): Promise<{ record: CollegeMembershipRecord; created: boolean }>;
  listPrograms(filters?: {
    sport?: string;
    institutionId?: string;
    publishedOnly?: boolean;
  }): Promise<CollegeAthleticProgramRecord[]>;
  getProgramByPublicKey(
    publicKey: string,
  ): Promise<CollegeAthleticProgramRecord | null>;
  getProgramById(id: string): Promise<CollegeAthleticProgramRecord | null>;
  upsertProgram(
    input: UpsertProgramInput,
  ): Promise<{ record: CollegeAthleticProgramRecord; created: boolean }>;
  listProgramSources(filters?: {
    programId?: string;
    sourceProvider?: string;
    sourceProgramKey?: string;
  }): Promise<CollegeAthleticProgramSourceRecord[]>;
  getProgramSourceByIdentity(
    sourceProvider: string,
    sourceProgramKey: string,
  ): Promise<CollegeAthleticProgramSourceRecord | null>;
  upsertProgramSource(
    input: UpsertProgramSourceInput,
  ): Promise<{ record: CollegeAthleticProgramSourceRecord; created: boolean }>;
  listSeasons(programId?: string): Promise<CollegeProgramSeasonRecord[]>;
  upsertSeason(input: {
    programId: string;
    season: string;
    activeThatSeason?: boolean;
    division?: string | null;
    conference?: string | null;
    headCoach?: string | null;
    scheduleStatus?: string | null;
    rosterStatus?: string | null;
    competitionRecord?: string | null;
    source: string;
  }): Promise<{ record: CollegeProgramSeasonRecord; created: boolean }>;
  listFacts(filters?: {
    institutionId?: string;
    programId?: string;
  }): Promise<CollegeSourceFactRecord[]>;
  insertFact(
    input: InsertFactInput,
  ): Promise<{ record: CollegeSourceFactRecord; created: boolean }>;
  markFactReviewedCorrection(factId: string, nowIso: string): Promise<void>;
  listExceptions(status?: string): Promise<CollegeReconciliationExceptionRecord[]>;
  insertException(
    input: InsertExceptionInput,
  ): Promise<CollegeReconciliationExceptionRecord>;
  updateException(
    id: string,
    patch: {
      status?: string;
      detail?: string;
      institutionId?: string | null;
      programId?: string | null;
      payload?: Record<string, unknown>;
    },
  ): Promise<CollegeReconciliationExceptionRecord | null>;
  createJob(input: {
    provider: CollegeUniverseProvider;
    sourceVersion: string;
    dryRun: boolean;
  }): Promise<CollegeImportJobRecord>;
  updateJob(
    id: string,
    patch: Partial<
      Pick<
        CollegeImportJobRecord,
        "status" | "cursor" | "summary" | "startedAt" | "finishedAt"
      >
    >,
  ): Promise<CollegeImportJobRecord | null>;
  getJob(id: string): Promise<CollegeImportJobRecord | null>;
  saveSnapshot(input: {
    jobId: string;
    provider: CollegeUniverseProvider;
    pageToken: string;
    payload: unknown;
  }): Promise<{ created: boolean }>;
  listSnapshots(jobId: string): Promise<Array<{ pageToken: string; payload: unknown }>>;
  saveResearch(input: {
    ownerSubject: string;
    institutionPublicKey: string;
    listKind?: string;
    athleteId?: string | null;
  }): Promise<{ record: CollegeResearchSaveRecord; created: boolean }>;
    deleteResearch(input: {
      ownerSubject: string;
      institutionPublicKey: string;
      listKind?: string;
      athleteId?: string | null;
    }): Promise<boolean>;
    /**
     * Omit athleteId to list every row this owner subject holds, including
     * legacy nulls. Pass an athlete id to list only that athlete's rows.
     * Pass null to list only legacy unassigned rows.
     */
    listResearch(
      ownerSubject: string,
      athleteId?: string | null,
    ): Promise<CollegeResearchSaveRecord[]>;
  requestVerification(input: {
    ownerSubject: string;
    institutionPublicKey: string;
    detail?: string;
    athleteId?: string | null;
  }): Promise<{ record: CollegeVerificationRequestRecord; created: boolean }>;
  listCoverageManifests(): Promise<CoverageManifestRecord[]>;
  upsertCoverageManifest(input: {
    provider: string;
    datasetName: string;
    releaseVersion: string;
    sourceUrl: string;
    sourceRole: SourceRole;
    checksum?: string | null;
    importedRowCount?: number;
    canonicalMatches?: number;
    createdRecords?: number;
    updatedRecords?: number;
    unchangedRecords?: number;
    rejectedRecords?: number;
    unresolvedRecords?: number;
    startedAt?: string | null;
    finishedAt?: string | null;
    importerVersion: string;
    status: string;
    summary?: Record<string, unknown>;
  }): Promise<{ record: CoverageManifestRecord; created: boolean }>;
};
