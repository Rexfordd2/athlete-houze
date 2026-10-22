import { athleticsHost } from "./candidate-pool";
import { normalizeInstitutionName, normalizeState } from "./identity";
import { REVIEWED_FOOTBALL_ALIASES } from "./reviewed-football-aliases";

/**
 * Public sources already imported into the college universe. A legacy catalog
 * row may be closed only when one of these sources already publishes the
 * football program. EADA is federal sponsorship evidence, not association
 * membership.
 */
export const AUTHORITATIVE_FOOTBALL_SOURCES = new Set([
  "ncaa",
  "eada",
  "reviewed_official_sample",
]);

const CAMPUS_QUALIFIERS = new Set(["campus", "immersion", "main", "tempe"]);

const STATE_ABBREVIATIONS: Record<string, string> = {
  alabama: "AL",
  alaska: "AK",
  arizona: "AZ",
  arkansas: "AR",
  california: "CA",
  colorado: "CO",
  connecticut: "CT",
  delaware: "DE",
  florida: "FL",
  fla: "FL",
  georgia: "GA",
  hawaii: "HI",
  idaho: "ID",
  illinois: "IL",
  indiana: "IN",
  iowa: "IA",
  kansas: "KS",
  kan: "KS",
  kentucky: "KY",
  ky: "KY",
  louisiana: "LA",
  maine: "ME",
  maryland: "MD",
  massachusetts: "MA",
  michigan: "MI",
  mich: "MI",
  minnesota: "MN",
  mississippi: "MS",
  missouri: "MO",
  montana: "MT",
  nebraska: "NE",
  nevada: "NV",
  "new hampshire": "NH",
  "new jersey": "NJ",
  "new mexico": "NM",
  "new york": "NY",
  "north carolina": "NC",
  "north dakota": "ND",
  ohio: "OH",
  oklahoma: "OK",
  okla: "OK",
  oregon: "OR",
  pennsylvania: "PA",
  "rhode island": "RI",
  "south carolina": "SC",
  "south dakota": "SD",
  tennessee: "TN",
  tenn: "TN",
  texas: "TX",
  utah: "UT",
  vermont: "VT",
  virginia: "VA",
  washington: "WA",
  "west virginia": "WV",
  wisconsin: "WI",
  wyoming: "WY",
};

const DIRECTORY_HOSTS = new Set([
  "ncaa.org",
  "ncaaorg.s3.amazonaws.com",
  "naia.org",
  "njcaa.org",
  "cccaasports.org",
  "ed.gov",
  "collegescorecard.ed.gov",
  "nces.ed.gov",
  "wikipedia.org",
]);

export type LegacyResolutionInstitution = {
  id: string;
  officialName: string;
  normalizedName: string;
  state: string | null;
  officialWebsite: string | null;
};

export type LegacyResolutionProgram = {
  id: string;
  institutionId: string;
  isPublished: boolean;
  sport: string;
  officialAthleticsUrl: string | null;
  sportPageUrl: string | null;
  sourceProviders: string[];
};

export type LegacyExceptionSubject = {
  title: string;
  state: string | null;
  athleticsUrl: string | null;
};

export type LegacyResolution =
  | {
      outcome: "covered_by_official_program";
      institutionId: string;
      programId: string;
      method:
        | "exact_name_state"
        | "campus_suffix"
        | "unique_official_name"
        | "athletics_host"
        | "reviewed_alias";
      officialSources: string[];
    }
  | {
      outcome: "ambiguous";
      reason: "multiple_institutions" | "multiple_official_programs";
      candidateCount: number;
    }
  | {
      outcome: "institution_without_official_football";
      institutionId: string;
    }
  | { outcome: "no_authoritative_match" };

function canonicalState(value: string | null | undefined): string | null {
  const normalized = normalizeState(value);
  if (!normalized) return null;
  if (/^[A-Z]{2}$/.test(normalized)) return normalized;
  return stateAbbreviation(normalized) ?? normalized;
}

function sameState(left: string | null | undefined, right: string | null | undefined): boolean {
  const a = canonicalState(left);
  const b = canonicalState(right);
  return Boolean(a && b && a === b);
}

