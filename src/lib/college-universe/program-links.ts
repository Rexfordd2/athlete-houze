/**
 * FitMap program resource links from stored URLs only.
 * Never guesses /roster, /coaches, or similar paths.
 * Safe http(s) hrefs only. Missing or unsafe values are omitted.
 */
export const SEARCH_PROGRAM_RESOURCE_KEYS = [
  "school",
  "athletics",
  "football",
  "roster",
  "coaches",
  "schedule",
  "questionnaire",
] as const;

export const DETAIL_PROGRAM_RESOURCE_KEYS = [
  ...SEARCH_PROGRAM_RESOURCE_KEYS,
  "admissions",
  "financial_aid",
  "academic_program",
] as const;

export type SearchProgramResourceKey = (typeof SEARCH_PROGRAM_RESOURCE_KEYS)[number];
export type ProgramResourceKey = (typeof DETAIL_PROGRAM_RESOURCE_KEYS)[number];

export const PROGRAM_RESOURCE_LABELS: Record<ProgramResourceKey, string> = {
  school: "School",
  athletics: "Athletics",
  football: "Football",
  roster: "Roster",
  coaches: "Coaches",
  schedule: "Schedule",
  questionnaire: "Questionnaire",
  admissions: "Admissions",
  financial_aid: "Financial aid",
  academic_program: "Academic program",
};

export type ProgramResourceVerificationState =
  | "verified"
  | "unverified"
  | "needs_recheck";

export type ProgramResourceLink = {
  key: ProgramResourceKey;
  label: string;
  href: string;
  verificationState: ProgramResourceVerificationState;
  lastVerifiedAt: string | null;
};

export type StoredProgramResourceInput = {
  officialWebsite?: string | null;
  admissionsUrl?: string | null;
  financialAidUrl?: string | null;
  academicProgramUrl?: string | null;
  officialAthleticsUrl?: string | null;
  sportPageUrl?: string | null;
  staffPageUrl?: string | null;
  rosterPageUrl?: string | null;
  schedulePageUrl?: string | null;
  recruitingQuestionnaireUrl?: string | null;
  verificationStatus?: string | null;
  lastVerifiedAt?: string | null;
};

const RESOURCE_FIELDS: Record<ProgramResourceKey, keyof StoredProgramResourceInput> = {
  school: "officialWebsite",
  athletics: "officialAthleticsUrl",
  football: "sportPageUrl",
  roster: "rosterPageUrl",
  coaches: "staffPageUrl",
  schedule: "schedulePageUrl",
  questionnaire: "recruitingQuestionnaireUrl",
  admissions: "admissionsUrl",
  financial_aid: "financialAidUrl",
  academic_program: "academicProgramUrl",
};

/** Stored http(s) URL only. Never constructs a path from a host. */
export function toSafeStoredHref(raw: string | null | undefined): string | null {
  const value = raw?.trim() ?? "";
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!parsed.hostname) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function verificationStateFromStatus(
  status: string | null | undefined,
): ProgramResourceVerificationState {
  const normalized = status?.trim().toLowerCase() ?? "";
  if (normalized === "verified") return "verified";
  if (normalized === "stale") return "needs_recheck";
  return "unverified";
}

export function buildProgramResourceLinks(
  input: StoredProgramResourceInput,
  keys: readonly ProgramResourceKey[] = SEARCH_PROGRAM_RESOURCE_KEYS,
): ProgramResourceLink[] {
  const verificationState = verificationStateFromStatus(input.verificationStatus);
  const lastVerifiedAt = input.lastVerifiedAt?.trim() || null;
  const links: ProgramResourceLink[] = [];
  for (const key of keys) {
    const href = toSafeStoredHref(input[RESOURCE_FIELDS[key]] as string | null | undefined);
    if (!href) continue;
    links.push({
      key,
      label: PROGRAM_RESOURCE_LABELS[key],
      href,
      verificationState,
      lastVerifiedAt,
    });
  }
  return links;
}

export function buildSearchProgramLinks(
  input: StoredProgramResourceInput,
): ProgramResourceLink[] {
  return buildProgramResourceLinks(input, SEARCH_PROGRAM_RESOURCE_KEYS);
}

export function buildDetailProgramLinks(
  input: StoredProgramResourceInput,
): ProgramResourceLink[] {
  return buildProgramResourceLinks(input, DETAIL_PROGRAM_RESOURCE_KEYS);
}

export function sanitizeStoredUrlFields<T extends StoredProgramResourceInput>(
  input: T,
): T {
  const next = { ...input };
  for (const field of Object.values(RESOURCE_FIELDS)) {
    const current = next[field];
    if (typeof current === "string" || current === null || current === undefined) {
      (next as StoredProgramResourceInput)[field] = toSafeStoredHref(current);
    }
  }
  return next;
}
