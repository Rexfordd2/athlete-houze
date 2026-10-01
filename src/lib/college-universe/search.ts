import type { CollegeUniverseStore } from "./store.types";
import type { CollegeAthleticProgramRecord, CollegeInstitutionRecord } from "./types";
import { NO_VERIFIED_FOOTBALL_COPY } from "./types";
import { dedupeCampuses } from "./campus-dedupe";
import { isRecruitingRelevantInstitution, institutionHasCollegiateAthletics } from "./recruiting-relevant";
import {
  buildDetailProgramLinks,
  buildSearchProgramLinks,
  toSafeStoredHref,
  type ProgramResourceLink,
} from "./program-links";

export type CollegeSearchFilters = {
  query?: string;
  city?: string;
  state?: string;
  /** Multiple intake-selected states. Takes precedence over the single-state control. */
  states?: string[];
  institutionType?: string;
  ownershipControl?: string;
  degreeLevel?: string;
  governingBody?: string;
  division?: string;
  /** Intake level keys such as college_fbs, college_d2, naia, and juco. */
  levels?: string[];
  conference?: string;
  sport?: string;
  intendedMajor?: string;
  campusEnvironment?: string;
  includeNonDegreeGranting?: boolean;
  footballStatus?:
    | "any"
    | "verified_active"
    | "none"
    | "unverified"
    | "inactive"
    | "returning"
    | "provisional"
    | "stale"
    | "discontinued";
  minPopulation?: number;
  maxPopulation?: number;
  maxNetPrice?: number;
  originLat?: number;
  originLon?: number;
  maxDistanceMiles?: number;
  includeHistorical?: boolean;
};

export type PublicInstitutionCard = {
  publicKey: string;
  programPublicKey: string | null;
  programName: string | null;
  officialName: string;
  city: string | null;
  state: string | null;
  country: string;
  institutionType: string | null;
  ownershipControl: string | null;
  predominantDegree: string | null;
  studentPopulation: number | null;
  campusEnvironment: string | null;
  avgNetPrice: number | null;
  footballStatus:
    | "verified_active"
    | "none"
    | "unverified"
    | "inactive"
    | "returning"
    | "provisional"
    | "stale"
    | "discontinued";
  footballCopy: string | null;
  governingBody: string | null;
  division: string | null;
  subdivision: string | null;
  conference: string | null;
  distanceMiles: number | null;
  programLinks: ProgramResourceLink[];
};

export const DEFAULT_COLLEGE_SEARCH_PAGE_SIZE = 25;
export const MAX_COLLEGE_SEARCH_PAGE_SIZE = 50;

export type CollegeSearchPage = {
  results: PublicInstitutionCard[];
  total: number;
  page: number;
  pageSize: number;
};

export type PublicInstitutionDetail = PublicInstitutionCard & {
  zipCode: string | null;
  officialWebsite: string | null;
  admissionsUrl: string | null;
  financialAidUrl: string | null;
  academicProgramUrl: string | null;
  institutionStatus: string;
  accreditationStatus: string | null;
  intendedMajors: string[];
  aliases: string[];
  campuses: Array<{ campusName: string; campusKind: string; city: string | null; state: string | null }>;
  programs: Array<{
    publicKey: string;
    programName: string | null;
    sport: string;
    governingBody: string;
    division: string | null;
    subdivision?: string | null;
    conference: string | null;
    programStatus: string;
    verificationStatus: string;
    lastVerifiedAt: string | null;
    officialAthleticsUrl: string | null;
    sportPageUrl: string | null;
    staffPageUrl: string | null;
    rosterPageUrl: string | null;
    schedulePageUrl: string | null;
    recruitingQuestionnaireUrl: string | null;
    links: ProgramResourceLink[];
    preferredSourceProvider?: string | null;
    sources?: Array<{
      provider: string;
      evidenceClass: string;
      applicableSeason: string | null;
      role: "preferred" | "supporting";
    }>;
  }>;
};

