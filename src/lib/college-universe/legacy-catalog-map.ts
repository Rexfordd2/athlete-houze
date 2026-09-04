import type { AthleticProgramDraft } from "./types";

export function catalogLevelToProgram(entry: {
  organizationName: string;
  canonicalLevel: string;
  divisionLabel: string;
  conference: string;
  state: string;
  sourceUrl: string;
  sourceCheckedAt: string;
  bestContactPathType: string;
}): AthleticProgramDraft {
  const map: Record<
    string,
    { body: AthleticProgramDraft["governingBody"]; division: string; subdivision: string | null }
  > = {
    college_fbs: { body: "ncaa", division: "I", subdivision: "FBS" },
    college_fcs: { body: "ncaa", division: "I", subdivision: "FCS" },
    college_d2: { body: "ncaa", division: "II", subdivision: null },
    college_d3: { body: "ncaa", division: "III", subdivision: null },
    naia: { body: "naia", division: "NAIA", subdivision: null },
    juco: { body: "njcaa", division: "NJCAA", subdivision: null },
    cccaa: { body: "cccaa", division: "CCCAA", subdivision: null },
  };
  const mapped = map[entry.canonicalLevel] ?? {
    body: "unknown" as const,
    division: "Unknown",
    subdivision: null,
  };
  return {
    officialName: entry.organizationName,
    state: entry.state,
    sport: "football",
    governingBody: mapped.body,
    division: mapped.division,
    subdivision: mapped.subdivision,
    conference: entry.conference,
    programStatus: "active",
    officialAthleticsUrl: entry.sourceUrl,
    recruitingQuestionnaireUrl:
      entry.bestContactPathType === "recruiting_questionnaire" ? entry.sourceUrl : null,
    staffPageUrl: entry.bestContactPathType === "staff_directory" ? entry.sourceUrl : null,
    sportPageUrl: entry.bestContactPathType === "program_page" ? entry.sourceUrl : null,
    verificationStatus: "verified",
    lastVerifiedAt: entry.sourceCheckedAt,
  };
}
