import type { CollegeUniverseStore } from "./store.types";
import type { CollegeAthleticProgramRecord, CoverageManifestRecord } from "./types";
import { evaluateCollegeReadiness, type FootballUniverseStatus } from "./readiness";
import { assertCandidatePoolDidNotCollapse, unionCandidatePool } from "./candidate-pool";
import {
  OFFICIAL_FOOTBALL_TOTALS,
  assertOfficialCoverageDidNotCollapse,
  officialCoverageExpectation,
} from "./official-football-totals";
import { SOURCE_ROLE_BY_PROVIDER } from "./official-sources";
import { PUBLIC_COLLEGE_OPPORTUNITIES } from "@/lib/athlete-houze/public-college-opportunities";
import { countRecruitingRelevantInstitutions } from "./recruiting-relevant";
import { footballProgramDedupeKey } from "./football-import-gates";
import { isEligibleTop25Program } from "./matcher-adapter";
import { authenticatedWorkflowReadyFromEnvironment } from "@/lib/deployment/authenticated-workflow-ready";

export { authenticatedWorkflowReadyFromEnvironment };

export type CollegeCoverageReport = {
  sourceVersions: {
    reviewedOfficialSample: string | null;
    legacyPublicRegistry: string | null;
    collegeScorecardBulk: string | null;
    ipedsDirectory: string | null;
    eada: string | null;
  };
  sourceRoles: Record<string, string>;
  institutionsBySource: {
    ipeds: number;
    collegeScorecard: number;
    reviewedOfficialSample: number;
  };
  canonicalInstitutionTotal: number;
  recruitingRelevantTotal: number;
  matchedInstitutions: number;
  unmatchedInstitutions: number;
  duplicateUnitids: number;
  duplicateOpeidGroups: number;
  duplicateCandidates: number;
  accreditedInstitutions: number;
  activeInstitutions: number;
  closedInstitutions: number;
  institutionsByState: Record<string, number>;
  institutionsByType: Record<string, number>;
  institutionsWithAthletics: number;
  institutionsWithoutVerifiedAthletics: number;
  footballProgramsByGoverningBody: Record<string, number>;
  footballProgramsByDivision: Record<string, number>;
  footballProgramsByState: Record<string, number>;
  normalizedFootballPrograms: number;
  transitionalLegacyProgramsRetained: number;
  programsMissingOfficialUrls: number;
  programsMissingStaffUrls: number;
  programsMissingRosterUrls: number;
  programsWithStaleVerification: number;
  unresolvedExceptions: number;
  footballSourceRecordCount: number;
  distinctPublishedFootballPrograms: number;
  recommendationEligibleFootballPrograms: number;
  multiSourceOverlayCount: number;
  transitionalReviewPendingCount: number;
  footballSourceMappingsByProvider: Record<string, number>;
  classifications: {
    collegeMissingFromDatabase: number;
    collegeExistsAthleticsUnverified: number;
    collegeExistsNoFootball: number;
    footballExistsEvidenceStale: number;
    footballInactive: number;
    footballReturning: number;
    footballTransitioning: number;
  };
  manifests: Array<Pick<CoverageManifestRecord, "provider" | "datasetName" | "releaseVersion" | "sourceRole" | "status" | "importedRowCount" | "checksum">>;
  reconciliationReady: boolean;
  institutionUniverseReady: boolean;
  athleticsCoverageReady: boolean;
  authenticatedWorkflowReady: boolean;
  footballUniverseStatus: FootballUniverseStatus;
  footballUniverseReady: boolean;
  officialExpectedTotals: typeof OFFICIAL_FOOTBALL_TOTALS;
  readinessBlockers: string[];
};

function bump(map: Record<string, number>, key: string | null | undefined): void {
  const next = key?.trim() || "unknown";
  map[next] = (map[next] ?? 0) + 1;
}

function sampleCannotAuthorize(manifests: CoverageManifestRecord[]): boolean {
  const official = manifests.filter(
    (row) =>
      (row.sourceRole === "official_bulk" || row.sourceRole === "official_directory") &&
      (row.provider === "college_scorecard" || row.provider === "ipeds") &&
      row.status === "completed",
  );
  return official.length === 0;
}