function haversineMiles(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 3958.8;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(a)));
}

function footballStatusFor(
  programs: CollegeAthleticProgramRecord[],
): PublicInstitutionCard["footballStatus"] {
  const football = programs.filter((row) => row.sport === "football");
  if (football.length === 0) return "none";
  if (football.some((row) => row.programStatus === "returning")) return "returning";
  if (football.some((row) => row.programStatus === "provisional")) return "provisional";
  if (football.some((row) => row.programStatus === "inactive")) return "inactive";
  if (football.some((row) => row.programStatus === "discontinued")) return "discontinued";
  const active = football.filter((row) => row.programStatus === "active");
  if (active.some((row) => row.verificationStatus === "verified")) return "verified_active";
  if (active.some((row) => row.verificationStatus === "stale")) return "stale";
  return "unverified";
}

function footballCopy(status: PublicInstitutionCard["footballStatus"]): string | null {
  if (status === "none") return NO_VERIFIED_FOOTBALL_COPY;
  return null;
}

function matchesQuery(
  institution: CollegeInstitutionRecord,
  aliases: string[],
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = [
    institution.officialName,
    institution.normalizedName,
    institution.city ?? "",
    institution.state ?? "",
    ...aliases,
  ]
    .join(" ")
    .toLowerCase();
  return hay.includes(q);
}

function programNameMatchesQuery(
  program: CollegeAthleticProgramRecord,
  query: string,
  sourceKeys: string[] = [],
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [program.programName ?? "", program.normalizedProgramName ?? "", ...sourceKeys]
    .join(" ")
    .toLowerCase()
    .includes(q);
}

export function footballProgramMatchesLevelFilters(
  program: CollegeAthleticProgramRecord,
  levels: readonly string[] | null | undefined,
): boolean {
  if (!levels || levels.length === 0) return true;
  const requested = new Set(levels);
  return (
    (requested.has("college_fbs") &&
      program.governingBody === "ncaa" &&
      program.division === "I" &&
      program.subdivision === "FBS") ||
    (requested.has("college_fcs") &&
      program.governingBody === "ncaa" &&
      program.division === "I" &&
      program.subdivision === "FCS") ||
    (requested.has("college_d2") &&
      program.governingBody === "ncaa" &&
      program.division === "II") ||
    (requested.has("college_d3") &&
      program.governingBody === "ncaa" &&
      program.division === "III") ||
    (requested.has("naia") && program.governingBody === "naia") ||
    (requested.has("juco") && program.governingBody === "njcaa") ||
    (requested.has("cccaa") && program.governingBody === "cccaa")
  );
}