function campusSuffixTokens(longer: string, shorter: string): string[] | null {
  if (!shorter || longer === shorter) return longer === shorter ? [] : null;
  if (!longer.startsWith(`${shorter} `)) return null;
  return longer.slice(shorter.length).trim().split(/\s+/).filter(Boolean);
}

function isCampusSuffix(tokens: string[]): boolean {
  return tokens.length > 0 && tokens.every((token) => CAMPUS_QUALIFIERS.has(token));
}

function stateAbbreviation(value: string): string | null {
  const normalized = value.trim().toLowerCase().replace(/[.'’]/g, "").replace(/\s+/g, " ");
  if (/^[a-z]{2}$/.test(normalized)) return normalized.toUpperCase();
  return STATE_ABBREVIATIONS[normalized] ?? null;
}

/**
 * Use a state written in the legacy title when the row itself has none.
 * A conflicting pair is left intact so the matcher cannot pick a state.
 */
export function legacyMatchSubject(
  title: string,
  state: string | null | undefined,
): { name: string; state: string | null } {
  let name = title.trim();
  const ownState = canonicalState(state);
  const parenthetical = name.match(/\s*\(([^)]+)\)\s*$/);
  const parenState = parenthetical ? stateAbbreviation(parenthetical[1] ?? "") : null;
  const dashed = name.match(/\s+-\s+(.+)$/);
  const dashState = dashed ? stateAbbreviation(dashed[1] ?? "") : null;
  const embedded = parenState ?? dashState;
  if (embedded && ownState && embedded !== ownState) {
    return { name, state: ownState };
  }
  if (embedded && parenthetical && parenState) {
    name = name.slice(0, parenthetical.index).trim();
  } else if (embedded && dashed && dashState) {
    name = name.slice(0, dashed.index).trim();
  }
  return { name, state: ownState ?? embedded };
}

function tokenPrefix(needle: string[], tokens: string[]): boolean {
  return (
    needle.length > 1 &&
    needle.length <= tokens.length &&
    needle.every((token, index) => tokens[index] === token)
  );
}

function nameMethod(
  legacyName: string,
  institutionName: string,
): "exact_name_state" | "campus_suffix" | null {
  if (legacyName === institutionName) return "exact_name_state";
  const extra =
    campusSuffixTokens(institutionName, legacyName) ??
    campusSuffixTokens(legacyName, institutionName);
  if (extra && isCampusSuffix(extra)) return "campus_suffix";
  return null;
}

function officialSources(program: LegacyResolutionProgram): string[] {
  return [...new Set(program.sourceProviders.filter((provider) => AUTHORITATIVE_FOOTBALL_SOURCES.has(provider)))];
}

function officialProgramsFor(
  institutionId: string,
  programs: readonly LegacyResolutionProgram[],
): LegacyResolutionProgram[] {
  return programs.filter(
    (program) =>
      program.institutionId === institutionId &&
      program.isPublished &&
      program.sport === "football" &&
      officialSources(program).length > 0,
  );
}

function isDirectoryHost(host: string | null): boolean {
  if (!host) return true;
  if (DIRECTORY_HOSTS.has(host)) return true;
  return [...DIRECTORY_HOSTS].some((blocked) => host === blocked || host.endsWith(`.${blocked}`));
}

function decideInstitution(
  institution: LegacyResolutionInstitution,
  programs: readonly LegacyResolutionProgram[],
  method:
    | "exact_name_state"
    | "campus_suffix"
    | "unique_official_name"
    | "athletics_host"
    | "reviewed_alias",
): LegacyResolution {
  const official = officialProgramsFor(institution.id, programs);
  if (official.length === 1) {
    return {
      outcome: "covered_by_official_program",
      institutionId: institution.id,
      programId: official[0]!.id,
      method,
      officialSources: officialSources(official[0]!),
    };
  }
  if (official.length > 1) {
    return {
      outcome: "ambiguous",
      reason: "multiple_official_programs",
      candidateCount: official.length,
    };
  }
  return { outcome: "institution_without_official_football", institutionId: institution.id };
}

export function classifyLegacyFootballException(
  subject: LegacyExceptionSubject,
  institutions: readonly LegacyResolutionInstitution[],
  programs: readonly LegacyResolutionProgram[],
): LegacyResolution {
  const subjectMatch = legacyMatchSubject(subject.title, subject.state);
  const legacyName = normalizeInstitutionName(subjectMatch.name);
  const named = institutions
    .filter((institution) => sameState(institution.state, subjectMatch.state))
    .map((institution) => ({
      institution,
      method: nameMethod(legacyName, institution.normalizedName),
    }))
    .filter((row): row is { institution: LegacyResolutionInstitution; method: "exact_name_state" | "campus_suffix" } =>
      row.method !== null,
    );

  if (named.length === 1) {
    return decideInstitution(named[0]!.institution, programs, named[0]!.method);
  }
  if (named.length > 1) {
    return {
      outcome: "ambiguous",
      reason: "multiple_institutions",
      candidateCount: named.length,
    };
  }

  const alias = REVIEWED_FOOTBALL_ALIASES.find(
    (row) =>
      normalizeInstitutionName(row.alias) === legacyName &&
      (!subjectMatch.state || sameState(row.state, subjectMatch.state)),
  );
  if (alias) {
    const canonical = institutions.find(
      (institution) =>
        institution.normalizedName === normalizeInstitutionName(alias.officialName) &&
        sameState(institution.state, alias.state),
    );
    if (canonical) return decideInstitution(canonical, programs, "reviewed_alias");
  }

  const needle = legacyName.split(" ").filter(Boolean);
  const inState = institutions.filter((institution) => sameState(institution.state, subjectMatch.state));
  const scoped = inState.length > 0 || !normalizeState(subject.state) ? (inState.length > 0 ? inState : institutions) : inState;
  const loose = scoped.filter((institution) => {
    const tokens = institution.normalizedName.split(" ").filter(Boolean);
    if (needle.length === 1) return tokens.includes(needle[0] ?? "");
    return tokenPrefix(needle, tokens);
  });
  if (loose.length === 1) {
    return decideInstitution(loose[0]!, programs, "unique_official_name");
  }
  if (loose.length > 1) {
    return {
      outcome: "ambiguous",
      reason: "multiple_institutions",
      candidateCount: loose.length,
    };
  }

  const host = athleticsHost(subject.athleticsUrl);
  if (isDirectoryHost(host)) return { outcome: "no_authoritative_match" };

  const hostInstitutions = new Map<string, LegacyResolutionInstitution>();
  for (const institution of institutions) {
    if (athleticsHost(institution.officialWebsite) === host) {
      hostInstitutions.set(institution.id, institution);
    }
  }
  for (const program of programs) {
    const programHost =
      athleticsHost(program.officialAthleticsUrl) ?? athleticsHost(program.sportPageUrl);
    if (programHost !== host) continue;
    const institution = institutions.find((row) => row.id === program.institutionId);
    if (institution) hostInstitutions.set(institution.id, institution);
  }
  if (hostInstitutions.size === 1) {
    return decideInstitution([...hostInstitutions.values()][0]!, programs, "athletics_host");
  }
  if (hostInstitutions.size > 1) {
    return {
      outcome: "ambiguous",
      reason: "multiple_institutions",
      candidateCount: hostInstitutions.size,
    };
  }
  return { outcome: "no_authoritative_match" };
}

export function legacyExclusionReason(resolution: LegacyResolution): string | null {
  switch (resolution.outcome) {
    case "covered_by_official_program":
      return null;
    case "ambiguous":
      return resolution.reason === "multiple_institutions"
        ? "More than one public institution matches this legacy name. It stays excluded from recommendations until a single school is confirmed."
        : "The matched institution has more than one official football program. It stays excluded until the program is confirmed.";
    case "institution_without_official_football":
      return "A public institution matches this name, but no NCAA workbook, EADA, or reviewed official football program is published for it. The program is missing from our catalog. This is not a finding that the institution does not sponsor football, so no program was created.";
    case "no_authoritative_match":
      return "No Scorecard, IPEDS, NCAA workbook, or EADA record matches this legacy catalog name. The legacy list is not sponsorship evidence, so the school stays excluded.";
  }
}
