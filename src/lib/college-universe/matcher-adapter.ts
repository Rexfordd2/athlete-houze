import { PUBLIC_COLLEGE_OPPORTUNITIES } from "@/lib/athlete-houze/public-college-opportunities";
import type { FootballOpportunityPreview } from "@/lib/athlete-houze/football-opportunity-graph";
import {
  buildPublicPreview,
  type PublicPreviewIntake,
  type PublicPreviewResult,
  type PublicPreviewTarget,
} from "@/lib/recruiting-board/public-preview-match";
import {
  assertCandidatePoolDidNotCollapse,
  resolveCandidatePoolMode,
  unionCandidatePool,
  type UnionCandidatePoolResult,
} from "./candidate-pool";
import type { CollegeUniverseStore } from "./store.types";
import type { CollegeAthleticProgramRecord, CollegeInstitutionRecord } from "./types";

export const COLLEGE_UNIVERSE_DATA_SOURCE_LABEL =
  "College universe athletic programs — official-source records with verification dates";

const SUPPORTED_BODIES = new Set(["ncaa", "naia", "njcaa", "cccaa"]);

const QUALIFIED_STATUSES = new Set(["active", "returning", "provisional"]);

export type CollegeUniverseMatchCard = PublicPreviewTarget & {
  sport: string;
  governingBody: string;
  conferenceName: string | null;
  cityState: string;
  satisfiedInputs: string[];
  unevaluableInputs: string[];
  evidenceConfidence: string;
  sourceDates: string;
  whyTop25: string;
  whyNationalFallback: string | null;
  nextVerificationAction: string;
};

export type CandidatePoolResolution = UnionCandidatePoolResult;

function divisionLabelFor(program: CollegeAthleticProgramRecord): string {
  if (program.governingBody === "ncaa" && program.subdivision === "FBS") {
    return "NCAA Division I FBS";
  }
  if (program.governingBody === "ncaa" && program.subdivision === "FCS") {
    return "NCAA Division I FCS";
  }
  if (program.governingBody === "ncaa" && program.division === "II") {
    return "NCAA Division II";
  }
  if (program.governingBody === "ncaa" && program.division === "III") {
    return "NCAA Division III";
  }
  if (program.governingBody === "naia") return "NAIA";
  if (program.governingBody === "njcaa") return "NJCAA (junior college)";
  if (program.governingBody === "cccaa") return "CCCAA (California community college)";
  return program.division ? `${program.governingBody} ${program.division}` : "Unknown";
}

function contactPath(program: CollegeAthleticProgramRecord): {
  type: string;
  url: string;
  label: string;
} {
  if (program.recruitingQuestionnaireUrl) {
    return {
      type: "recruiting_questionnaire",
      url: program.recruitingQuestionnaireUrl,
      label: "Official recruiting questionnaire",
    };
  }
  if (program.staffPageUrl) {
    return {
      type: "staff_directory",
      url: program.staffPageUrl,
      label: "Official staff directory",
    };
  }
  const url = program.officialAthleticsUrl ?? program.sportPageUrl ?? "";
  return { type: "program_page", url, label: "Official athletics page" };
}

export function isEligibleTop25Program(
  program: CollegeAthleticProgramRecord,
  institution: CollegeInstitutionRecord,
  options?: { includeHistorical?: boolean },
): boolean {
  if (!program.isPublished || !institution.isPublished) return false;
  if (institution.institutionStatus !== "current") return false;
  if (program.sport !== "football") return false;
  if (!SUPPORTED_BODIES.has(program.governingBody)) return false;
  if (!options?.includeHistorical && !QUALIFIED_STATUSES.has(program.programStatus)) {
    return false;
  }
  if (
    program.verificationStatus !== "verified" &&
    program.programStatus !== "provisional" &&
    program.programStatus !== "returning"
  ) {
    return false;
  }
  return true;
}

export function athleticProgramToOpportunity(
  program: CollegeAthleticProgramRecord,
  institution: CollegeInstitutionRecord,
): FootballOpportunityPreview {
  const contact = contactPath(program);
  const confidence =
    program.verificationStatus === "verified" ? 86 : program.verificationStatus === "stale" ? 60 : 72;
  return {
    id: program.publicKey,
    organizationName: institution.officialName,
    opportunityLevel: "college",
    footballType: "tackle",
    contactType: contact.label,
    bestContactPathType: contact.type,
    sourceUrl: contact.url || institution.officialWebsite || "https://nces.ed.gov/ipeds/use-the-data",
    sourceOfficial: true,
    confidence,
    confidenceLabel: confidence >= 80 ? "high" : confidence >= 70 ? "medium" : "low",
    contactAllowed: true,
    verificationStatus: program.verificationStatus === "verified" ? "verified_current" : "needs_recheck",
    contactPriority: contact.type === "program_page" ? "fallback" : "primary",
    lastVerifiedAt: program.lastVerifiedAt ?? institution.lastVerifiedAt ?? "",
    lastVerifiedLabel: `Source verified ${program.lastVerifiedAt ?? "date unknown"}`,
    recheckNeeded: program.verificationStatus === "stale",
    notes: `${divisionLabelFor(program)} · ${institution.city ?? ""}, ${institution.state ?? ""}`,
    warnings: "",
    divisionLabel: divisionLabelFor(program),
    state: institution.state ?? undefined,
    conference: program.conference ?? undefined,
  };
}