function institutionMatchesFilters(
  institution: CollegeInstitutionRecord,
  instPrograms: CollegeAthleticProgramRecord[],
  instAliases: string[],
  filters: CollegeSearchFilters,
): { ok: boolean; distanceMiles: number | null; status: PublicInstitutionCard["footballStatus"] } {
  const status = footballStatusFor(instPrograms);
  if (
    filters.query &&
    !matchesQuery(
      institution,
      [
        ...instAliases,
        ...instPrograms.map((row) => row.programName ?? ""),
      ],
      filters.query,
    )
  ) {
    return { ok: false, distanceMiles: null, status };
  }
  if (filters.city && (institution.city ?? "").toLowerCase() !== filters.city.toLowerCase()) {
    return { ok: false, distanceMiles: null, status };
  }
  const selectedStates = Array.from(
    new Set((filters.states ?? []).map((state) => state.trim().toUpperCase()).filter(Boolean)),
  );
  if (
    selectedStates.length > 0 &&
    (!institution.state || !selectedStates.includes(institution.state.toUpperCase()))
  ) {
    return { ok: false, distanceMiles: null, status };
  }
  if (
    selectedStates.length === 0 &&
    filters.state &&
    institution.state !== filters.state.toUpperCase()
  ) {
    return { ok: false, distanceMiles: null, status };
  }
  if (filters.institutionType && institution.institutionType !== filters.institutionType) {
    return { ok: false, distanceMiles: null, status };
  }
  if (filters.ownershipControl && institution.ownershipControl !== filters.ownershipControl) {
    return { ok: false, distanceMiles: null, status };
  }
  if (
    filters.degreeLevel &&
    !institution.degreeLevels.includes(filters.degreeLevel) &&
    institution.predominantDegree !== filters.degreeLevel
  ) {
    return { ok: false, distanceMiles: null, status };
  }
  if (filters.campusEnvironment && institution.campusEnvironment !== filters.campusEnvironment) {
    return { ok: false, distanceMiles: null, status };
  }
  if (filters.intendedMajor && !institution.intendedMajors.includes(filters.intendedMajor)) {
    return { ok: false, distanceMiles: null, status };
  }
  const hasCollegiateAthletics = institutionHasCollegiateAthletics(instPrograms);
  if (
    !isRecruitingRelevantInstitution(institution, {
      includeNonDegreeGranting: filters.includeNonDegreeGranting,
      hasCollegiateAthletics,
    })
  ) {
    return { ok: false, distanceMiles: null, status };
  }
  if (filters.minPopulation != null && (institution.studentPopulation ?? 0) < filters.minPopulation) {
    return { ok: false, distanceMiles: null, status };
  }
  if (filters.maxPopulation != null && (institution.studentPopulation ?? Infinity) > filters.maxPopulation) {
    return { ok: false, distanceMiles: null, status };
  }
  if (filters.maxNetPrice != null && (institution.avgNetPrice ?? Infinity) > filters.maxNetPrice) {
    return { ok: false, distanceMiles: null, status };
  }
  if (filters.sport && !instPrograms.some((row) => row.sport === filters.sport)) {
    return { ok: false, distanceMiles: null, status };
  }
  if (
    filters.levels?.length &&
    !instPrograms.some(
      (row) => row.sport === "football" && footballProgramMatchesLevelFilters(row, filters.levels),
    )
  ) {
    return { ok: false, distanceMiles: null, status };
  }
  if (
    filters.governingBody &&
    !instPrograms.some(
      (row) => row.sport === "football" && row.governingBody === filters.governingBody,
    )
  ) {
    return { ok: false, distanceMiles: null, status };
  }
  if (
    filters.division &&
    !instPrograms.some(
      (row) => row.sport === "football" && row.division === filters.division,
    )
  ) {
    return { ok: false, distanceMiles: null, status };
  }
  if (
    filters.conference &&
    !instPrograms.some(
      (row) => row.sport === "football" && row.conference === filters.conference,
    )
  ) {
    return { ok: false, distanceMiles: null, status };
  }
  if (filters.footballStatus && filters.footballStatus !== "any" && status !== filters.footballStatus) {
    return { ok: false, distanceMiles: null, status };
  }
  let distanceMiles: number | null = null;
  if (
    filters.originLat != null &&
    filters.originLon != null &&
    institution.latitude != null &&
    institution.longitude != null
  ) {
    distanceMiles = haversineMiles(
      filters.originLat,
      filters.originLon,
      institution.latitude,
      institution.longitude,
    );
    if (filters.maxDistanceMiles != null && distanceMiles > filters.maxDistanceMiles) {
      return { ok: false, distanceMiles, status };
    }
  }
  return { ok: true, distanceMiles, status };
}