export function evaluateReadiness(input: {
  manifests: CoverageManifestRecord[];
  canonicalInstitutionTotal: number;
  duplicateUnitids: number;
  sourceRowsAccounted: boolean;
  footballAttachedOrQueued: boolean;
  associationBodiesResolved: boolean;
  candidatePoolCollapsed: boolean;
  footballDuplicates: number;
  sampleOnly: boolean;
  unresolvedProgramExceptions?: number;
  authenticatedWorkflowReady?: boolean;
}): {
  institutionUniverseReady: boolean;
  athleticsCoverageReady: boolean;
  reconciliationReady: boolean;
  authenticatedWorkflowReady: boolean;
  footballUniverseStatus: FootballUniverseStatus;
  footballUniverseReady: boolean;
  blockers: string[];
} {
  const readiness = evaluateCollegeReadiness({
    manifests: input.manifests,
    canonicalInstitutionTotal: input.canonicalInstitutionTotal,
    duplicateUnitids: input.duplicateUnitids,
    sourceRowsAccounted: input.sourceRowsAccounted,
    footballAttachedOrQueued: input.footballAttachedOrQueued,
    candidatePoolCollapsed: input.candidatePoolCollapsed,
    footballDuplicates: input.footballDuplicates,
    sampleOnly: input.sampleOnly,
    unresolvedProgramExceptions: input.unresolvedProgramExceptions ?? 0,
    authenticatedWorkflowReady: input.authenticatedWorkflowReady,
  });
  if (!input.associationBodiesResolved && readiness.footballUniverseStatus !== "blocked") {
    readiness.blockers.push("governing-body sources are incomplete");
  }
  return readiness;
}

