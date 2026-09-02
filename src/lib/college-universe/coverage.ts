import type { CollegeUniverseStore } from "./store.types";
import type { CollegeAthleticProgramRecord, CollegeInstitutionRecord } from "./types";

export type CollegeCoverageReport = {
  sourceVersions: {
    reviewedOfficialSample: string | null;
    legacyPublicRegistry: string | null;
  };
  institutionsBySource: {
    ipeds: number;
    collegeScorecard: number;
    reviewedOfficialSample: number;
  };
  canonicalInstitutionTotal: number;
  matchedInstitutions: number;
  unmatchedInstitutions: number;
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
  programsMissingOfficialUrls: number;
  programsMissingStaffUrls: number;
  programsMissingRosterUrls: number;
  programsWithStaleVerification: number;
  unresolvedExceptions: number;
  classifications: {
    collegeMissingFromDatabase: number;
    collegeExistsAthleticsUnverified: number;
    collegeExistsNoFootball: number;
    footballExistsEvidenceStale: number;
    footballInactive: number;
    footballReturning: number;
    footballTransitioning: number;
  };
  reconciliationReady: boolean;
};

function bump(map: Record<string, number>, key: string | null | undefined): void {
  const next = key?.trim() || "unknown";
  map[next] = (map[next] ?? 0) + 1;
}

export async function buildCollegeCoverageReport(
  store: CollegeUniverseStore,
): Promise<CollegeCoverageReport> {
  const [institutions, programs, facts, exceptions] = await Promise.all([
    store.listInstitutions(),
    store.listPrograms(),
    store.listFacts(),
    store.listExceptions("open"),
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

  for (const institution of institutions) {
    bump(institutionsByState, institution.state);
    bump(institutionsByType, institution.institutionType);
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

  const hasIpeds = facts.some((fact) => fact.provider === "ipeds");
  const hasScorecard = facts.some((fact) => fact.provider === "college_scorecard");
  const hasSample = facts.some((fact) => fact.provider === "reviewed_official_sample");
  const unmatched = exceptions.filter((row) => row.exceptionKind === "unmatched_athletics_program").length;
  const duplicates = exceptions.filter(
    (row) => row.exceptionKind === "duplicate_institution_candidate",
  ).length;

  const football = programs.filter((row) => row.sport === "football");
  const footballComplete = football.every(
    (row) =>
      row.institutionId &&
      row.governingBody &&
      (row.division || row.division === "Unknown") &&
      row.programStatus &&
      (row.officialAthleticsUrl || row.sportPageUrl) &&
      row.lastVerifiedAt,
  );

  return {
    sourceVersions: {
      reviewedOfficialSample: hasSample ? "reviewed-official-sample-2026-09-01" : null,
      legacyPublicRegistry: facts.some((fact) => fact.provider === "legacy_public_registry")
        ? "public-college-catalog-2026-08-09"
        : null,
    },
    institutionsBySource: {
      ipeds: hasIpeds
        ? institutions.filter((row) => row.ipedsUnitid).length
        : institutions.filter((row) => row.ipedsUnitid).length,
      collegeScorecard: hasScorecard
        ? institutions.filter((row) => row.scorecardId).length
        : institutions.filter((row) => row.scorecardId).length,
      reviewedOfficialSample: hasSample ? institutions.length : 0,
    },
    canonicalInstitutionTotal: institutions.length,
    matchedInstitutions: institutions.length - unmatched,
    unmatchedInstitutions: unmatched,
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
    programsMissingOfficialUrls: missingOfficial,
    programsMissingStaffUrls: missingStaff,
    programsMissingRosterUrls: missingRoster,
    programsWithStaleVerification: stale,
    unresolvedExceptions: exceptions.length,
    classifications,
    reconciliationReady:
      duplicates === 0 &&
      footballComplete &&
      exceptions.every((row) => row.status === "open" || row.status === "resolved"),
  };
}

export function institutionStatesRepresented(
  institutions: readonly CollegeInstitutionRecord[],
): string[] {
  return [...new Set(institutions.map((row) => row.state).filter(Boolean))] as string[];
}