function toCard(
  institution: CollegeInstitutionRecord,
  instPrograms: CollegeAthleticProgramRecord[],
  status: PublicInstitutionCard["footballStatus"],
  distanceMiles: number | null,
  selectedProgram?: CollegeAthleticProgramRecord | null,
): PublicInstitutionCard {
  const football =
    selectedProgram ?? instPrograms.find((row) => row.sport === "football") ?? null;
  return {
    publicKey: institution.publicKey,
    programPublicKey: football?.publicKey ?? null,
    programName: football?.programName ?? institution.officialName,
    officialName: institution.officialName,
    city: institution.city,
    state: institution.state,
    country: institution.country,
    institutionType: institution.institutionType,
    ownershipControl: institution.ownershipControl,
    predominantDegree: institution.predominantDegree,
    studentPopulation: institution.studentPopulation,
    campusEnvironment: institution.campusEnvironment,
    avgNetPrice: institution.avgNetPrice,
    footballStatus: status,
    footballCopy: footballCopy(status),
    governingBody: football?.governingBody ?? null,
    division: football?.division ?? null,
    subdivision: football?.subdivision ?? null,
    conference: football?.conference ?? null,
    distanceMiles,
    programLinks: buildSearchProgramLinks({
      officialWebsite: institution.officialWebsite,
      officialAthleticsUrl: football?.officialAthleticsUrl,
      sportPageUrl: football?.sportPageUrl,
      staffPageUrl: football?.staffPageUrl,
      rosterPageUrl: football?.rosterPageUrl,
      schedulePageUrl: football?.schedulePageUrl,
      recruitingQuestionnaireUrl: football?.recruitingQuestionnaireUrl,
      verificationStatus:
        football?.verificationStatus ??
        (institution.lastVerifiedAt ? "verified" : "unverified"),
      lastVerifiedAt: football?.lastVerifiedAt ?? institution.lastVerifiedAt,
    }),
  };
}

export function clampCollegeSearchPage(page?: number, pageSize?: number): {
  page: number;
  pageSize: number;
} {
  const safePage = Number.isFinite(page) && (page ?? 0) > 0 ? Math.floor(page!) : 1;
  const requested = Number.isFinite(pageSize) && (pageSize ?? 0) > 0 ? Math.floor(pageSize!) : DEFAULT_COLLEGE_SEARCH_PAGE_SIZE;
  return {
    page: safePage,
    pageSize: Math.min(MAX_COLLEGE_SEARCH_PAGE_SIZE, requested),
  };
}

