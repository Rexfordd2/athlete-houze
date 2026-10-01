import type { CollegeInstitutionRecord } from "./types";

export const TRADE_OR_ADULT_NAME_RE =
  /cosmetolog|barber college|barber school|barbering|beauty school|beauty college|adult education|adult school|adult learning/i;

export const COLLEGIATE_ATHLETICS_GOVERNING_BODIES = [
  "ncaa",
  "naia",
  "njcaa",
  "cccaa",
] as const;

export type RecruitingRelevantInstitution = Pick<
  CollegeInstitutionRecord,
  | "id"
  | "isPublished"
  | "institutionStatus"
  | "institutionType"
  | "predominantDegree"
  | "studentPopulation"
  | "officialName"
>;

export function isTradeOrAdultEducationName(officialName: string | null | undefined): boolean {
  return TRADE_OR_ADULT_NAME_RE.test(officialName ?? "");
}

function hasUndergraduatePathway(institution: RecruitingRelevantInstitution): boolean {
  const type = institution.institutionType ?? "";
  const pred = institution.predominantDegree ?? "";
  const ugds = institution.studentPopulation;
  if (type === "two_year") return pred !== "1";
  if (type === "four_year") {
    if (pred === "1") return false;
    if (pred === "4") return typeof ugds === "number" && ugds > 0;
    return true;
  }
  return false;
}

export function institutionHasCollegiateAthletics(
  programs?: Array<{ governingBody?: string | null }> | null,
): boolean {
  const bodies = new Set<string>(COLLEGIATE_ATHLETICS_GOVERNING_BODIES);
  return (programs ?? []).some((row) => bodies.has(row.governingBody ?? ""));
}

/**
 * Default recruiting Browse / coverage predicate.
 * Closed, merged, trade-only, adult-education, graduate-only, and certificate
 * schools stay searchable when includeNonDegreeGranting is true.
 */
export function isRecruitingRelevantInstitution(
  institution: RecruitingRelevantInstitution,
  options?: {
    includeNonDegreeGranting?: boolean;
    hasCollegiateAthletics?: boolean;
  },
): boolean {
  if (!institution.isPublished) return false;
  if (options?.includeNonDegreeGranting) return true;
  if (institution.institutionStatus === "closed" || institution.institutionStatus === "merged") {
    return false;
  }
  if (isTradeOrAdultEducationName(institution.officialName)) return false;
  if (options?.hasCollegiateAthletics) return true;
  const type = institution.institutionType ?? "";
  if (type === "less_than_two_year" || type === "certificate") return false;
  if (institution.predominantDegree === "1") return false;
  return hasUndergraduatePathway(institution);
}

export function countRecruitingRelevantInstitutions(
  institutions: readonly RecruitingRelevantInstitution[],
  programsByInstitutionId?: ReadonlyMap<string, Array<{ governingBody?: string | null }>>,
  options?: { includeNonDegreeGranting?: boolean },
): number {
  let total = 0;
  for (const institution of institutions) {
    if (
      isRecruitingRelevantInstitution(institution, {
        includeNonDegreeGranting: options?.includeNonDegreeGranting,
        hasCollegiateAthletics: institutionHasCollegiateAthletics(
          programsByInstitutionId?.get(institution.id),
        ),
      })
    ) {
      total += 1;
    }
  }
  return total;
}

export function recruitingRelevantSqlNamePattern(): string {
  return TRADE_OR_ADULT_NAME_RE.source;
}