export async function resolveCollegeCandidateCatalog(
  store: CollegeUniverseStore | null,
  options?: { includeHistorical?: boolean; mode?: ReturnType<typeof resolveCandidatePoolMode> },
): Promise<CandidatePoolResolution> {
  const mode = options?.mode ?? resolveCandidatePoolMode();
  if (!store || mode === "legacy") {
    const result = unionCandidatePool({
      eligibleNormalized: [],
      legacy: PUBLIC_COLLEGE_OPPORTUNITIES,
      mode: "legacy",
    });
    assertCandidatePoolDidNotCollapse(result);
    return result;
  }

  const [institutions, programs] = await Promise.all([
    store.listInstitutions(),
    store.listPrograms({ sport: "football", publishedOnly: true }),
  ]);
  const instById = new Map(institutions.map((row) => [row.id, row]));
  const eligibleNormalized: FootballOpportunityPreview[] = [];
  const verifiedInactiveIdentities: Array<{
    name: string;
    state?: string | null;
    sourceUrl?: string | null;
  }> = [];
  const seenProgram = new Set<string>();

  for (const program of programs) {
    const institution = instById.get(program.institutionId);
    if (!institution) continue;
    const identity = {
      name: institution.officialName,
      state: institution.state,
      sourceUrl: program.officialAthleticsUrl ?? program.sportPageUrl ?? null,
    };
    const programKey = `${institution.publicKey}|${program.sport}|${program.genderCategory}`;
    if (seenProgram.has(programKey)) continue;
    seenProgram.add(programKey);
    if (isEligibleTop25Program(program, institution, options)) {
      eligibleNormalized.push(athleticProgramToOpportunity(program, institution));
      continue;
    }
    if (
      (program.programStatus === "inactive" || program.programStatus === "discontinued") &&
      program.verificationStatus === "verified"
    ) {
      verifiedInactiveIdentities.push(identity);
    }
  }

  const result = unionCandidatePool({
    eligibleNormalized,
    verifiedInactiveIdentities,
    legacy: PUBLIC_COLLEGE_OPPORTUNITIES,
    mode,
  });
  assertCandidatePoolDidNotCollapse(result);
  return result;
}

function unevaluableInputs(intake: PublicPreviewIntake): string[] {
  const unknown: string[] = [];
  if (intake.position) unknown.push("position need is not stored as official evidence");
  unknown.push("GPA is not stored as official evidence");
  unknown.push("playing style is not stored as official evidence");
  unknown.push("finances are not stored as official evidence");
  unknown.push("lifestyle preference is not stored as official evidence");
  return unknown;
}

function satisfiedInputs(
  target: PublicPreviewTarget,
  intake: PublicPreviewIntake,
): string[] {
  const satisfied: string[] = [];
  if (target.matchedOnLevel) satisfied.push("selected competition level");
  if (target.matchedOnState) satisfied.push("selected state/region");
  if (intake.footballType && intake.footballType !== "both") {
    satisfied.push("selected football type");
  }
  return satisfied;
}

export function annotateTop25Transparency(
  preview: PublicPreviewResult,
  intake: PublicPreviewIntake,
): CollegeUniverseMatchCard[] {
  return preview.targets.map((target) => {
    const whyNationalFallback =
      intake.statesRegions && intake.statesRegions.length > 0 && !target.matchedOnState
        ? "Kept as a national level match after in-region qualified programs were ranked."
        : null;
    return {
      ...target,
      sport: "football",
      governingBody: target.divisionLabel,
      conferenceName: target.locationLabel.includes("·")
        ? target.locationLabel.split("·")[1]?.trim() ?? null
        : null,
      cityState: target.locationLabel,
      satisfiedInputs: satisfiedInputs(target, intake),
      unevaluableInputs: unevaluableInputs(intake),
      evidenceConfidence: target.verificationLabel,
      sourceDates: target.sourceCheckedAt,
      whyTop25: target.whyItMayFit,
      whyNationalFallback,
      nextVerificationAction: target.nextAction,
    };
  });
}

export function buildUniverseTop25(
  intake: PublicPreviewIntake,
  catalog: readonly FootballOpportunityPreview[],
): { preview: PublicPreviewResult; cards: CollegeUniverseMatchCard[] } {
  const preview = buildPublicPreview(intake, catalog);
  return { preview, cards: annotateTop25Transparency(preview, intake) };
}