export async function searchCollegesPage(
  store: CollegeUniverseStore,
  filters: CollegeSearchFilters = {},
  paging: { page?: number; pageSize?: number } = {},
): Promise<CollegeSearchPage> {
  const { page, pageSize } = clampCollegeSearchPage(paging.page, paging.pageSize);
  if (filters.sport === "football" && store.searchProgramsPage) {
    const { hits, total } = await store.searchProgramsPage(filters, { page, pageSize });
    const cards: PublicInstitutionCard[] = [];
    for (const hit of hits) {
      const [institution, program] = await Promise.all([
        store.getInstitutionById(hit.institutionId),
        store.getProgramById(hit.programId),
      ]);
      if (!institution || !program || !institution.isPublished || !program.isPublished) continue;
      const instAliases = await store.listAliases(institution.id);
      const match = institutionMatchesFilters(
        institution,
        [program],
        instAliases.map((row) => row.alias),
        filters,
      );
      if (!match.ok) continue;
      cards.push(toCard(institution, [program], match.status, match.distanceMiles, program));
    }
    return { results: cards, total, page, pageSize };
  }
  if (store.searchInstitutionsPage) {
    const { ids, total } = await store.searchInstitutionsPage(filters, { page, pageSize });
    const cards: PublicInstitutionCard[] = [];
    for (const id of ids) {
      const institution = await store.getInstitutionById(id);
      if (!institution || !institution.isPublished) continue;
      const [instPrograms, instAliases] = await Promise.all([
        store.listPrograms({ institutionId: institution.id, publishedOnly: true }),
        store.listAliases(institution.id),
      ]);
      const match = institutionMatchesFilters(
        institution,
        instPrograms,
        instAliases.map((row) => row.alias),
        filters,
      );
      if (!match.ok) continue;
      cards.push(toCard(institution, instPrograms, match.status, match.distanceMiles));
    }
    return { results: cards, total, page, pageSize };
  }
  const [institutions, programs, aliases, mappings] = await Promise.all([
    store.listInstitutions(),
    store.listPrograms({ publishedOnly: true }),
    store.listAliases(),
    store.listProgramSources(),
  ]);
  const sourcesByProgram = new Map<string, string[]>();
  for (const mapping of mappings) {
    const list = sourcesByProgram.get(mapping.athleticProgramId) ?? [];
    list.push(mapping.sourceProgramKey, mapping.sourceProvider);
    sourcesByProgram.set(mapping.athleticProgramId, list);
  }
  const programsByInst = new Map<string, CollegeAthleticProgramRecord[]>();
  for (const program of programs) {
    const list = programsByInst.get(program.institutionId) ?? [];
    list.push(program);
    programsByInst.set(program.institutionId, list);
  }
  const aliasesByInst = new Map<string, string[]>();
  for (const alias of aliases) {
    const list = aliasesByInst.get(alias.institutionId) ?? [];
    list.push(alias.alias);
    aliasesByInst.set(alias.institutionId, list);
  }
  const cards: PublicInstitutionCard[] = [];
  for (const institution of institutions) {
    if (!institution.isPublished) continue;
    const instPrograms = programsByInst.get(institution.id) ?? [];
    const instAliases = aliasesByInst.get(institution.id) ?? [];
    if (filters.sport === "football") {
      const footballPrograms = instPrograms.filter((row) => row.sport === "football");
      const directProgramMatches = filters.query?.trim()
        ? footballPrograms.filter((program) =>
            programNameMatchesQuery(
              program,
              filters.query ?? "",
              sourcesByProgram.get(program.id) ?? [],
            ),
          )
        : [];
      // If a branded program name matches, do not let the canonical
      // institution name/city pull sibling teams into the result. A query for
      // the canonical institution still returns every program it operates.
      const candidatePrograms =
        directProgramMatches.length > 0 ? directProgramMatches : footballPrograms;
      for (const program of candidatePrograms) {
        const match = institutionMatchesFilters(institution, [program], instAliases, filters);
        if (!match.ok) continue;
        cards.push(toCard(institution, [program], match.status, match.distanceMiles, program));
      }
      continue;
    }
    const match = institutionMatchesFilters(institution, instPrograms, instAliases, filters);
    if (!match.ok) continue;
    cards.push(toCard(institution, instPrograms, match.status, match.distanceMiles));
  }
  cards.sort((a, b) =>
    (a.programName ?? a.officialName).localeCompare(b.programName ?? b.officialName),
  );
  const start = (page - 1) * pageSize;
  return {
    results: cards.slice(start, start + pageSize),
    total: cards.length,
    page,
    pageSize,
  };
}

export async function searchColleges(
  store: CollegeUniverseStore,
  filters: CollegeSearchFilters = {},
): Promise<PublicInstitutionCard[]> {
  const page = await searchCollegesPage(store, filters, {
    page: 1,
    pageSize: MAX_COLLEGE_SEARCH_PAGE_SIZE,
  });
  if (page.total <= page.pageSize) return page.results;
  const all = await searchCollegesPage(store, filters, {
    page: 1,
    pageSize: MAX_COLLEGE_SEARCH_PAGE_SIZE,
  });
  const collected = [...all.results];
  const pages = Math.ceil(page.total / MAX_COLLEGE_SEARCH_PAGE_SIZE);
  for (let next = 2; next <= pages; next += 1) {
    const more = await searchCollegesPage(store, filters, {
      page: next,
      pageSize: MAX_COLLEGE_SEARCH_PAGE_SIZE,
    });
    collected.push(...more.results);
  }
  return collected;
}

