import type { CollegeAthleticProgramRecord, CollegeInstitutionRecord } from "@/lib/college-universe/types";
import { formatProgramLabel } from "@/lib/college-universe/division-label";

export type InstitutionFactValue = {
  value: string | null;
  known: boolean;
};

export type InstitutionFactsView = {
  institutionType: InstitutionFactValue;
  ownershipControl: InstitutionFactValue;
  awardLevel: InstitutionFactValue;
  enrollment: InstitutionFactValue;
  campusEnvironment: InstitutionFactValue;
  admissionsUrl: InstitutionFactValue;
  majors: InstitutionFactValue;
  graduationRate: InstitutionFactValue;
  retentionRate: InstitutionFactValue;
  avgNetPrice: InstitutionFactValue;
  cityState: InstitutionFactValue;
  locale: InstitutionFactValue;
  athletics: InstitutionFactValue;
};

function fact(value: string | null | undefined): InstitutionFactValue {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed) return { value: null, known: false };
  return { value: trimmed, known: true };
}

function formatPercent(value: number | null | undefined): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return `${Math.round(value * 100)}%`;
}

function formatMoney(value: number | null | undefined): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

function awardLevel(institution: CollegeInstitutionRecord): string | null {
  if (institution.predominantDegree === "2") return "Associate";
  if (institution.predominantDegree === "3") return "Bachelor";
  if (institution.predominantDegree === "4") return "Graduate (predominant)";
  if (institution.institutionType === "two_year") return "Two-year";
  if (institution.institutionType === "four_year") return "Four-year";
  return institution.predominantDegree;
}

export function buildInstitutionFactsView(input: {
  institution?: CollegeInstitutionRecord | null;
  program?: CollegeAthleticProgramRecord | null;
}): InstitutionFactsView {
  const institution = input.institution ?? null;
  const program = input.program ?? null;
  const cityState =
    institution && (institution.city || institution.state)
      ? [institution.city, institution.state].filter(Boolean).join(", ")
      : null;
  const athletics = program
    ? formatProgramLabel({
        governingBody: program.governingBody,
        division: program.division,
        subdivision: program.subdivision,
        conference: program.conference,
      })
    : null;
  return {
    institutionType: fact(institution?.institutionType?.replaceAll("_", " ") ?? null),
    ownershipControl: fact(institution?.ownershipControl?.replaceAll("_", " ") ?? null),
    awardLevel: fact(awardLevel(institution ?? ({ predominantDegree: null, institutionType: null } as CollegeInstitutionRecord))),
    enrollment:
      typeof institution?.studentPopulation === "number"
        ? { value: institution.studentPopulation.toLocaleString("en-US"), known: true }
        : fact(null),
    campusEnvironment: fact(institution?.campusEnvironment),
    admissionsUrl: fact(institution?.admissionsUrl),
    majors: fact(institution?.intendedMajors?.length ? institution.intendedMajors.join(", ") : null),
    graduationRate: fact(formatPercent(institution?.completionRate)),
    retentionRate: fact(formatPercent(institution?.retentionRate)),
    avgNetPrice: fact(formatMoney(institution?.avgNetPrice)),
    cityState: fact(cityState),
    locale: fact(institution?.campusEnvironment),
    athletics: fact(athletics),
  };
}

export function academicAlignmentExplanation(input: {
  athleteGpa?: string | null;
  institution?: CollegeInstitutionRecord | null;
}): string {
  const gpa = input.athleteGpa?.trim() || "";
  const athlete = gpa
    ? `Athlete GPA band on this session: ${gpa}.`
    : "Athlete GPA band is not stored on this session.";
  const admissions = input.institution?.admissionsUrl
    ? " School admissions page is stored."
    : " School admissions evidence is not stored.";
  const eligibility = " Eligibility expectations are not stored as official evidence.";
  return `${athlete}${admissions}${eligibility} FitMap does not estimate admissions probability.`;
}
