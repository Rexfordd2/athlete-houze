import "server-only";

import { and, asc, count, eq, exists, ilike, inArray, isNull, notExists, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db/client";
import {
  collegeUniverseAliases,
  collegeUniverseAthleticPrograms,
  collegeUniverseAthleticProgramSources,
  collegeUniverseCampuses,
  collegeUniverseCoverageManifests,
  collegeUniverseImportJobs,
  collegeUniverseImportSnapshots,
  collegeUniverseInstitutions,
  collegeUniverseMemberships,
  collegeUniverseProgramSeasons,
  collegeUniverseReconciliationExceptions,
  collegeUniverseResearchSaves,
  collegeUniverseSourceFacts,
  collegeUniverseVerificationRequests,
} from "@/db/schema/college-universe";

const siblingFootballPrograms = alias(
  collegeUniverseAthleticPrograms,
  "sibling_football_programs",
);
import { TRADE_OR_ADULT_NAME_RE } from "./recruiting-relevant";
import { isMissingSchemaError, withSchemaReadiness } from "@/lib/db/schema-readiness";
import {
  mergeCanonicalProgramFields,
  preferredSourceIdentity,
  soleProgramForSameSport,
} from "./source-precedence";
import {
  institutionPublicKey,
  normalizeAlias,
  normalizeInstitutionName,
  programPublicKey,
} from "./identity";
import { researchIdentity } from "./research-scope";
import type { CollegeUniverseStore } from "./store.types";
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
  GoverningBody,
  InstitutionStatus,
  ProgramStatus,
  ProgramSourceEvidenceClass,
  SourceRole,
} from "./types";

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return value;
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: unknown; cause?: unknown }).code;
  if (code === "23505") return true;
  const cause = (error as { cause?: unknown }).cause;
  if (cause && cause !== error && isUniqueViolation(cause)) return true;
  const message = error instanceof Error ? error.message : String(error);
  return /duplicate key|unique constraint|23505/i.test(message);
}

function mapResearchSave(row: {
  id: string;
  ownerSubject: string;
  athleteId: string | null;
  institutionPublicKey: string;
  listKind: string;
  createdAt: Date | string;
}): CollegeResearchSaveRecord {
  return {
    id: row.id,
    ownerSubject: row.ownerSubject,
    athleteId: row.athleteId,
    institutionPublicKey: row.institutionPublicKey,
    listKind: row.listKind,
    createdAt: toIso(row.createdAt) ?? "",
  };
}

function mapVerification(row: {
  id: string;
  ownerSubject: string;
  athleteId: string | null;
  institutionPublicKey: string;
  detail: string;
  status: string;
  createdAt: Date | string;
}): CollegeVerificationRequestRecord {
  return {
    id: row.id,
    ownerSubject: row.ownerSubject,
    athleteId: row.athleteId,
    institutionPublicKey: row.institutionPublicKey,
    detail: row.detail,
    status: row.status,
    createdAt: toIso(row.createdAt) ?? "",
  };
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value?.trim()) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function institutionToRecord(
  row: typeof collegeUniverseInstitutions.$inferSelect,
): CollegeInstitutionRecord {
  return {
    id: row.id,
    publicKey: row.publicKey,
    ipedsUnitid: row.ipedsUnitid,
    scorecardId: row.scorecardId,
    opeid: row.opeid,
    federalSchoolCode: row.federalSchoolCode,
    officialName: row.officialName,
    normalizedName: row.normalizedName,
    institutionType: row.institutionType,
    ownershipControl: row.ownershipControl,
    degreeLevels: row.degreeLevelsJson ?? [],
    accreditationStatus: row.accreditationStatus,
    city: row.city,
    state: row.state,
    zipCode: row.zipCode,
    country: row.country,
    latitude: row.latitude,
    longitude: row.longitude,
    officialWebsite: row.officialWebsite,
    admissionsUrl: row.admissionsUrl,
    financialAidUrl: row.financialAidUrl,
    academicProgramUrl: row.academicProgramUrl,
    institutionStatus: row.institutionStatus as InstitutionStatus,
    studentPopulation: row.studentPopulation,
    campusEnvironment: row.campusEnvironment,
    predominantDegree: row.predominantDegree,
    avgNetPrice: row.avgNetPrice,
    completionRate: row.completionRate,
    retentionRate: row.retentionRate,
    intendedMajors: row.intendedMajorsJson ?? [],
    legacySchoolId: row.legacySchoolId,
    isPublished: row.isPublished,
    lastVerifiedAt: toIso(row.lastVerifiedAt),
  };
}

function programToRecord(
  row: typeof collegeUniverseAthleticPrograms.$inferSelect,
): CollegeAthleticProgramRecord {
  return {
    id: row.id,
    publicKey: row.publicKey,
    programName: row.programName,
    normalizedProgramName: row.normalizedProgramName,
    sourceProvider: row.sourceProvider as CollegeAthleticProgramRecord["sourceProvider"],
    sourceProgramKey: row.sourceProgramKey,
    institutionId: row.institutionId,
    sport: row.sport,
    genderCategory: row.genderCategory,
    designation: row.designation,
    governingBody: row.governingBody as GoverningBody,
    division: row.division,
    subdivision: row.subdivision,
    conference: row.conference,
    programStatus: row.programStatus as ProgramStatus,
    announcedStartSeason: row.announcedStartSeason,
    lastCompetitionSeason: row.lastCompetitionSeason,
    officialAthleticsUrl: row.officialAthleticsUrl,
    sportPageUrl: row.sportPageUrl,
    staffPageUrl: row.staffPageUrl,
    rosterPageUrl: row.rosterPageUrl,
    schedulePageUrl: row.schedulePageUrl,
    recruitingQuestionnaireUrl: row.recruitingQuestionnaireUrl,
    verificationStatus: row.verificationStatus,
    isPublished: row.isPublished,
    lastVerifiedAt: toIso(row.lastVerifiedAt),
  };
}

function sourceToRecord(
  row: typeof collegeUniverseAthleticProgramSources.$inferSelect,
): CollegeAthleticProgramSourceRecord {
  return {
    id: row.id,
    athleticProgramId: row.athleticProgramId,
    sourceProvider: row.sourceProvider as CollegeAthleticProgramSourceRecord["sourceProvider"],
    sourceProgramKey: row.sourceProgramKey,
    sourceUrl: row.sourceUrl,
    datasetVersion: row.datasetVersion,
    applicableSeason: row.applicableSeason,
    retrievedAt: toIso(row.retrievedAt),
    verifiedAt: toIso(row.verifiedAt),
    evidenceClass: row.evidenceClass as ProgramSourceEvidenceClass,
    confidence: row.confidence,
    sourceStatus: row.sourceStatus,
    metadata: row.metadataJson ?? {},
  };
}