export async function getPublicInstitutionDetail(
  store: CollegeUniverseStore,
  publicKey: string,
): Promise<PublicInstitutionDetail | null> {
  const institution = await store.getInstitutionByPublicKey(publicKey);
  if (!institution || !institution.isPublished) return null;
  const [programs, aliases, campuses, mappings] = await Promise.all([
    store.listPrograms({ institutionId: institution.id, publishedOnly: true }),
    store.listAliases(institution.id),
    store.listCampuses(institution.id),
    store.listProgramSources(),
  ]);
  const match = institutionMatchesFilters(institution, programs, aliases.map((row) => row.alias), {});
  const card = toCard(institution, programs, match.status, match.distanceMiles);
  return {
    ...card,
    zipCode: institution.zipCode,
    officialWebsite: toSafeStoredHref(institution.officialWebsite),
    admissionsUrl: toSafeStoredHref(institution.admissionsUrl),
    financialAidUrl: toSafeStoredHref(institution.financialAidUrl),
    academicProgramUrl: toSafeStoredHref(institution.academicProgramUrl),
    institutionStatus: institution.institutionStatus,
    accreditationStatus: institution.accreditationStatus,
    intendedMajors: institution.intendedMajors,
    aliases: aliases.map((row) => row.alias),
    campuses: dedupeCampuses(
      campuses.map((row) => ({
        campusName: row.campusName,
        campusKind: row.campusKind,
        city: row.city,
        state: row.state,
      })),
      institution.officialName,
    ),
    programs: programs.map((row) => {
      const programSources = mappings.filter((mapping) => mapping.athleticProgramId === row.id);
      return {
        publicKey: row.publicKey,
        programName: row.programName ?? institution.officialName,
        sport: row.sport,
        governingBody: row.governingBody,
        division: row.division,
        subdivision: row.subdivision,
        conference: row.conference,
        programStatus: row.programStatus,
        verificationStatus: row.verificationStatus,
        lastVerifiedAt: row.lastVerifiedAt,
        officialAthleticsUrl: toSafeStoredHref(row.officialAthleticsUrl),
        sportPageUrl: toSafeStoredHref(row.sportPageUrl),
        staffPageUrl: toSafeStoredHref(row.staffPageUrl),
        rosterPageUrl: toSafeStoredHref(row.rosterPageUrl),
        schedulePageUrl: toSafeStoredHref(row.schedulePageUrl),
        recruitingQuestionnaireUrl: toSafeStoredHref(row.recruitingQuestionnaireUrl),
        links: buildDetailProgramLinks({
          officialWebsite: institution.officialWebsite,
          admissionsUrl: institution.admissionsUrl,
          financialAidUrl: institution.financialAidUrl,
          academicProgramUrl: institution.academicProgramUrl,
          officialAthleticsUrl: row.officialAthleticsUrl,
          sportPageUrl: row.sportPageUrl,
          staffPageUrl: row.staffPageUrl,
          rosterPageUrl: row.rosterPageUrl,
          schedulePageUrl: row.schedulePageUrl,
          recruitingQuestionnaireUrl: row.recruitingQuestionnaireUrl,
          verificationStatus: row.verificationStatus,
          lastVerifiedAt: row.lastVerifiedAt ?? institution.lastVerifiedAt,
        }),
        preferredSourceProvider: row.sourceProvider ?? null,
        sources: programSources.map((mapping) => ({
          provider: mapping.sourceProvider,
          evidenceClass: mapping.evidenceClass,
          applicableSeason: mapping.applicableSeason,
          role:
            mapping.sourceProvider === row.sourceProvider &&
            mapping.sourceProgramKey === row.sourceProgramKey
              ? ("preferred" as const)
              : ("supporting" as const),
        })),
      };
    }),
  };
}

export function publicPayloadHasInternalIds(value: unknown): boolean {
  const text = JSON.stringify(value);
  return /"[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}"/i.test(
    text,
  );
}
