import { randomUUID } from "node:crypto";
import {
  institutionPublicKey,
  normalizeAlias,
  normalizeInstitutionName,
  programPublicKey,
} from "./identity";
import { researchIdentity, sameResearchIdentity } from "./research-scope";
import type { CollegeUniverseStore } from "./store.types";
import {
  mergeCanonicalProgramFields,
  preferredSourceIdentity,
  soleProgramForSameSport,
} from "./source-precedence";
import type {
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
  CollegeVerificationRequestRecord,
  CoverageManifestRecord,
  InstitutionStatus,
} from "./types";

type MemoryDb = {
  institutions: Map<string, CollegeInstitutionRecord>;
  aliases: Map<string, CollegeAliasRecord>;
  campuses: Map<string, CollegeCampusRecord>;
  memberships: Map<string, CollegeMembershipRecord>;
  programs: Map<string, CollegeAthleticProgramRecord>;
  programSources: Map<string, CollegeAthleticProgramSourceRecord>;
  seasons: Map<string, CollegeProgramSeasonRecord>;
  facts: Map<string, CollegeSourceFactRecord>;
  factKeys: Map<string, string>;
  exceptions: Map<string, CollegeReconciliationExceptionRecord>;
  jobs: Map<string, CollegeImportJobRecord>;
  snapshots: Map<string, { jobId: string; pageToken: string; payload: unknown }>;
  research: Map<string, CollegeResearchSaveRecord>;
  verifications: Map<string, CollegeVerificationRequestRecord>;
  manifests: Map<string, CoverageManifestRecord>;
  inflight: Map<string, Promise<void>>;
};

function createDb(): MemoryDb {
  return {
    institutions: new Map(),
    aliases: new Map(),
    campuses: new Map(),
    memberships: new Map(),
    programs: new Map(),
    programSources: new Map(),
    seasons: new Map(),
    facts: new Map(),
    factKeys: new Map(),
    exceptions: new Map(),
    jobs: new Map(),
    snapshots: new Map(),
    research: new Map(),
    verifications: new Map(),
    manifests: new Map(),
    inflight: new Map(),
  };
}

async function withResearchLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const previous = db.inflight.get(key) ?? Promise.resolve();
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  db.inflight.set(
    key,
    previous.then(() => gate),
  );
  await previous;
  try {
    return await fn();
  } finally {
    release();
  }
}

let db: MemoryDb = createDb();