export function createDrizzleCollegeUniverseStore(): CollegeUniverseStore {
  return {
    async listInstitutions() {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const rows = await db.select().from(collegeUniverseInstitutions);
        return rows.map(institutionToRecord);
      }, "collegeUniverse.listInstitutions");
    },
    async listFootballProgramInstitutionPairs() {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const rows = await db
          .select({
            program: collegeUniverseAthleticPrograms,
            institution: collegeUniverseInstitutions,
          })
          .from(collegeUniverseAthleticPrograms)
          .innerJoin(
            collegeUniverseInstitutions,
            eq(
              collegeUniverseAthleticPrograms.institutionId,
              collegeUniverseInstitutions.id,
            ),
          )
          .where(
            and(
              eq(collegeUniverseAthleticPrograms.sport, "football"),
              eq(collegeUniverseAthleticPrograms.isPublished, true),
              eq(collegeUniverseInstitutions.isPublished, true),
              eq(collegeUniverseInstitutions.institutionStatus, "current"),
            ),
          );
        return rows.map((row) => ({
          program: programToRecord(row.program),
          institution: institutionToRecord(row.institution),
        }));
      }, "collegeUniverse.listFootballProgramInstitutionPairs");
    },
    async searchInstitutionsPage(filters, paging) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const conditions = [eq(collegeUniverseInstitutions.isPublished, true)];
        const selectedStates = Array.from(
          new Set((filters.states ?? []).map((state) => state.trim().toUpperCase()).filter(Boolean)),
        );
        if (selectedStates.length > 0) {
          conditions.push(inArray(collegeUniverseInstitutions.state, selectedStates));
        } else if (filters.state?.trim()) {
          conditions.push(eq(collegeUniverseInstitutions.state, filters.state.trim().toUpperCase()));
        }
        if (filters.city?.trim()) {
          conditions.push(eq(collegeUniverseInstitutions.city, filters.city.trim()));
        }
        if (filters.ownershipControl) {
          conditions.push(eq(collegeUniverseInstitutions.ownershipControl, filters.ownershipControl));
        }
        if (filters.institutionType) {
          conditions.push(eq(collegeUniverseInstitutions.institutionType, filters.institutionType));
        }
        if (!filters.includeNonDegreeGranting) {
          conditions.push(eq(collegeUniverseInstitutions.institutionStatus, "current"));
          conditions.push(
            sql`${collegeUniverseInstitutions.officialName} !~* ${TRADE_OR_ADULT_NAME_RE.source}`,
          );
          const athleticsExist = exists(
            db
              .select({ id: collegeUniverseAthleticPrograms.id })
              .from(collegeUniverseAthleticPrograms)
              .where(
                and(
                  eq(
                    collegeUniverseAthleticPrograms.institutionId,
                    collegeUniverseInstitutions.id,
                  ),
                  inArray(collegeUniverseAthleticPrograms.governingBody, [
                    "ncaa",
                    "naia",
                    "njcaa",
                    "cccaa",
                  ]),
                ),
              ),
          );
          // Keep this SQL aligned with isRecruitingRelevantInstitution.
          conditions.push(
            sql`(
              ${athleticsExist}
              or (
                ${collegeUniverseInstitutions.institutionType} in ('two_year', 'four_year')
                and (${collegeUniverseInstitutions.predominantDegree} is null or ${collegeUniverseInstitutions.predominantDegree} <> '1')
                and not (
                  ${collegeUniverseInstitutions.institutionType} = 'four_year'
                  and ${collegeUniverseInstitutions.predominantDegree} = '4'
                  and (${collegeUniverseInstitutions.studentPopulation} is null or ${collegeUniverseInstitutions.studentPopulation} = 0)
                )
              )
            )`,
          );
        }
        const query = filters.query?.trim();
        if (query) {
          const like = `%${query}%`;
          const aliasMatch = exists(
            db
              .select({ id: collegeUniverseAliases.id })
              .from(collegeUniverseAliases)
              .where(
                and(
                  eq(collegeUniverseAliases.institutionId, collegeUniverseInstitutions.id),
                  or(
                    ilike(collegeUniverseAliases.alias, like),
                    ilike(collegeUniverseAliases.normalizedAlias, like),
                  ),
                ),
              ),
          );
          conditions.push(
            or(
              ilike(collegeUniverseInstitutions.officialName, like),
              ilike(collegeUniverseInstitutions.normalizedName, like),
              ilike(collegeUniverseInstitutions.city, like),
              aliasMatch,
              exists(
                db
                  .select({ id: collegeUniverseAthleticPrograms.id })
                  .from(collegeUniverseAthleticPrograms)
                  .where(
                    and(
                      eq(
                        collegeUniverseAthleticPrograms.institutionId,
                        collegeUniverseInstitutions.id,
                      ),
                      or(
                        ilike(collegeUniverseAthleticPrograms.programName, like),
                        ilike(collegeUniverseAthleticPrograms.normalizedProgramName, like),
                      ),
                    ),
                  ),
              ),
            )!,
          );
        }
        if (filters.governingBody || filters.division || filters.sport || (filters.footballStatus && filters.footballStatus !== "any")) {
          const programConds = [eq(collegeUniverseAthleticPrograms.institutionId, collegeUniverseInstitutions.id)];
          if (filters.sport) programConds.push(eq(collegeUniverseAthleticPrograms.sport, filters.sport));
          else programConds.push(eq(collegeUniverseAthleticPrograms.sport, "football"));
          if (filters.governingBody) {
            programConds.push(eq(collegeUniverseAthleticPrograms.governingBody, filters.governingBody));
          }
          if (filters.division) {
            programConds.push(eq(collegeUniverseAthleticPrograms.division, filters.division));
          }
          if (filters.footballStatus === "verified_active") {
            programConds.push(eq(collegeUniverseAthleticPrograms.programStatus, "active"));
            programConds.push(eq(collegeUniverseAthleticPrograms.verificationStatus, "verified"));
          } else if (filters.footballStatus === "returning") {
            programConds.push(eq(collegeUniverseAthleticPrograms.programStatus, "returning"));
          } else if (filters.footballStatus === "inactive") {
            programConds.push(eq(collegeUniverseAthleticPrograms.programStatus, "inactive"));
          } else if (filters.footballStatus === "provisional") {
            programConds.push(eq(collegeUniverseAthleticPrograms.programStatus, "provisional"));
          } else if (filters.footballStatus === "stale") {
            programConds.push(eq(collegeUniverseAthleticPrograms.verificationStatus, "stale"));
          } else if (filters.footballStatus === "discontinued") {
            programConds.push(eq(collegeUniverseAthleticPrograms.programStatus, "discontinued"));
          } else if (filters.footballStatus === "unverified") {
            programConds.push(
              sql`${collegeUniverseAthleticPrograms.verificationStatus} not in ('verified', 'stale')`,
            );
          }
          const programSubquery = db
            .select({ id: collegeUniverseAthleticPrograms.id })
            .from(collegeUniverseAthleticPrograms)
            .where(and(...programConds));
          if (filters.footballStatus === "none") {
            conditions.push(notExists(programSubquery));
          } else {
            conditions.push(exists(programSubquery));
          }
        }
        const where = and(...conditions);
        const [totalRow] = await db
          .select({ value: count() })
          .from(collegeUniverseInstitutions)
          .where(where);
        const rows = await db
          .select({ id: collegeUniverseInstitutions.id })
          .from(collegeUniverseInstitutions)
          .where(where)
          .orderBy(asc(collegeUniverseInstitutions.officialName))
          .limit(paging.pageSize)
          .offset((paging.page - 1) * paging.pageSize);
        return { ids: rows.map((row) => row.id), total: Number(totalRow?.value ?? 0) };
      }, "collegeUniverse.searchInstitutionsPage");
    },
    async searchProgramsPage(filters, paging) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const conditions = [
          eq(collegeUniverseAthleticPrograms.isPublished, true),
          eq(collegeUniverseAthleticPrograms.sport, filters.sport ?? "football"),
          eq(collegeUniverseInstitutions.isPublished, true),
        ];
        const selectedProgramStates = Array.from(
          new Set((filters.states ?? []).map((state) => state.trim().toUpperCase()).filter(Boolean)),
        );
        if (selectedProgramStates.length > 0) {
          conditions.push(inArray(collegeUniverseInstitutions.state, selectedProgramStates));
        } else if (filters.state?.trim()) {
          conditions.push(eq(collegeUniverseInstitutions.state, filters.state.trim().toUpperCase()));
        }
        if (filters.city?.trim()) {
          conditions.push(eq(collegeUniverseInstitutions.city, filters.city.trim()));
        }
        if (filters.ownershipControl) {
          conditions.push(eq(collegeUniverseInstitutions.ownershipControl, filters.ownershipControl));
        }
        if (filters.institutionType) {
          conditions.push(eq(collegeUniverseInstitutions.institutionType, filters.institutionType));
        }
        if (filters.governingBody) {
          conditions.push(eq(collegeUniverseAthleticPrograms.governingBody, filters.governingBody));
        }
        if (filters.division) {
          conditions.push(eq(collegeUniverseAthleticPrograms.division, filters.division));
        }
        if (filters.levels?.length) {
          const requested = new Set(filters.levels);
          const levelConditions: SQL[] = [];
          if (requested.has("college_fbs")) {
            levelConditions.push(
              and(
                eq(collegeUniverseAthleticPrograms.governingBody, "ncaa"),
                eq(collegeUniverseAthleticPrograms.division, "I"),
                eq(collegeUniverseAthleticPrograms.subdivision, "FBS"),
              )!,
            );
          }
          if (requested.has("college_fcs")) {
            levelConditions.push(
              and(
                eq(collegeUniverseAthleticPrograms.governingBody, "ncaa"),
                eq(collegeUniverseAthleticPrograms.division, "I"),
                eq(collegeUniverseAthleticPrograms.subdivision, "FCS"),
              )!,
            );
          }
          if (requested.has("college_d2")) {
            levelConditions.push(
              and(
                eq(collegeUniverseAthleticPrograms.governingBody, "ncaa"),
                eq(collegeUniverseAthleticPrograms.division, "II"),
              )!,
            );
          }
          if (requested.has("college_d3")) {
            levelConditions.push(
              and(
                eq(collegeUniverseAthleticPrograms.governingBody, "ncaa"),
                eq(collegeUniverseAthleticPrograms.division, "III"),
              )!,
            );
          }
          if (requested.has("naia")) {
            levelConditions.push(eq(collegeUniverseAthleticPrograms.governingBody, "naia"));
          }
          if (requested.has("juco")) {
            levelConditions.push(eq(collegeUniverseAthleticPrograms.governingBody, "njcaa"));
          }
          if (requested.has("cccaa")) {
            levelConditions.push(eq(collegeUniverseAthleticPrograms.governingBody, "cccaa"));
          }
          if (levelConditions.length > 0) conditions.push(or(...levelConditions)!);
        }
        if (filters.conference) {
          conditions.push(eq(collegeUniverseAthleticPrograms.conference, filters.conference));
        }
        if (!filters.includeNonDegreeGranting) {
          conditions.push(eq(collegeUniverseInstitutions.institutionStatus, "current"));
          conditions.push(
            sql`${collegeUniverseInstitutions.officialName} !~* ${TRADE_OR_ADULT_NAME_RE.source}`,
          );
        }
        const query = filters.query?.trim();
        if (query) {
          const like = `%${query}%`;
          const aliasMatch = exists(
            db
              .select({ id: collegeUniverseAliases.id })
              .from(collegeUniverseAliases)
              .where(
                and(
                  eq(collegeUniverseAliases.institutionId, collegeUniverseInstitutions.id),
                  or(
                    ilike(collegeUniverseAliases.alias, like),
                    ilike(collegeUniverseAliases.normalizedAlias, like),
                  ),
                ),
              ),
          );
          const sourceKeyMatch = exists(
            db
              .select({ id: collegeUniverseAthleticProgramSources.id })
              .from(collegeUniverseAthleticProgramSources)
              .where(
                and(
                  eq(
                    collegeUniverseAthleticProgramSources.athleticProgramId,
                    collegeUniverseAthleticPrograms.id,
                  ),
                  or(
                    ilike(collegeUniverseAthleticProgramSources.sourceProgramKey, like),
                    ilike(collegeUniverseAthleticProgramSources.sourceProvider, like),
                  ),
                ),
              ),
          );
          const directProgramMatch = or(
            ilike(collegeUniverseAthleticPrograms.programName, like),
            ilike(collegeUniverseAthleticPrograms.normalizedProgramName, like),
            ilike(collegeUniverseAthleticPrograms.sourceProgramKey, like),
            sourceKeyMatch,
          )!;
          const siblingProgramMatch = db
            .select({ id: siblingFootballPrograms.id })
            .from(siblingFootballPrograms)
            .where(
              and(
                eq(
                  siblingFootballPrograms.institutionId,
                  collegeUniverseInstitutions.id,
                ),
                eq(siblingFootballPrograms.sport, filters.sport ?? "football"),
                eq(siblingFootballPrograms.isPublished, true),
                or(
                  ilike(siblingFootballPrograms.programName, like),
                  ilike(siblingFootballPrograms.normalizedProgramName, like),
                ),
              ),
            );
          const institutionMatch = or(
            ilike(collegeUniverseInstitutions.officialName, like),
            ilike(collegeUniverseInstitutions.normalizedName, like),
            ilike(collegeUniverseInstitutions.city, like),
            ilike(collegeUniverseInstitutions.state, like),
            aliasMatch,
          )!;
          conditions.push(
            or(
              directProgramMatch,
              and(notExists(siblingProgramMatch), institutionMatch),
            )!,
          );
        }
        const status = filters.footballStatus;
        if (status === "verified_active") {
          conditions.push(eq(collegeUniverseAthleticPrograms.programStatus, "active"));
          conditions.push(eq(collegeUniverseAthleticPrograms.verificationStatus, "verified"));
        } else if (status === "returning") {
          conditions.push(eq(collegeUniverseAthleticPrograms.programStatus, "returning"));
        } else if (status === "inactive") {
          conditions.push(eq(collegeUniverseAthleticPrograms.programStatus, "inactive"));
        } else if (status === "provisional") {
          conditions.push(eq(collegeUniverseAthleticPrograms.programStatus, "provisional"));
        } else if (status === "stale") {
          conditions.push(eq(collegeUniverseAthleticPrograms.verificationStatus, "stale"));
        } else if (status === "discontinued") {
          conditions.push(eq(collegeUniverseAthleticPrograms.programStatus, "discontinued"));
        } else if (status === "unverified") {
          conditions.push(sql`${collegeUniverseAthleticPrograms.verificationStatus} not in ('verified', 'stale')`);
        } else if (status === "none") {
          conditions.push(sql`false`);
        }
        const where = and(...conditions);
        const [totalRow] = await db
          .select({ value: count() })
          .from(collegeUniverseAthleticPrograms)
          .innerJoin(
            collegeUniverseInstitutions,
            eq(collegeUniverseAthleticPrograms.institutionId, collegeUniverseInstitutions.id),
          )
          .where(where);
        const rows = await db
          .select({
            programId: collegeUniverseAthleticPrograms.id,
            institutionId: collegeUniverseInstitutions.id,
          })
          .from(collegeUniverseAthleticPrograms)
          .innerJoin(
            collegeUniverseInstitutions,
            eq(collegeUniverseAthleticPrograms.institutionId, collegeUniverseInstitutions.id),
          )
          .where(where)
          .orderBy(
            asc(collegeUniverseAthleticPrograms.programName),
            asc(collegeUniverseInstitutions.officialName),
          )
          .limit(paging.pageSize)
          .offset((paging.page - 1) * paging.pageSize);
        return { hits: rows, total: Number(totalRow?.value ?? 0) };
      }, "collegeUniverse.searchProgramsPage");
    },
    async getInstitutionByPublicKey(publicKey) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [row] = await db
          .select()
          .from(collegeUniverseInstitutions)
          .where(eq(collegeUniverseInstitutions.publicKey, publicKey))
          .limit(1);
        return row ? institutionToRecord(row) : null;
      }, "collegeUniverse.getInstitutionByPublicKey");
    },
    async getInstitutionById(id) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [row] = await db
          .select()
          .from(collegeUniverseInstitutions)
          .where(eq(collegeUniverseInstitutions.id, id))
          .limit(1);
        return row ? institutionToRecord(row) : null;
      }, "collegeUniverse.getInstitutionById");
    },
    async upsertInstitution(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const publicKey = institutionPublicKey(input);
        const [existing] = await db
          .select()
          .from(collegeUniverseInstitutions)
          .where(eq(collegeUniverseInstitutions.publicKey, publicKey))
          .limit(1);
        const now = new Date();
        if (existing) {
          const [row] = await db
            .update(collegeUniverseInstitutions)
            .set({
              officialName: input.officialName,
              normalizedName: normalizeInstitutionName(input.officialName),
              ipedsUnitid: input.ipedsUnitid ?? existing.ipedsUnitid,
              scorecardId: input.scorecardId ?? existing.scorecardId,
              opeid: input.opeid ?? existing.opeid,
              federalSchoolCode: input.federalSchoolCode ?? existing.federalSchoolCode,
              institutionType: input.institutionType ?? existing.institutionType,
              ownershipControl: input.ownershipControl ?? existing.ownershipControl,
              degreeLevelsJson: input.degreeLevels ?? existing.degreeLevelsJson,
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
              intendedMajorsJson: input.intendedMajors ?? existing.intendedMajorsJson,
              isPublished: input.isPublished ?? existing.isPublished,
              lastVerifiedAt: parseDate(input.lastVerifiedAt) ?? existing.lastVerifiedAt,
              updatedAt: now,
            })
            .where(eq(collegeUniverseInstitutions.id, existing.id))
            .returning();
          return { record: institutionToRecord(row), created: false };
        }
        const [row] = await db
          .insert(collegeUniverseInstitutions)
          .values({
            publicKey,
            ipedsUnitid: input.ipedsUnitid ?? null,
            scorecardId: input.scorecardId ?? null,
            opeid: input.opeid ?? null,
            federalSchoolCode: input.federalSchoolCode ?? null,
            officialName: input.officialName,
            normalizedName: normalizeInstitutionName(input.officialName),
            institutionType: input.institutionType ?? null,
            ownershipControl: input.ownershipControl ?? null,
            degreeLevelsJson: input.degreeLevels ?? [],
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
            institutionStatus: input.institutionStatus ?? "current",
            studentPopulation: input.studentPopulation ?? null,
            campusEnvironment: input.campusEnvironment ?? null,
            predominantDegree: input.predominantDegree ?? null,
            avgNetPrice: input.avgNetPrice ?? null,
            completionRate: input.completionRate ?? null,
            retentionRate: input.retentionRate ?? null,
            intendedMajorsJson: input.intendedMajors ?? [],
            isPublished: input.isPublished ?? true,
            lastVerifiedAt: parseDate(input.lastVerifiedAt ?? null),
          })
          .returning();
        return { record: institutionToRecord(row), created: true };
      }, "collegeUniverse.upsertInstitution");
    },
    async listAliases(institutionId) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const rows = institutionId
          ? await db
              .select()
              .from(collegeUniverseAliases)
              .where(eq(collegeUniverseAliases.institutionId, institutionId))
          : await db.select().from(collegeUniverseAliases);
        return rows.map((row) => ({
          id: row.id,
          institutionId: row.institutionId,
          alias: row.alias,
          normalizedAlias: row.normalizedAlias,
          aliasKind: row.aliasKind,
          reviewed: row.reviewed,
        } satisfies CollegeAliasRecord));
      }, "collegeUniverse.listAliases");
    },
    async addAlias(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const normalized = normalizeAlias(input.alias);
        const [existing] = await db
          .select()
          .from(collegeUniverseAliases)
          .where(
            and(
              eq(collegeUniverseAliases.institutionId, input.institutionId),
              eq(collegeUniverseAliases.normalizedAlias, normalized),
            ),
          )
          .limit(1);
        if (existing) {
          return {
            record: {
              id: existing.id,
              institutionId: existing.institutionId,
              alias: existing.alias,
              normalizedAlias: existing.normalizedAlias,
              aliasKind: existing.aliasKind,
              reviewed: existing.reviewed,
            },
            created: false,
          };
        }
        const [row] = await db
          .insert(collegeUniverseAliases)
          .values({
            institutionId: input.institutionId,
            alias: input.alias,
            normalizedAlias: normalized,
            aliasKind: input.aliasKind ?? "common_name",
            reviewed: input.reviewed ?? false,
          })
          .returning();
        return {
          record: {
            id: row.id,
            institutionId: row.institutionId,
            alias: row.alias,
            normalizedAlias: row.normalizedAlias,
            aliasKind: row.aliasKind,
            reviewed: row.reviewed,
          },
          created: true,
        };
      }, "collegeUniverse.addAlias");
    },
    async listCampuses(institutionId) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const rows = institutionId
          ? await db
              .select()
              .from(collegeUniverseCampuses)
              .where(eq(collegeUniverseCampuses.institutionId, institutionId))
          : await db.select().from(collegeUniverseCampuses);
        return rows.map((row) => ({
          id: row.id,
          institutionId: row.institutionId,
          campusName: row.campusName,
          campusKind: row.campusKind as CollegeCampusRecord["campusKind"],
          city: row.city,
          state: row.state,
          country: row.country,
          latitude: row.latitude,
          longitude: row.longitude,
          source: row.source,
          campusStatus: row.campusStatus,
        }));
      }, "collegeUniverse.listCampuses");
    },
    async upsertCampus(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [existing] = await db
          .select()
          .from(collegeUniverseCampuses)
          .where(
            and(
              eq(collegeUniverseCampuses.institutionId, input.institutionId),
              eq(collegeUniverseCampuses.campusName, input.campusName),
            ),
          )
          .limit(1);
        if (existing) {
          const [row] = await db
            .update(collegeUniverseCampuses)
            .set({
              campusKind: input.campusKind ?? existing.campusKind,
              city: input.city ?? existing.city,
              state: input.state ?? existing.state,
              source: input.source,
              campusStatus: input.campusStatus ?? existing.campusStatus,
              updatedAt: new Date(),
            })
            .where(eq(collegeUniverseCampuses.id, existing.id))
            .returning();
          return {
            record: {
              id: row.id,
              institutionId: row.institutionId,
              campusName: row.campusName,
              campusKind: row.campusKind as CollegeCampusRecord["campusKind"],
              city: row.city,
              state: row.state,
              country: row.country,
              latitude: row.latitude,
              longitude: row.longitude,
              source: row.source,
              campusStatus: row.campusStatus,
            },
            created: false,
          };
        }
        const [row] = await db
          .insert(collegeUniverseCampuses)
          .values({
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
          })
          .returning();
        return {
          record: {
            id: row.id,
            institutionId: row.institutionId,
            campusName: row.campusName,
            campusKind: row.campusKind as CollegeCampusRecord["campusKind"],
            city: row.city,
            state: row.state,
            country: row.country,
            latitude: row.latitude,
            longitude: row.longitude,
            source: row.source,
            campusStatus: row.campusStatus,
          },
          created: true,
        };
      }, "collegeUniverse.upsertCampus");
    },
    async listMemberships(institutionId) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const rows = institutionId
          ? await db
              .select()
              .from(collegeUniverseMemberships)
              .where(eq(collegeUniverseMemberships.institutionId, institutionId))
          : await db.select().from(collegeUniverseMemberships);
        return rows.map((row) => ({
          id: row.id,
          institutionId: row.institutionId,
          governingBody: row.governingBody as GoverningBody,
          division: row.division,
          subdivision: row.subdivision,
          conference: row.conference,
          membershipStatus: row.membershipStatus,
          provisionalOrReclassifying: row.provisionalOrReclassifying,
          effectiveStart: row.effectiveStart,
          effectiveEnd: row.effectiveEnd,
          source: row.source,
          lastVerifiedAt: toIso(row.lastVerifiedAt),
        } satisfies CollegeMembershipRecord));
      }, "collegeUniverse.listMemberships");
    },
    async upsertMembership(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [existing] = await db
          .select()
          .from(collegeUniverseMemberships)
          .where(
            and(
              eq(collegeUniverseMemberships.institutionId, input.institutionId),
              eq(collegeUniverseMemberships.governingBody, input.governingBody),
              eq(collegeUniverseMemberships.membershipStatus, input.membershipStatus ?? "active"),
            ),
          )
          .limit(1);
        if (existing) {
          const [row] = await db
            .update(collegeUniverseMemberships)
            .set({
              division: input.division ?? existing.division,
              subdivision: input.subdivision ?? existing.subdivision,
              conference: input.conference ?? existing.conference,
              provisionalOrReclassifying:
                input.provisionalOrReclassifying ?? existing.provisionalOrReclassifying,
              source: input.source,
              lastVerifiedAt: parseDate(input.lastVerifiedAt) ?? existing.lastVerifiedAt,
              updatedAt: new Date(),
            })
            .where(eq(collegeUniverseMemberships.id, existing.id))
            .returning();
          return {
            record: {
              id: row.id,
              institutionId: row.institutionId,
              governingBody: row.governingBody as GoverningBody,
              division: row.division,
              subdivision: row.subdivision,
              conference: row.conference,
              membershipStatus: row.membershipStatus,
              provisionalOrReclassifying: row.provisionalOrReclassifying,
              effectiveStart: row.effectiveStart,
              effectiveEnd: row.effectiveEnd,
              source: row.source,
              lastVerifiedAt: toIso(row.lastVerifiedAt),
            },
            created: false,
          };
        }
        const [row] = await db
          .insert(collegeUniverseMemberships)
          .values({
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
            lastVerifiedAt: parseDate(input.lastVerifiedAt ?? null),
          })
          .returning();
        return {
          record: {
            id: row.id,
            institutionId: row.institutionId,
            governingBody: row.governingBody as GoverningBody,
            division: row.division,
            subdivision: row.subdivision,
            conference: row.conference,
            membershipStatus: row.membershipStatus,
            provisionalOrReclassifying: row.provisionalOrReclassifying,
            effectiveStart: row.effectiveStart,
            effectiveEnd: row.effectiveEnd,
            source: row.source,
            lastVerifiedAt: toIso(row.lastVerifiedAt),
          },
          created: true,
        };
      }, "collegeUniverse.upsertMembership");
    },
    async listPrograms(filters) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const rows = await db.select().from(collegeUniverseAthleticPrograms);
        return rows
          .filter((row) => !filters?.sport || row.sport === filters.sport)
          .filter((row) => !filters?.institutionId || row.institutionId === filters.institutionId)
          .filter((row) => !filters?.publishedOnly || row.isPublished)
          .map(programToRecord);
      }, "collegeUniverse.listPrograms");
    },
    async getProgramByPublicKey(publicKey) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [row] = await db
          .select()
          .from(collegeUniverseAthleticPrograms)
          .where(eq(collegeUniverseAthleticPrograms.publicKey, publicKey))
          .limit(1);
        return row ? programToRecord(row) : null;
      }, "collegeUniverse.getProgramByPublicKey");
    },
    async getProgramById(id) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [row] = await db
          .select()
          .from(collegeUniverseAthleticPrograms)
          .where(eq(collegeUniverseAthleticPrograms.id, id))
          .limit(1);
        return row ? programToRecord(row) : null;
      }, "collegeUniverse.getProgramById");
    },
    async upsertProgram(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [institution] = await db
          .select()
          .from(collegeUniverseInstitutions)
          .where(eq(collegeUniverseInstitutions.id, input.institutionId))
          .limit(1);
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
        const candidates = await db
          .select()
          .from(collegeUniverseAthleticPrograms)
          .where(
            and(
              eq(collegeUniverseAthleticPrograms.institutionId, input.institutionId),
              eq(collegeUniverseAthleticPrograms.sport, sport),
              eq(collegeUniverseAthleticPrograms.genderCategory, genderCategory),
              eq(collegeUniverseAthleticPrograms.designation, designation),
            ),
          );
        let mappedProgramId: string | null = null;
        if (input.sourceProvider && input.sourceProgramKey) {
          try {
            const [mapping] = await db
              .select()
              .from(collegeUniverseAthleticProgramSources)
              .where(
                and(
                  eq(collegeUniverseAthleticProgramSources.sourceProvider, input.sourceProvider),
                  eq(collegeUniverseAthleticProgramSources.sourceProgramKey, input.sourceProgramKey),
                ),
              )
              .limit(1);
            mappedProgramId = mapping?.athleticProgramId ?? null;
          } catch (error) {
            if (!isMissingSchemaError(error)) throw error;
          }
        }
        const existing =
          (mappedProgramId
            ? candidates.find((row) => row.id === mappedProgramId)
            : undefined) ??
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
              governingBody: existing.governingBody as GoverningBody,
              division: existing.division,
              subdivision: existing.subdivision,
              conference: existing.conference,
              programStatus: existing.programStatus as ProgramStatus,
              verificationStatus: existing.verificationStatus,
              lastVerifiedAt: toIso(existing.lastVerifiedAt),
              preferredSourceProvider: existing.sourceProvider,
            },
            incoming: {
              provider: input.sourceProvider ?? (existing.sourceProvider as CollegeAthleticProgramRecord["sourceProvider"]) ?? "legacy_public_registry",
              governingBody: input.governingBody,
              division: input.division ?? null,
              subdivision: input.subdivision ?? null,
              conference: input.conference ?? null,
              programStatus: input.programStatus ?? (existing.programStatus as ProgramStatus),
              verificationStatus: input.verificationStatus ?? existing.verificationStatus,
              lastVerifiedAt: input.lastVerifiedAt ?? null,
            },
          });
          const [row] = await db
            .update(collegeUniverseAthleticPrograms)
            .set({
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
              lastVerifiedAt: parseDate(merged.lastVerifiedAt) ?? existing.lastVerifiedAt,
              updatedAt: new Date(),
            })
            .where(eq(collegeUniverseAthleticPrograms.id, existing.id))
            .returning();
          return { record: programToRecord(row), created: false };
        }
        const [row] = await db
          .insert(collegeUniverseAthleticPrograms)
          .values({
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
            lastVerifiedAt: parseDate(input.lastVerifiedAt ?? null),
          })
          .returning();
        return { record: programToRecord(row), created: true };
      }, "collegeUniverse.upsertProgram");
    },
    async listProgramSources(filters) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const rows = await db.select().from(collegeUniverseAthleticProgramSources);
        return rows
          .filter((row) => !filters?.programId || row.athleticProgramId === filters.programId)
          .filter((row) => !filters?.sourceProvider || row.sourceProvider === filters.sourceProvider)
          .filter(
            (row) => !filters?.sourceProgramKey || row.sourceProgramKey === filters.sourceProgramKey,
          )
          .map(sourceToRecord);
      }, "collegeUniverse.listProgramSources");
    },
    async getProgramSourceByIdentity(sourceProvider, sourceProgramKey) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [row] = await db
          .select()
          .from(collegeUniverseAthleticProgramSources)
          .where(
            and(
              eq(collegeUniverseAthleticProgramSources.sourceProvider, sourceProvider),
              eq(collegeUniverseAthleticProgramSources.sourceProgramKey, sourceProgramKey),
            ),
          )
          .limit(1);
        return row ? sourceToRecord(row) : null;
      }, "collegeUniverse.getProgramSourceByIdentity");
    },
    async upsertProgramSource(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [existing] = await db
          .select()
          .from(collegeUniverseAthleticProgramSources)
          .where(
            and(
              eq(collegeUniverseAthleticProgramSources.sourceProvider, input.sourceProvider),
              eq(collegeUniverseAthleticProgramSources.sourceProgramKey, input.sourceProgramKey),
            ),
          )
          .limit(1);
        if (existing) {
          const [row] = await db
            .update(collegeUniverseAthleticProgramSources)
            .set({
              sourceUrl: input.sourceUrl ?? existing.sourceUrl,
              datasetVersion: input.datasetVersion ?? existing.datasetVersion,
              applicableSeason: input.applicableSeason ?? existing.applicableSeason,
              retrievedAt: parseDate(input.retrievedAt) ?? existing.retrievedAt,
              verifiedAt: parseDate(input.verifiedAt) ?? existing.verifiedAt,
              evidenceClass: input.evidenceClass ?? existing.evidenceClass,
              confidence: input.confidence ?? existing.confidence,
              sourceStatus: input.sourceStatus ?? existing.sourceStatus,
              metadataJson: input.metadata ?? existing.metadataJson,
              updatedAt: new Date(),
            })
            .where(eq(collegeUniverseAthleticProgramSources.id, existing.id))
            .returning();
          return { record: sourceToRecord(row), created: false };
        }
        const [row] = await db
          .insert(collegeUniverseAthleticProgramSources)
          .values({
            athleticProgramId: input.athleticProgramId,
            sourceProvider: input.sourceProvider,
            sourceProgramKey: input.sourceProgramKey,
            sourceUrl: input.sourceUrl ?? null,
            datasetVersion: input.datasetVersion ?? null,
            applicableSeason: input.applicableSeason ?? null,
            retrievedAt: parseDate(input.retrievedAt),
            verifiedAt: parseDate(input.verifiedAt),
            evidenceClass: input.evidenceClass ?? "official_bulk",
            confidence: input.confidence ?? "medium",
            sourceStatus: input.sourceStatus ?? "active",
            metadataJson: input.metadata ?? {},
          })
          .returning();
        return { record: sourceToRecord(row), created: true };
      }, "collegeUniverse.upsertProgramSource");
    },
    async listSeasons(programId) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const rows = programId
          ? await db
              .select()
              .from(collegeUniverseProgramSeasons)
              .where(eq(collegeUniverseProgramSeasons.programId, programId))
          : await db.select().from(collegeUniverseProgramSeasons);
        return rows.map((row) => ({
          id: row.id,
          programId: row.programId,
          season: row.season,
          activeThatSeason: row.activeThatSeason,
          division: row.division,
          conference: row.conference,
          headCoach: row.headCoach,
          scheduleStatus: row.scheduleStatus,
          rosterStatus: row.rosterStatus,
          competitionRecord: row.competitionRecord,
          source: row.source,
        } satisfies CollegeProgramSeasonRecord));
      }, "collegeUniverse.listSeasons");
    },
    async upsertSeason(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [existing] = await db
          .select()
          .from(collegeUniverseProgramSeasons)
          .where(
            and(
              eq(collegeUniverseProgramSeasons.programId, input.programId),
              eq(collegeUniverseProgramSeasons.season, input.season),
            ),
          )
          .limit(1);
        if (existing) {
          const [row] = await db
            .update(collegeUniverseProgramSeasons)
            .set({
              activeThatSeason: input.activeThatSeason ?? existing.activeThatSeason,
              division: input.division ?? existing.division,
              conference: input.conference ?? existing.conference,
              headCoach: input.headCoach ?? existing.headCoach,
              scheduleStatus: input.scheduleStatus ?? existing.scheduleStatus,
              rosterStatus: input.rosterStatus ?? existing.rosterStatus,
              competitionRecord: input.competitionRecord ?? existing.competitionRecord,
              source: input.source,
              updatedAt: new Date(),
            })
            .where(eq(collegeUniverseProgramSeasons.id, existing.id))
            .returning();
          return {
            record: {
              id: row.id,
              programId: row.programId,
              season: row.season,
              activeThatSeason: row.activeThatSeason,
              division: row.division,
              conference: row.conference,
              headCoach: row.headCoach,
              scheduleStatus: row.scheduleStatus,
              rosterStatus: row.rosterStatus,
              competitionRecord: row.competitionRecord,
              source: row.source,
            },
            created: false,
          };
        }
        const [row] = await db
          .insert(collegeUniverseProgramSeasons)
          .values({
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
          })
          .returning();
        return {
          record: {
            id: row.id,
            programId: row.programId,
            season: row.season,
            activeThatSeason: row.activeThatSeason,
            division: row.division,
            conference: row.conference,
            headCoach: row.headCoach,
            scheduleStatus: row.scheduleStatus,
            rosterStatus: row.rosterStatus,
            competitionRecord: row.competitionRecord,
            source: row.source,
          },
          created: true,
        };
      }, "collegeUniverse.upsertSeason");
    },
    async listFacts(filters) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const rows = await db.select().from(collegeUniverseSourceFacts);
        return rows
          .filter((row) => !filters?.institutionId || row.institutionId === filters.institutionId)
          .filter((row) => !filters?.programId || row.programId === filters.programId)
          .map((row) => ({
            id: row.id,
            institutionId: row.institutionId,
            programId: row.programId,
            provider: row.provider as CollegeSourceFactRecord["provider"],
            sourceUrl: row.sourceUrl,
            sourceTitle: row.sourceTitle,
            retrievedAt: toIso(row.retrievedAt) ?? "",
            applicableDataYear: row.applicableDataYear,
            applicableSeason: row.applicableSeason,
            effectiveDate: row.effectiveDate,
            confidence: row.confidence,
            reviewStatus: row.reviewStatus,
            staleAt: toIso(row.staleAt),
            ingestionJobId: row.ingestionJobId,
            factKind: row.factKind,
            factKey: row.factKey,
            factValue: row.factValueJson,
            correctionOfFactId: row.correctionOfFactId,
            idempotencyKey: row.idempotencyKey,
          }));
      }, "collegeUniverse.listFacts");
    },
    async insertFact(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [existing] = await db
          .select()
          .from(collegeUniverseSourceFacts)
          .where(eq(collegeUniverseSourceFacts.idempotencyKey, input.idempotencyKey))
          .limit(1);
        if (existing) {
          return {
            record: {
              id: existing.id,
              institutionId: existing.institutionId,
              programId: existing.programId,
              provider: existing.provider as CollegeSourceFactRecord["provider"],
              sourceUrl: existing.sourceUrl,
              sourceTitle: existing.sourceTitle,
              retrievedAt: toIso(existing.retrievedAt) ?? "",
              applicableDataYear: existing.applicableDataYear,
              applicableSeason: existing.applicableSeason,
              effectiveDate: existing.effectiveDate,
              confidence: existing.confidence,
              reviewStatus: existing.reviewStatus,
              staleAt: toIso(existing.staleAt),
              ingestionJobId: existing.ingestionJobId,
              factKind: existing.factKind,
              factKey: existing.factKey,
              factValue: existing.factValueJson,
              correctionOfFactId: existing.correctionOfFactId,
              idempotencyKey: existing.idempotencyKey,
            },
            created: false,
          };
        }
        const [row] = await db
          .insert(collegeUniverseSourceFacts)
          .values({
            institutionId: input.institutionId,
            programId: input.programId,
            provider: input.provider,
            sourceUrl: input.sourceUrl,
            sourceTitle: input.sourceTitle,
            retrievedAt: parseDate(input.retrievedAt) ?? new Date(),
            applicableDataYear: input.applicableDataYear,
            applicableSeason: input.applicableSeason,
            effectiveDate: input.effectiveDate,
            confidence: input.confidence,
            reviewStatus: input.reviewStatus,
            staleAt: parseDate(input.staleAt),
            ingestionJobId: input.ingestionJobId,
            factKind: input.factKind,
            factKey: input.factKey,
            factValueJson: input.factValue,
            correctionOfFactId: input.correctionOfFactId,
            idempotencyKey: input.idempotencyKey,
          })
          .returning();
        return {
          record: {
            id: row.id,
            institutionId: row.institutionId,
            programId: row.programId,
            provider: row.provider as CollegeSourceFactRecord["provider"],
            sourceUrl: row.sourceUrl,
            sourceTitle: row.sourceTitle,
            retrievedAt: toIso(row.retrievedAt) ?? "",
            applicableDataYear: row.applicableDataYear,
            applicableSeason: row.applicableSeason,
            effectiveDate: row.effectiveDate,
            confidence: row.confidence,
            reviewStatus: row.reviewStatus,
            staleAt: toIso(row.staleAt),
            ingestionJobId: row.ingestionJobId,
            factKind: row.factKind,
            factKey: row.factKey,
            factValue: row.factValueJson,
            correctionOfFactId: row.correctionOfFactId,
            idempotencyKey: row.idempotencyKey,
          },
          created: true,
        };
      }, "collegeUniverse.insertFact");
    },
    async markFactReviewedCorrection(factId, nowIso) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        await db
          .update(collegeUniverseSourceFacts)
          .set({
            reviewStatus: "reviewed_correction",
            retrievedAt: parseDate(nowIso) ?? new Date(),
            updatedAt: new Date(),
          })
          .where(eq(collegeUniverseSourceFacts.id, factId));
      }, "collegeUniverse.markFactReviewedCorrection");
    },
    async listExceptions(status) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const rows = status
          ? await db
              .select()
              .from(collegeUniverseReconciliationExceptions)
              .where(eq(collegeUniverseReconciliationExceptions.status, status))
          : await db.select().from(collegeUniverseReconciliationExceptions);
        return rows.map((row) => ({
          id: row.id,
          exceptionKind: row.exceptionKind as CollegeReconciliationExceptionRecord["exceptionKind"],
          title: row.title,
          detail: row.detail,
          provider: row.provider,
          sourceUrl: row.sourceUrl,
          institutionId: row.institutionId,
          programId: row.programId,
          payload: row.payloadJson ?? {},
          status: row.status,
          ingestionJobId: row.ingestionJobId,
        }));
      }, "collegeUniverse.listExceptions");
    },
    async insertException(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [row] = await db
          .insert(collegeUniverseReconciliationExceptions)
          .values({
            exceptionKind: input.exceptionKind,
            title: input.title,
            detail: input.detail ?? "",
            provider: input.provider ?? null,
            sourceUrl: input.sourceUrl ?? null,
            institutionId: input.institutionId ?? null,
            programId: input.programId ?? null,
            payloadJson: input.payload ?? {},
            status: input.status ?? "open",
            ingestionJobId: input.ingestionJobId ?? null,
          })
          .returning();
        return {
          id: row.id,
          exceptionKind: row.exceptionKind as CollegeReconciliationExceptionRecord["exceptionKind"],
          title: row.title,
          detail: row.detail,
          provider: row.provider,
          sourceUrl: row.sourceUrl,
          institutionId: row.institutionId,
          programId: row.programId,
          payload: row.payloadJson ?? {},
          status: row.status,
          ingestionJobId: row.ingestionJobId,
        };
      }, "collegeUniverse.insertException");
    },
    async updateException(id, patch) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [row] = await db
          .update(collegeUniverseReconciliationExceptions)
          .set({
            ...(patch.status !== undefined ? { status: patch.status } : {}),
            ...(patch.detail !== undefined ? { detail: patch.detail } : {}),
            ...(patch.institutionId !== undefined ? { institutionId: patch.institutionId } : {}),
            ...(patch.programId !== undefined ? { programId: patch.programId } : {}),
            ...(patch.payload !== undefined ? { payloadJson: patch.payload } : {}),
            updatedAt: new Date(),
          })
          .where(eq(collegeUniverseReconciliationExceptions.id, id))
          .returning();
        if (!row) return null;
        return {
          id: row.id,
          exceptionKind: row.exceptionKind as CollegeReconciliationExceptionRecord["exceptionKind"],
          title: row.title,
          detail: row.detail,
          provider: row.provider,
          sourceUrl: row.sourceUrl,
          institutionId: row.institutionId,
          programId: row.programId,
          payload: row.payloadJson ?? {},
          status: row.status,
          ingestionJobId: row.ingestionJobId,
        };
      }, "collegeUniverse.updateException");
    },
    async createJob(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [row] = await db
          .insert(collegeUniverseImportJobs)
          .values({
            provider: input.provider,
            sourceVersion: input.sourceVersion,
            dryRun: input.dryRun,
            status: "queued",
          })
          .returning();
        return {
          id: row.id,
          provider: row.provider as CollegeImportJobRecord["provider"],
          sourceVersion: row.sourceVersion,
          status: row.status,
          dryRun: row.dryRun,
          cursor: row.cursorJson ?? {},
          summary: row.summaryJson ?? {},
          startedAt: toIso(row.startedAt),
          finishedAt: toIso(row.finishedAt),
        };
      }, "collegeUniverse.createJob");
    },
    async updateJob(id, patch) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [row] = await db
          .update(collegeUniverseImportJobs)
          .set({
            status: patch.status,
            cursorJson: patch.cursor,
            summaryJson: patch.summary,
            startedAt: parseDate(patch.startedAt ?? null) ?? undefined,
            finishedAt: parseDate(patch.finishedAt ?? null) ?? undefined,
            updatedAt: new Date(),
          })
          .where(eq(collegeUniverseImportJobs.id, id))
          .returning();
        if (!row) return null;
        return {
          id: row.id,
          provider: row.provider as CollegeImportJobRecord["provider"],
          sourceVersion: row.sourceVersion,
          status: row.status,
          dryRun: row.dryRun,
          cursor: row.cursorJson ?? {},
          summary: row.summaryJson ?? {},
          startedAt: toIso(row.startedAt),
          finishedAt: toIso(row.finishedAt),
        };
      }, "collegeUniverse.updateJob");
    },
    async getJob(id) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [row] = await db
          .select()
          .from(collegeUniverseImportJobs)
          .where(eq(collegeUniverseImportJobs.id, id))
          .limit(1);
        if (!row) return null;
        return {
          id: row.id,
          provider: row.provider as CollegeImportJobRecord["provider"],
          sourceVersion: row.sourceVersion,
          status: row.status,
          dryRun: row.dryRun,
          cursor: row.cursorJson ?? {},
          summary: row.summaryJson ?? {},
          startedAt: toIso(row.startedAt),
          finishedAt: toIso(row.finishedAt),
        };
      }, "collegeUniverse.getJob");
    },
    async saveSnapshot(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [existing] = await db
          .select()
          .from(collegeUniverseImportSnapshots)
          .where(
            and(
              eq(collegeUniverseImportSnapshots.jobId, input.jobId),
              eq(collegeUniverseImportSnapshots.pageToken, input.pageToken),
            ),
          )
          .limit(1);
        if (existing) return { created: false };
        await db.insert(collegeUniverseImportSnapshots).values({
          jobId: input.jobId,
          provider: input.provider,
          pageToken: input.pageToken,
          payloadJson: input.payload,
        });
        return { created: true };
      }, "collegeUniverse.saveSnapshot");
    },
    async listSnapshots(jobId) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const rows = await db
          .select()
          .from(collegeUniverseImportSnapshots)
          .where(eq(collegeUniverseImportSnapshots.jobId, jobId));
        return rows.map((row) => ({ pageToken: row.pageToken, payload: row.payloadJson }));
      }, "collegeUniverse.listSnapshots");
    },
    async saveResearch(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const identity = researchIdentity(input);
        const scope = identity.athleteId
          ? and(
              eq(collegeUniverseResearchSaves.athleteId, identity.athleteId),
              eq(collegeUniverseResearchSaves.institutionPublicKey, identity.institutionPublicKey),
              eq(collegeUniverseResearchSaves.listKind, identity.listKind),
            )
          : and(
              eq(collegeUniverseResearchSaves.ownerSubject, identity.ownerSubject),
              eq(collegeUniverseResearchSaves.institutionPublicKey, identity.institutionPublicKey),
              eq(collegeUniverseResearchSaves.listKind, identity.listKind),
              isNull(collegeUniverseResearchSaves.athleteId),
            );
        const [existing] = await db
          .select()
          .from(collegeUniverseResearchSaves)
          .where(scope)
          .limit(1);
        if (existing) {
          return { record: mapResearchSave(existing), created: false };
        }
        try {
          const [row] = await db
            .insert(collegeUniverseResearchSaves)
            .values({
              ownerSubject: identity.ownerSubject,
              athleteId: identity.athleteId,
              institutionPublicKey: identity.institutionPublicKey,
              listKind: identity.listKind,
            })
            .returning();
          return { record: mapResearchSave(row), created: true };
        } catch (error) {
          if (!isUniqueViolation(error)) throw error;
          const [row] = await db
            .select()
            .from(collegeUniverseResearchSaves)
            .where(scope)
            .limit(1);
          if (!row) throw error;
          return { record: mapResearchSave(row), created: false };
        }
      }, "collegeUniverse.saveResearch");
    },
    async deleteResearch(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const identity = researchIdentity(input);
        const scope = identity.athleteId
          ? and(
              eq(collegeUniverseResearchSaves.ownerSubject, identity.ownerSubject),
              eq(collegeUniverseResearchSaves.athleteId, identity.athleteId),
              eq(collegeUniverseResearchSaves.institutionPublicKey, identity.institutionPublicKey),
              eq(collegeUniverseResearchSaves.listKind, identity.listKind),
            )
          : and(
              eq(collegeUniverseResearchSaves.ownerSubject, identity.ownerSubject),
              eq(collegeUniverseResearchSaves.institutionPublicKey, identity.institutionPublicKey),
              eq(collegeUniverseResearchSaves.listKind, identity.listKind),
              isNull(collegeUniverseResearchSaves.athleteId),
            );
        const deleted = await db
          .delete(collegeUniverseResearchSaves)
          .where(scope)
          .returning({ id: collegeUniverseResearchSaves.id });
        return deleted.length > 0;
      }, "collegeUniverse.deleteResearch");
    },
    async listResearch(ownerSubject, athleteId) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const filters = [eq(collegeUniverseResearchSaves.ownerSubject, ownerSubject)];
        if (athleteId === null) {
          filters.push(isNull(collegeUniverseResearchSaves.athleteId));
        } else if (typeof athleteId === "string") {
          filters.push(eq(collegeUniverseResearchSaves.athleteId, athleteId));
        }
        const rows = await db
          .select()
          .from(collegeUniverseResearchSaves)
          .where(and(...filters));
        return rows.map(mapResearchSave);
      }, "collegeUniverse.listResearch");
    },
    async requestVerification(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const identity = researchIdentity({ ...input, listKind: "research" });
        const scope = identity.athleteId
          ? and(
              eq(collegeUniverseVerificationRequests.athleteId, identity.athleteId),
              eq(collegeUniverseVerificationRequests.institutionPublicKey, identity.institutionPublicKey),
              eq(collegeUniverseVerificationRequests.status, "open"),
            )
          : and(
              eq(collegeUniverseVerificationRequests.ownerSubject, identity.ownerSubject),
              eq(collegeUniverseVerificationRequests.institutionPublicKey, identity.institutionPublicKey),
              eq(collegeUniverseVerificationRequests.status, "open"),
              isNull(collegeUniverseVerificationRequests.athleteId),
            );
        const [existing] = await db
          .select()
          .from(collegeUniverseVerificationRequests)
          .where(scope)
          .limit(1);
        if (existing) {
          return { record: mapVerification(existing), created: false };
        }
        try {
          const [row] = await db
            .insert(collegeUniverseVerificationRequests)
            .values({
              ownerSubject: identity.ownerSubject,
              athleteId: identity.athleteId,
              institutionPublicKey: identity.institutionPublicKey,
              detail: input.detail ?? "",
            })
            .returning();
          return { record: mapVerification(row), created: true };
        } catch (error) {
          if (!isUniqueViolation(error)) throw error;
          const [row] = await db
            .select()
            .from(collegeUniverseVerificationRequests)
            .where(scope)
            .limit(1);
          if (!row) throw error;
          return { record: mapVerification(row), created: false };
        }
      }, "collegeUniverse.requestVerification");
    },
    async listCoverageManifests() {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const rows = await db.select().from(collegeUniverseCoverageManifests);
        return rows.map((row) => ({
          id: row.id,
          provider: row.provider,
          datasetName: row.datasetName,
          releaseVersion: row.releaseVersion,
          sourceUrl: row.sourceUrl,
          sourceRole: row.sourceRole as SourceRole,
          checksum: row.checksum,
          importedRowCount: row.importedRowCount,
          canonicalMatches: row.canonicalMatches,
          createdRecords: row.createdRecords,
          updatedRecords: row.updatedRecords,
          unchangedRecords: row.unchangedRecords,
          rejectedRecords: row.rejectedRecords,
          unresolvedRecords: row.unresolvedRecords,
          startedAt: toIso(row.startedAt),
          finishedAt: toIso(row.finishedAt),
          importerVersion: row.importerVersion,
          status: row.status,
          summary: row.summaryJson ?? {},
        }) satisfies CoverageManifestRecord);
      }, "collegeUniverse.listCoverageManifests");
    },
    async upsertCoverageManifest(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [existing] = await db
          .select()
          .from(collegeUniverseCoverageManifests)
          .where(
            and(
              eq(collegeUniverseCoverageManifests.provider, input.provider),
              eq(collegeUniverseCoverageManifests.datasetName, input.datasetName),
              eq(collegeUniverseCoverageManifests.releaseVersion, input.releaseVersion),
            ),
          )
          .limit(1);
        const now = new Date();
        if (existing) {
          const [row] = await db
            .update(collegeUniverseCoverageManifests)
            .set({
              sourceUrl: input.sourceUrl,
              sourceRole: input.sourceRole,
              checksum: input.checksum ?? existing.checksum,
              importedRowCount: input.importedRowCount ?? existing.importedRowCount,
              canonicalMatches: input.canonicalMatches ?? existing.canonicalMatches,
              createdRecords: input.createdRecords ?? existing.createdRecords,
              updatedRecords: input.updatedRecords ?? existing.updatedRecords,
              unchangedRecords: input.unchangedRecords ?? existing.unchangedRecords,
              rejectedRecords: input.rejectedRecords ?? existing.rejectedRecords,
              unresolvedRecords: input.unresolvedRecords ?? existing.unresolvedRecords,
              startedAt: parseDate(input.startedAt) ?? existing.startedAt,
              finishedAt: parseDate(input.finishedAt) ?? existing.finishedAt,
              importerVersion: input.importerVersion,
              status: input.status,
              summaryJson: input.summary ?? existing.summaryJson,
              updatedAt: now,
            })
            .where(eq(collegeUniverseCoverageManifests.id, existing.id))
            .returning();
          return {
            record: {
              id: row.id,
              provider: row.provider,
              datasetName: row.datasetName,
              releaseVersion: row.releaseVersion,
              sourceUrl: row.sourceUrl,
              sourceRole: row.sourceRole as SourceRole,
              checksum: row.checksum,
              importedRowCount: row.importedRowCount,
              canonicalMatches: row.canonicalMatches,
              createdRecords: row.createdRecords,
              updatedRecords: row.updatedRecords,
              unchangedRecords: row.unchangedRecords,
              rejectedRecords: row.rejectedRecords,
              unresolvedRecords: row.unresolvedRecords,
              startedAt: toIso(row.startedAt),
              finishedAt: toIso(row.finishedAt),
              importerVersion: row.importerVersion,
              status: row.status,
              summary: row.summaryJson ?? {},
            },
            created: false,
          };
        }
        const [row] = await db
          .insert(collegeUniverseCoverageManifests)
          .values({
            provider: input.provider,
            datasetName: input.datasetName,
            releaseVersion: input.releaseVersion,
            sourceUrl: input.sourceUrl,
            sourceRole: input.sourceRole,
            checksum: input.checksum ?? null,
            importedRowCount: input.importedRowCount ?? 0,
            canonicalMatches: input.canonicalMatches ?? 0,
            createdRecords: input.createdRecords ?? 0,
            updatedRecords: input.updatedRecords ?? 0,
            unchangedRecords: input.unchangedRecords ?? 0,
            rejectedRecords: input.rejectedRecords ?? 0,
            unresolvedRecords: input.unresolvedRecords ?? 0,
            startedAt: parseDate(input.startedAt),
            finishedAt: parseDate(input.finishedAt),
            importerVersion: input.importerVersion,
            status: input.status,
            summaryJson: input.summary ?? {},
          })
          .returning();
        return {
          record: {
            id: row.id,
            provider: row.provider,
            datasetName: row.datasetName,
            releaseVersion: row.releaseVersion,
            sourceUrl: row.sourceUrl,
            sourceRole: row.sourceRole as SourceRole,
            checksum: row.checksum,
            importedRowCount: row.importedRowCount,
            canonicalMatches: row.canonicalMatches,
            createdRecords: row.createdRecords,
            updatedRecords: row.updatedRecords,
            unchangedRecords: row.unchangedRecords,
            rejectedRecords: row.rejectedRecords,
            unresolvedRecords: row.unresolvedRecords,
            startedAt: toIso(row.startedAt),
            finishedAt: toIso(row.finishedAt),
            importerVersion: row.importerVersion,
            status: row.status,
            summary: row.summaryJson ?? {},
          },
          created: true,
        };
      }, "collegeUniverse.upsertCoverageManifest");
    },
  };
}