export async function buildCollegeCoverageReport(
  store: CollegeUniverseStore,
): Promise<CollegeCoverageReport> {
  const [institutions, programs, facts, exceptions, manifests, mappings] = await Promise.all([
    store.listInstitutions(),
    store.listPrograms(),
    store.listFacts(),
    store.listExceptions("open"),
    store.listCoverageManifests(),
    store.listProgramSources(),
  ]);

  const programsByInst = new Map<string, CollegeAthleticProgramRecord[]>();
  for (const program of programs) {
    const list = programsByInst.get(program.institutionId) ?? [];
    list.push(program);
    programsByInst.set(program.institutionId, list);
  }

  const institutionsByState: Record<string, number> = {};
  const institutionsByType: Record<string, number> = {};
  const footballProgramsByGoverningBody: Record<string, number> = {};
  const footballProgramsByDivision: Record<string, number> = {};
  const footballProgramsByState: Record<string, number> = {};

  let accredited = 0;
  let active = 0;
  let closed = 0;
  let withAthletics = 0;
  let withoutVerifiedAthletics = 0;
  let missingOfficial = 0;
  let missingStaff = 0;
  let missingRoster = 0;
  let stale = 0;
  const classifications = {
    collegeMissingFromDatabase: 0,
    collegeExistsAthleticsUnverified: 0,
    collegeExistsNoFootball: 0,
    footballExistsEvidenceStale: 0,
    footballInactive: 0,
    footballReturning: 0,
    footballTransitioning: 0,
  };

  const instById = new Map(institutions.map((row) => [row.id, row]));
  const unitidCounts = new Map<string, number>();
  const opeidCounts = new Map<string, number>();

  for (const institution of institutions) {
    bump(institutionsByState, institution.state);
    bump(institutionsByType, institution.institutionType);
    if (institution.ipedsUnitid) {
      unitidCounts.set(institution.ipedsUnitid, (unitidCounts.get(institution.ipedsUnitid) ?? 0) + 1);
    }
    if (institution.opeid) {
      opeidCounts.set(institution.opeid, (opeidCounts.get(institution.opeid) ?? 0) + 1);
    }
    if (institution.accreditationStatus && institution.accreditationStatus !== "closed") {
      accredited += 1;
    }
    if (institution.institutionStatus === "current") active += 1;
    if (institution.institutionStatus === "closed") closed += 1;
    const instPrograms = programsByInst.get(institution.id) ?? [];
    if (instPrograms.length > 0) withAthletics += 1;
    const verifiedAthletics = instPrograms.some((row) => row.verificationStatus === "verified");
    if (!verifiedAthletics) withoutVerifiedAthletics += 1;
    const football = instPrograms.filter((row) => row.sport === "football");
    if (football.length === 0 && instPrograms.length > 0) {
      classifications.collegeExistsNoFootball += 1;
    } else if (football.length === 0) {
      classifications.collegeExistsAthleticsUnverified += 1;
    }
    if (football.some((row) => row.verificationStatus === "unverified")) {
      classifications.collegeExistsAthleticsUnverified += 1;
    }
    if (football.some((row) => row.verificationStatus === "stale")) {
      classifications.footballExistsEvidenceStale += 1;
    }
    if (football.some((row) => row.programStatus === "inactive")) {
      classifications.footballInactive += 1;
    }
    if (football.some((row) => row.programStatus === "returning")) {
      classifications.footballReturning += 1;
    }
    if (
      football.some(
        (row) =>
          row.programStatus === "provisional" || row.programStatus === "reclassifying",
      )
    ) {
      classifications.footballTransitioning += 1;
    }
  }

  for (const program of programs) {
    if (program.sport !== "football") continue;
    bump(footballProgramsByGoverningBody, program.governingBody);
    bump(
      footballProgramsByDivision,
      [program.division, program.subdivision].filter(Boolean).join(" ") || "Unknown",
    );
    const inst = instById.get(program.institutionId);
    bump(footballProgramsByState, inst?.state);
    if (!program.officialAthleticsUrl && !program.sportPageUrl) missingOfficial += 1;
    if (!program.staffPageUrl) missingStaff += 1;
    if (!program.rosterPageUrl) missingRoster += 1;
    if (program.verificationStatus === "stale") stale += 1;
  }

  const hasSample = facts.some((fact) => fact.provider === "reviewed_official_sample");
  const unmatched = exceptions.filter(
    (row) =>
      row.exceptionKind === "unmatched_athletics_program" ||
      row.exceptionKind === "unresolved_legacy_football",
  ).length;
  const duplicates = exceptions.filter(
    (row) => row.exceptionKind === "duplicate_institution_candidate",
  ).length;
  const duplicateUnitids = [...unitidCounts.values()].filter((count) => count > 1).length;
  const duplicateOpeidGroups = [...opeidCounts.values()].filter((count) => count > 1).length;

  const football = programs.filter((row) => row.sport === "football");
  const footballKeys = football.map((row) => footballProgramDedupeKey(row));
  const footballDuplicates = footballKeys.length - new Set(footballKeys).size;
  const mappingsByProgram = new Map<string, number>();
  const footballSourceMappingsByProvider: Record<string, number> = {};
  for (const mapping of mappings) {
    mappingsByProgram.set(
      mapping.athleticProgramId,
      (mappingsByProgram.get(mapping.athleticProgramId) ?? 0) + 1,
    );
    footballSourceMappingsByProvider[mapping.sourceProvider] =
      (footballSourceMappingsByProvider[mapping.sourceProvider] ?? 0) + 1;
  }
  const publishedFootball = football.filter((row) => row.isPublished);
  const recommendationEligibleFootballPrograms = publishedFootball.filter((program) => {
    const institution = instById.get(program.institutionId);
    return institution ? isEligibleTop25Program(program, institution) : false;
  }).length;
  const multiSourceOverlayCount = [...mappingsByProgram.values()].filter((count) => count > 1).length;
  const transitionalReviewPendingCount = publishedFootball.filter(
    (row) =>
      row.programStatus === "provisional" ||
      row.programStatus === "reclassifying" ||
      row.programStatus === "returning" ||
      row.verificationStatus !== "verified",
  ).length;

  let candidatePoolCollapsed = false;
  try {
    const eligible = football.filter((row) => row.programStatus === "active").length;
    const union = unionCandidatePool({
      eligibleNormalized: football
        .filter((row) => row.programStatus === "active")
        .map((row) => ({
          id: row.publicKey,
          organizationName: instById.get(row.institutionId)?.officialName ?? row.publicKey,
          opportunityLevel: "college",
          footballType: "tackle",
          contactType: "Official athletics page",
          bestContactPathType: "program_page",
          sourceUrl: row.officialAthleticsUrl ?? "https://nces.ed.gov/ipeds/use-the-data",
          sourceOfficial: true,
          confidence: 80,
          confidenceLabel: "high",
          contactAllowed: true,
          verificationStatus: "verified_current",
          contactPriority: "primary",
          lastVerifiedAt: row.lastVerifiedAt ?? "",
          lastVerifiedLabel: "verified",
          recheckNeeded: false,
          notes: "",
          warnings: "",
          divisionLabel: "Unknown",
          state: instById.get(row.institutionId)?.state ?? undefined,
          conference: row.conference ?? undefined,
        })),
      legacy: PUBLIC_COLLEGE_OPPORTUNITIES,
    });
    assertCandidatePoolDidNotCollapse(union);
    if (institutions.length >= 1000) {
      const expectation = officialCoverageExpectation();
      assertOfficialCoverageDidNotCollapse({
        candidatePoolSize: union.catalog.length,
        expectedWhenKnown: expectation.expectedWhenKnown,
        explainedExceptionCount: exceptions.filter(
          (row) =>
            row.exceptionKind === "unresolved_legacy_football" ||
            row.exceptionKind === "unmatched_athletics_program" ||
            row.exceptionKind === "governing_body_source_blocked",
        ).length,
      });
    }
    void eligible;
  } catch {
    candidatePoolCollapsed = true;
  }

  const officialScorecard = manifests.find(
    (row) => row.provider === "college_scorecard" && row.status === "completed",
  );
  const officialIpeds = manifests.find(
    (row) => row.provider === "ipeds" && row.status === "completed",
  );
  const officialEada = manifests.find(
    (row) => row.provider === "eada" && row.status === "completed",
  );
  const sampleOnly = sampleCannotAuthorize(manifests) && hasSample;
  const sourceRowsAccounted = Boolean(
    (officialScorecard || officialIpeds) &&
      (officialScorecard?.importedRowCount ?? officialIpeds?.importedRowCount ?? 0) > 0 &&
      (officialScorecard?.rejectedRecords ?? 0) +
        (officialScorecard?.canonicalMatches ?? officialIpeds?.canonicalMatches ?? 0) >=
        (officialScorecard?.importedRowCount ?? officialIpeds?.importedRowCount ?? 0),
  );
  const associationBodiesResolved = ["ncaa", "naia", "njcaa", "cccaa"].every((body) =>
    manifests.some(
      (row) =>
        row.provider === body &&
        (row.status === "completed" ||
          row.status === "blocked" ||
          row.status === "public_unparsed"),
    ),
  );
  const footballAttachedOrQueued =
    exceptions.filter((row) =>
      row.exceptionKind === "unmatched_athletics_program" ||
      row.exceptionKind === "unresolved_legacy_football",
    ).every((row) => row.status === "open" || row.status === "resolved");

  const unresolvedProgramExceptions = exceptions.filter(
    (row) =>
      (row.exceptionKind === "unmatched_athletics_program" ||
        row.exceptionKind === "unresolved_legacy_football" ||
        row.exceptionKind === "governing_body_source_blocked") &&
      row.status === "open",
  ).length;

  const readiness = evaluateReadiness({
    manifests,
    canonicalInstitutionTotal: institutions.length,
    duplicateUnitids,
    sourceRowsAccounted,
    footballAttachedOrQueued,
    associationBodiesResolved,
    candidatePoolCollapsed,
    footballDuplicates,
    sampleOnly,
    unresolvedProgramExceptions,
    authenticatedWorkflowReady: authenticatedWorkflowReadyFromEnvironment(),
  });

  const union = unionCandidatePool({
    eligibleNormalized: football
      .filter((row) => row.isPublished && row.programStatus !== "inactive")
      .map((row) => ({
        id: row.publicKey,
        organizationName: instById.get(row.institutionId)?.officialName ?? row.publicKey,
        opportunityLevel: "college",
        footballType: "tackle",
        contactType: "Official athletics page",
        bestContactPathType: "program_page",
        sourceUrl: row.officialAthleticsUrl ?? "https://nces.ed.gov/ipeds/use-the-data",
        sourceOfficial: true,
        confidence: 80,
        confidenceLabel: "high",
        contactAllowed: true,
        verificationStatus: "verified_current",
        contactPriority: "primary",
        lastVerifiedAt: row.lastVerifiedAt ?? "",
        lastVerifiedLabel: "verified",
        recheckNeeded: false,
        notes: "",
        warnings: "",
        divisionLabel: "Unknown",
        state: instById.get(row.institutionId)?.state ?? undefined,
        conference: row.conference ?? undefined,
      })),
    legacy: PUBLIC_COLLEGE_OPPORTUNITIES,
  });

  const sourceRoles: Record<string, string> = {};
  for (const [provider, role] of Object.entries(SOURCE_ROLE_BY_PROVIDER)) {
    sourceRoles[provider] = role;
  }
  for (const manifest of manifests) {
    sourceRoles[manifest.provider] = manifest.sourceRole;
  }

  return {
    sourceVersions: {
      reviewedOfficialSample: hasSample ? "reviewed-official-sample-2026-09-01" : null,
      legacyPublicRegistry: facts.some((fact) => fact.provider === "legacy_public_registry")
        ? "public-college-catalog-2026-08-09"
        : null,
      collegeScorecardBulk: officialScorecard?.releaseVersion ?? null,
      ipedsDirectory: officialIpeds?.releaseVersion ?? null,
      eada: officialEada?.releaseVersion ?? null,
    },
    sourceRoles,
    institutionsBySource: {
      ipeds: institutions.filter((row) => row.ipedsUnitid).length,
      collegeScorecard: institutions.filter((row) => row.scorecardId).length,
      reviewedOfficialSample: sampleOnly ? institutions.length : 0,
    },
    canonicalInstitutionTotal: institutions.length,
    recruitingRelevantTotal: countRecruitingRelevantInstitutions(institutions, programsByInst),
    matchedInstitutions: institutions.length,
    unmatchedInstitutions: unmatched,
    duplicateUnitids,
    duplicateOpeidGroups,
    duplicateCandidates: duplicates,
    accreditedInstitutions: accredited,
    activeInstitutions: active,
    closedInstitutions: closed,
    institutionsByState,
    institutionsByType,
    institutionsWithAthletics: withAthletics,
    institutionsWithoutVerifiedAthletics: withoutVerifiedAthletics,
    footballProgramsByGoverningBody,
    footballProgramsByDivision,
    footballProgramsByState,
    normalizedFootballPrograms: football.length,
    transitionalLegacyProgramsRetained: union.legacyRetainedCount,
    programsMissingOfficialUrls: missingOfficial,
    programsMissingStaffUrls: missingStaff,
    programsMissingRosterUrls: missingRoster,
    programsWithStaleVerification: stale,
    unresolvedExceptions: exceptions.length,
    footballSourceRecordCount: mappings.length,
    distinctPublishedFootballPrograms: publishedFootball.length,
    recommendationEligibleFootballPrograms,
    multiSourceOverlayCount,
    transitionalReviewPendingCount,
    footballSourceMappingsByProvider,
    classifications,
    manifests: manifests.map((row) => ({
      provider: row.provider,
      datasetName: row.datasetName,
      releaseVersion: row.releaseVersion,
      sourceRole: row.sourceRole,
      status: row.status,
      importedRowCount: row.importedRowCount,
      checksum: row.checksum,
    })),
    reconciliationReady: readiness.reconciliationReady,
    institutionUniverseReady: readiness.institutionUniverseReady,
    athleticsCoverageReady: readiness.athleticsCoverageReady,
    authenticatedWorkflowReady: readiness.authenticatedWorkflowReady,
    footballUniverseStatus: readiness.footballUniverseStatus,
    footballUniverseReady: readiness.footballUniverseReady,
    officialExpectedTotals: OFFICIAL_FOOTBALL_TOTALS,
    readinessBlockers: readiness.blockers,
  };
}

export function institutionStatesRepresented(
  institutions: readonly { state: string | null }[],
): string[] {
  return [...new Set(institutions.map((row) => row.state).filter(Boolean))] as string[];
}