export function resetMemoryCollegeUniverseStoreForTests(): void {
  db = createDb();
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

export function createMemoryCollegeUniverseStore(): CollegeUniverseStore {
  return {
    async listInstitutions() {
      return [...db.institutions.values()].map(clone);
    },
    async listFootballProgramInstitutionPairs() {
      return [...db.programs.values()]
        .filter((program) => program.sport === "football" && program.isPublished)
        .map((program) => {
          const institution = db.institutions.get(program.institutionId);
          if (!institution || !institution.isPublished || institution.institutionStatus !== "current") {
            return null;
          }
          return {
            program: clone(program),
            institution: clone(institution),
          };
        })
        .filter(
          (
            pair,
          ): pair is {
            program: CollegeAthleticProgramRecord;
            institution: CollegeInstitutionRecord;
          } => pair !== null,
        );
    },
    async getInstitutionByPublicKey(publicKey) {
      const row = [...db.institutions.values()].find((item) => item.publicKey === publicKey);
      return row ? clone(row) : null;
    },
    async getInstitutionById(id) {
      const row = db.institutions.get(id);
      return row ? clone(row) : null;
    },
    async upsertInstitution(input) {
      const publicKey = institutionPublicKey(input);
      const existing = [...db.institutions.values()].find((row) => row.publicKey === publicKey);
      const now = new Date().toISOString();
      if (existing) {
        const next: CollegeInstitutionRecord = {
          ...existing,
          officialName: input.officialName,
          normalizedName: normalizeInstitutionName(input.officialName),
          ipedsUnitid: input.ipedsUnitid ?? existing.ipedsUnitid,
          scorecardId: input.scorecardId ?? existing.scorecardId,
          opeid: input.opeid ?? existing.opeid,
          federalSchoolCode: input.federalSchoolCode ?? existing.federalSchoolCode,
          institutionType: input.institutionType ?? existing.institutionType,
          ownershipControl: input.ownershipControl ?? existing.ownershipControl,
          degreeLevels: input.degreeLevels ?? existing.degreeLevels,
          accreditationStatus: input.accreditationStatus ?? existing.accreditationStatus,
          city: input.city ?? existing.city,
          state: input.state ?? existing.state,
          zipCode: input.zipCode ?? existing.zipCode,
          country: input.country ?? existing.country,
          latitude: input.latitude ?? existing.latitude,
          longitude: input.longitude ?? existing.longitude,
          officialWebsite: input.officialWebsite ?? existing.officialWebsite,
          admissionsUrl: input.admissionsUrl ?? existing.admissionsUrl,
          financialAidUrl: input.financialAidUrl ?? existing.financialAidUrl,
          academicProgramUrl: input.academicProgramUrl ?? existing.academicProgramUrl,
          institutionStatus: input.institutionStatus ?? existing.institutionStatus,
          studentPopulation: input.studentPopulation ?? existing.studentPopulation,
          campusEnvironment: input.campusEnvironment ?? existing.campusEnvironment,
          predominantDegree: input.predominantDegree ?? existing.predominantDegree,
          avgNetPrice: input.avgNetPrice ?? existing.avgNetPrice,
          completionRate: input.completionRate ?? existing.completionRate,
          retentionRate: input.retentionRate ?? existing.retentionRate,
          intendedMajors: input.intendedMajors ?? existing.intendedMajors,
          isPublished: input.isPublished ?? existing.isPublished,
          lastVerifiedAt: input.lastVerifiedAt ?? existing.lastVerifiedAt,
        };
        db.institutions.set(existing.id, next);
        return { record: clone(next), created: false };
      }
      const record: CollegeInstitutionRecord = {
        id: randomUUID(),
        publicKey,
        ipedsUnitid: input.ipedsUnitid ?? null,
        scorecardId: input.scorecardId ?? null,
        opeid: input.opeid ?? null,
        federalSchoolCode: input.federalSchoolCode ?? null,
        officialName: input.officialName,
        normalizedName: normalizeInstitutionName(input.officialName),
        institutionType: input.institutionType ?? null,
        ownershipControl: input.ownershipControl ?? null,
        degreeLevels: input.degreeLevels ?? [],
        accreditationStatus: input.accreditationStatus ?? null,
        city: input.city ?? null,
        state: input.state ?? null,
        zipCode: input.zipCode ?? null,
        country: input.country ?? "US",
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        officialWebsite: input.officialWebsite ?? null,
        admissionsUrl: input.admissionsUrl ?? null,
        financialAidUrl: input.financialAidUrl ?? null,
        academicProgramUrl: input.academicProgramUrl ?? null,
        institutionStatus: (input.institutionStatus ?? "current") as InstitutionStatus,
        studentPopulation: input.studentPopulation ?? null,
        campusEnvironment: input.campusEnvironment ?? null,
        predominantDegree: input.predominantDegree ?? null,
        avgNetPrice: input.avgNetPrice ?? null,
        completionRate: input.completionRate ?? null,
        retentionRate: input.retentionRate ?? null,
        intendedMajors: input.intendedMajors ?? [],
        legacySchoolId: null,
        isPublished: input.isPublished ?? true,
        lastVerifiedAt: input.lastVerifiedAt ?? now,
      };
      db.institutions.set(record.id, record);
      return { record: clone(record), created: true };
    },
    async listAliases(institutionId) {
      return [...db.aliases.values()]
        .filter((row) => !institutionId || row.institutionId === institutionId)
        .map(clone);
    },
    async addAlias(input) {
      const normalizedAlias = normalizeAlias(input.alias);
      const existing = [...db.aliases.values()].find(
        (row) =>
          row.institutionId === input.institutionId &&
          row.normalizedAlias === normalizedAlias,
      );
      if (existing) return { record: clone(existing), created: false };
      const record: CollegeAliasRecord = {
        id: randomUUID(),
        institutionId: input.institutionId,
        alias: input.alias,
        normalizedAlias,
        aliasKind: input.aliasKind ?? "common_name",
        reviewed: input.reviewed ?? false,
      };
      db.aliases.set(record.id, record);
      return { record: clone(record), created: true };
    },
    async listCampuses(institutionId) {
      return [...db.campuses.values()]
        .filter((row) => !institutionId || row.institutionId === institutionId)
        .map(clone);
    },
    async upsertCampus(input) {
      const existing = [...db.campuses.values()].find(
        (row) =>
          row.institutionId === input.institutionId &&
          row.campusName === input.campusName,
      );
      if (existing) {
        const next = {
          ...existing,
          campusKind: input.campusKind ?? existing.campusKind,
          city: input.city ?? existing.city,
          state: input.state ?? existing.state,
          source: input.source,
          campusStatus: input.campusStatus ?? existing.campusStatus,
        };
        db.campuses.set(existing.id, next);
        return { record: clone(next), created: false };
      }
      const record: CollegeCampusRecord = {
        id: randomUUID(),
        institutionId: input.institutionId,
        campusName: input.campusName,
        campusKind: input.campusKind ?? "main",
        city: input.city ?? null,
        state: input.state ?? null,
        country: input.country ?? "US",
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        source: input.source,
        campusStatus: input.campusStatus ?? "current",
      };
      db.campuses.set(record.id, record);
      return { record: clone(record), created: true };
    },
    async listMemberships(institutionId) {
      return [...db.memberships.values()]
        .filter((row) => !institutionId || row.institutionId === institutionId)
        .map(clone);
    },
    async upsertMembership(input) {
      const existing = [...db.memberships.values()].find(
        (row) =>
          row.institutionId === input.institutionId &&
          row.governingBody === input.governingBody &&
          row.division === (input.division ?? null) &&
          row.membershipStatus === (input.membershipStatus ?? "active"),
      );
      if (existing) {
        const next = {
          ...existing,
          subdivision: input.subdivision ?? existing.subdivision,
          conference: input.conference ?? existing.conference,
          provisionalOrReclassifying:
            input.provisionalOrReclassifying ?? existing.provisionalOrReclassifying,
          source: input.source,
          lastVerifiedAt: input.lastVerifiedAt ?? existing.lastVerifiedAt,
        };
        db.memberships.set(existing.id, next);
        return { record: clone(next), created: false };
      }
      const record: CollegeMembershipRecord = {
        id: randomUUID(),
        institutionId: input.institutionId,
        governingBody: input.governingBody,
        division: input.division ?? null,
        subdivision: input.subdivision ?? null,
        conference: input.conference ?? null,
        membershipStatus: input.membershipStatus ?? "active",
        provisionalOrReclassifying: input.provisionalOrReclassifying ?? false,
        effectiveStart: input.effectiveStart ?? null,
        effectiveEnd: input.effectiveEnd ?? null,
        source: input.source,
        lastVerifiedAt: input.lastVerifiedAt ?? null,
      };
      db.memberships.set(record.id, record);
      return { record: clone(record), created: true };
    },
    async listPrograms(filters) {
      return [...db.programs.values()]
        .filter((row) => !filters?.sport || row.sport === filters.sport)
        .filter((row) => !filters?.institutionId || row.institutionId === filters.institutionId)
        .filter((row) => !filters?.publishedOnly || row.isPublished)
        .map(clone);
    },
    async getProgramByPublicKey(publicKey) {
      const row = [...db.programs.values()].find((item) => item.publicKey === publicKey);
      return row ? clone(row) : null;
    },
    async getProgramById(id) {
      const row = db.programs.get(id);
      return row ? clone(row) : null;
    },
    async upsertProgram(input) {
      const institution = db.institutions.get(input.institutionId);
      if (!institution) throw new Error("Canonical institution not found");
      const programName = input.programName?.trim() || institution.officialName;
      const normalizedProgramName = normalizeInstitutionName(programName);
      const publicKey = programPublicKey(institution.publicKey, {
        ...input,
        programName,
      });
      const sport = input.sport ?? "football";
      const genderCategory = input.genderCategory ?? "men";
      const designation = input.designation ?? "varsity";
      const candidates = [...db.programs.values()].filter(
        (row) =>
          row.institutionId === input.institutionId &&
          row.sport === sport &&
          row.genderCategory === genderCategory &&
          row.designation === designation,
      );
      const mapping =
        input.sourceProvider && input.sourceProgramKey
          ? db.programSources.get(`${input.sourceProvider}|${input.sourceProgramKey}`)
          : undefined;
      const existing =
        (mapping ? candidates.find((row) => row.id === mapping.athleticProgramId) : undefined) ??
        candidates.find((row) => row.publicKey === publicKey) ??
        (input.sourceProvider && input.sourceProgramKey
          ? candidates.find(
              (row) =>
                row.sourceProvider === input.sourceProvider &&
                row.sourceProgramKey === input.sourceProgramKey,
            )
          : undefined) ??
        candidates.find((row) => row.normalizedProgramName === normalizedProgramName) ??
        soleProgramForSameSport(candidates, input);
      if (existing) {
        const preferred = preferredSourceIdentity(
          { provider: existing.sourceProvider, key: existing.sourceProgramKey },
          { provider: input.sourceProvider, key: input.sourceProgramKey },
        );
        const merged = mergeCanonicalProgramFields({
          existing: {
            governingBody: existing.governingBody,
            division: existing.division,
            subdivision: existing.subdivision,
            conference: existing.conference,
            programStatus: existing.programStatus,
            verificationStatus: existing.verificationStatus,
            lastVerifiedAt: existing.lastVerifiedAt,
            preferredSourceProvider: existing.sourceProvider,
          },
          incoming: {
            provider: input.sourceProvider ?? existing.sourceProvider ?? "legacy_public_registry",
            governingBody: input.governingBody,
            division: input.division ?? null,
            subdivision: input.subdivision ?? null,
            conference: input.conference ?? null,
            programStatus: input.programStatus ?? existing.programStatus,
            verificationStatus: input.verificationStatus ?? existing.verificationStatus,
            lastVerifiedAt: input.lastVerifiedAt ?? null,
          },
        });
        const next: CollegeAthleticProgramRecord = {
          ...existing,
          programName,
          normalizedProgramName,
          sourceProvider: preferred.provider ?? existing.sourceProvider,
          sourceProgramKey: preferred.key ?? existing.sourceProgramKey,
          governingBody: merged.governingBody,
          division: merged.division,
          subdivision: merged.subdivision,
          conference: merged.conference,
          programStatus: merged.programStatus,
          announcedStartSeason: input.announcedStartSeason ?? existing.announcedStartSeason,
          lastCompetitionSeason: input.lastCompetitionSeason ?? existing.lastCompetitionSeason,
          officialAthleticsUrl: input.officialAthleticsUrl ?? existing.officialAthleticsUrl,
          sportPageUrl: input.sportPageUrl ?? existing.sportPageUrl,
          staffPageUrl: input.staffPageUrl ?? existing.staffPageUrl,
          rosterPageUrl: input.rosterPageUrl ?? existing.rosterPageUrl,
          schedulePageUrl: input.schedulePageUrl ?? existing.schedulePageUrl,
          recruitingQuestionnaireUrl:
            input.recruitingQuestionnaireUrl ?? existing.recruitingQuestionnaireUrl,
          verificationStatus: merged.verificationStatus,
          isPublished: input.isPublished ?? existing.isPublished,
          lastVerifiedAt: merged.lastVerifiedAt,
        };
        db.programs.set(existing.id, next);
        return { record: clone(next), created: false };
      }
      const record: CollegeAthleticProgramRecord = {
        id: randomUUID(),
        publicKey,
        programName,
        normalizedProgramName,
        sourceProvider: input.sourceProvider ?? null,
        sourceProgramKey: input.sourceProgramKey ?? null,
        institutionId: input.institutionId,
        sport,
        genderCategory,
        designation,
        governingBody: input.governingBody,
        division: input.division ?? null,
        subdivision: input.subdivision ?? null,
        conference: input.conference ?? null,
        programStatus: input.programStatus ?? "active",
        announcedStartSeason: input.announcedStartSeason ?? null,
        lastCompetitionSeason: input.lastCompetitionSeason ?? null,
        officialAthleticsUrl: input.officialAthleticsUrl ?? null,
        sportPageUrl: input.sportPageUrl ?? null,
        staffPageUrl: input.staffPageUrl ?? null,
        rosterPageUrl: input.rosterPageUrl ?? null,
        schedulePageUrl: input.schedulePageUrl ?? null,
        recruitingQuestionnaireUrl: input.recruitingQuestionnaireUrl ?? null,
        verificationStatus: input.verificationStatus ?? "unverified",
        isPublished: input.isPublished ?? true,
        lastVerifiedAt: input.lastVerifiedAt ?? null,
      };
      db.programs.set(record.id, record);
      return { record: clone(record), created: true };
    },
    async listProgramSources(filters) {
      return [...db.programSources.values()]
        .filter((row) => !filters?.programId || row.athleticProgramId === filters.programId)
        .filter((row) => !filters?.sourceProvider || row.sourceProvider === filters.sourceProvider)
        .filter(
          (row) => !filters?.sourceProgramKey || row.sourceProgramKey === filters.sourceProgramKey,
        )
        .map(clone);
    },
    async getProgramSourceByIdentity(sourceProvider, sourceProgramKey) {
      const row = db.programSources.get(`${sourceProvider}|${sourceProgramKey}`);
      return row ? clone(row) : null;
    },
    async upsertProgramSource(input) {
      const identity = `${input.sourceProvider}|${input.sourceProgramKey}`;
      const existing = db.programSources.get(identity);
      if (existing) {
        const next: CollegeAthleticProgramSourceRecord = {
          ...existing,
          sourceUrl: input.sourceUrl ?? existing.sourceUrl,
          datasetVersion: input.datasetVersion ?? existing.datasetVersion,
          applicableSeason: input.applicableSeason ?? existing.applicableSeason,
          retrievedAt: input.retrievedAt ?? existing.retrievedAt,
          verifiedAt: input.verifiedAt ?? existing.verifiedAt,
          evidenceClass: input.evidenceClass ?? existing.evidenceClass,
          confidence: input.confidence ?? existing.confidence,
          sourceStatus: input.sourceStatus ?? existing.sourceStatus,
          metadata: input.metadata ?? existing.metadata,
        };
        db.programSources.set(identity, next);
        return { record: clone(next), created: false };
      }
      const record: CollegeAthleticProgramSourceRecord = {
        id: randomUUID(),
        athleticProgramId: input.athleticProgramId,
        sourceProvider: input.sourceProvider,
        sourceProgramKey: input.sourceProgramKey,
        sourceUrl: input.sourceUrl ?? null,
        datasetVersion: input.datasetVersion ?? null,
        applicableSeason: input.applicableSeason ?? null,
        retrievedAt: input.retrievedAt ?? null,
        verifiedAt: input.verifiedAt ?? null,
        evidenceClass: input.evidenceClass ?? "official_bulk",
        confidence: input.confidence ?? "medium",
        sourceStatus: input.sourceStatus ?? "active",
        metadata: input.metadata ?? {},
      };
      db.programSources.set(identity, record);
      return { record: clone(record), created: true };
    },
    async listSeasons(programId) {
      return [...db.seasons.values()]
        .filter((row) => !programId || row.programId === programId)
        .map(clone);
    },
    async upsertSeason(input) {
      const existing = [...db.seasons.values()].find(
        (row) => row.programId === input.programId && row.season === input.season,
      );
      if (existing) {
        const next = { ...existing, ...input, programId: existing.programId };
        db.seasons.set(existing.id, next);
        return { record: clone(next), created: false };
      }
      const record: CollegeProgramSeasonRecord = {
        id: randomUUID(),
        programId: input.programId,
        season: input.season,
        activeThatSeason: input.activeThatSeason ?? true,
        division: input.division ?? null,
        conference: input.conference ?? null,
        headCoach: input.headCoach ?? null,
        scheduleStatus: input.scheduleStatus ?? null,
        rosterStatus: input.rosterStatus ?? null,
        competitionRecord: input.competitionRecord ?? null,
        source: input.source,
      };
      db.seasons.set(record.id, record);
      return { record: clone(record), created: true };
    },
    async listFacts(filters) {
      return [...db.facts.values()]
        .filter((row) => !filters?.institutionId || row.institutionId === filters.institutionId)
        .filter((row) => !filters?.programId || row.programId === filters.programId)
        .map(clone);
    },
    async insertFact(input) {
      const existingId = db.factKeys.get(input.idempotencyKey);
      if (existingId) {
        return { record: clone(db.facts.get(existingId)!), created: false };
      }
      const record: CollegeSourceFactRecord = { ...input, id: randomUUID() };
      db.facts.set(record.id, record);
      db.factKeys.set(input.idempotencyKey, record.id);
      return { record: clone(record), created: true };
    },
    async markFactReviewedCorrection(factId, nowIso) {
      const row = db.facts.get(factId);
      if (!row) return;
      db.facts.set(factId, {
        ...row,
        reviewStatus: "reviewed_correction",
        retrievedAt: nowIso,
      });
    },
    async listExceptions(status) {
      return [...db.exceptions.values()]
        .filter((row) => !status || row.status === status)
        .map(clone);
    },
    async insertException(input) {
      const record: CollegeReconciliationExceptionRecord = {
        id: randomUUID(),
        exceptionKind: input.exceptionKind,
        title: input.title,
        detail: input.detail ?? "",
        provider: input.provider ?? null,
        sourceUrl: input.sourceUrl ?? null,
        institutionId: input.institutionId ?? null,
        programId: input.programId ?? null,
        payload: input.payload ?? {},
        status: input.status ?? "open",
        ingestionJobId: input.ingestionJobId ?? null,
      };
      db.exceptions.set(record.id, record);
      return clone(record);
    },
    async updateException(id, patch) {
      const current = db.exceptions.get(id);
      if (!current) return null;
      const next: CollegeReconciliationExceptionRecord = {
        ...current,
        status: patch.status ?? current.status,
        detail: patch.detail ?? current.detail,
        institutionId:
          patch.institutionId === undefined ? current.institutionId : patch.institutionId,
        programId: patch.programId === undefined ? current.programId : patch.programId,
        payload: patch.payload ?? current.payload,
      };
      db.exceptions.set(id, next);
      return clone(next);
    },
    async createJob(input) {
      const record: CollegeImportJobRecord = {
        id: randomUUID(),
        provider: input.provider,
        sourceVersion: input.sourceVersion,
        status: "queued",
        dryRun: input.dryRun,
        cursor: {},
        summary: {},
        startedAt: null,
        finishedAt: null,
      };
      db.jobs.set(record.id, record);
      return clone(record);
    },
    async updateJob(id, patch) {
      const existing = db.jobs.get(id);
      if (!existing) return null;
      const next = { ...existing, ...patch };
      db.jobs.set(id, next);
      return clone(next);
    },
    async getJob(id) {
      const row = db.jobs.get(id);
      return row ? clone(row) : null;
    },
    async saveSnapshot(input) {
      const key = `${input.jobId}|${input.pageToken}`;
      if (db.snapshots.has(key)) return { created: false };
      db.snapshots.set(key, input);
      return { created: true };
    },
    async listSnapshots(jobId) {
      return [...db.snapshots.values()]
        .filter((row) => row.jobId === jobId)
        .map((row) => ({ pageToken: row.pageToken, payload: row.payload }));
    },
    async saveResearch(input) {
      const identity = researchIdentity(input);
      const key = identity.athleteId
        ? `a:${identity.athleteId}|${identity.institutionPublicKey}|${identity.listKind}`
        : `l:${identity.ownerSubject}|${identity.institutionPublicKey}|${identity.listKind}`;
      return withResearchLock(key, async () => {
        const existing = [...db.research.values()].find((row) =>
          sameResearchIdentity(row, identity),
        );
        if (existing) return { record: clone(existing), created: false };
        const record: CollegeResearchSaveRecord = {
          id: randomUUID(),
          ownerSubject: identity.ownerSubject,
          athleteId: identity.athleteId,
          institutionPublicKey: identity.institutionPublicKey,
          listKind: identity.listKind,
          createdAt: new Date().toISOString(),
        };
        db.research.set(record.id, record);
        return { record: clone(record), created: true };
      });
    },
    async deleteResearch(input) {
      const identity = researchIdentity(input);
      const match = [...db.research.entries()].find(([, row]) =>
        sameResearchIdentity(row, identity),
      );
      if (!match) return false;
      db.research.delete(match[0]);
      return true;
    },
    async listResearch(ownerSubject, athleteId) {
      return [...db.research.values()]
        .filter((row) => {
          if (row.ownerSubject !== ownerSubject) return false;
          if (athleteId === undefined) return true;
          if (athleteId === null) return row.athleteId == null;
          return row.athleteId === athleteId;
        })
        .map(clone);
    },
    async requestVerification(input) {
      const identity = researchIdentity({ ...input, listKind: "research" });
      const key = `v:${identity.athleteId ?? `legacy:${identity.ownerSubject}`}|${identity.institutionPublicKey}`;
      return withResearchLock(key, async () => {
        const existing = [...db.verifications.values()].find(
          (row) =>
            row.status === "open" &&
            row.institutionPublicKey === identity.institutionPublicKey &&
            (row.athleteId ?? null) === identity.athleteId &&
            (identity.athleteId != null || row.ownerSubject === identity.ownerSubject),
        );
        if (existing) return { record: clone(existing), created: false };
        const record: CollegeVerificationRequestRecord = {
          id: randomUUID(),
          ownerSubject: identity.ownerSubject,
          athleteId: identity.athleteId,
          institutionPublicKey: identity.institutionPublicKey,
          detail: input.detail ?? "",
          status: "open",
          createdAt: new Date().toISOString(),
        };
        db.verifications.set(record.id, record);
        return { record: clone(record), created: true };
      });
    },
    async listCoverageManifests() {
      return [...db.manifests.values()].map(clone);
    },
    async upsertCoverageManifest(input) {
      const key = `${input.provider}|${input.datasetName}|${input.releaseVersion}`;
      const existing = db.manifests.get(key);
      const now = new Date().toISOString();
      const record: CoverageManifestRecord = {
        id: existing?.id ?? randomUUID(),
        provider: input.provider,
        datasetName: input.datasetName,
        releaseVersion: input.releaseVersion,
        sourceUrl: input.sourceUrl,
        sourceRole: input.sourceRole,
        checksum: input.checksum ?? existing?.checksum ?? null,
        importedRowCount: input.importedRowCount ?? existing?.importedRowCount ?? 0,
        canonicalMatches: input.canonicalMatches ?? existing?.canonicalMatches ?? 0,
        createdRecords: input.createdRecords ?? existing?.createdRecords ?? 0,
        updatedRecords: input.updatedRecords ?? existing?.updatedRecords ?? 0,
        unchangedRecords: input.unchangedRecords ?? existing?.unchangedRecords ?? 0,
        rejectedRecords: input.rejectedRecords ?? existing?.rejectedRecords ?? 0,
        unresolvedRecords: input.unresolvedRecords ?? existing?.unresolvedRecords ?? 0,
        startedAt: input.startedAt ?? existing?.startedAt ?? now,
        finishedAt: input.finishedAt ?? existing?.finishedAt ?? null,
        importerVersion: input.importerVersion,
        status: input.status,
        summary: input.summary ?? existing?.summary ?? {},
      };
      db.manifests.set(key, record);
      return { record: clone(record), created: !existing };
    },
  };
}
