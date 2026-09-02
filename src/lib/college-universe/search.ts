import type { CollegeUniverseStore } from "./store.types";
import type { CollegeAthleticProgramRecord, CollegeInstitutionRecord } from "./types";
import { NO_VERIFIED_FOOTBALL_COPY } from "./types";

export type CollegeSearchFilters = {
  query?: string;
  city?: string;
  state?: string;
  institutionType?: string;
  ownershipControl?: string;
  degreeLevel?: string;
  governingBody?: string;
  division?: string;
  conference?: string;
  sport?: string;
  intendedMajor?: string;
  campusEnvironment?: string;
  footballStatus?:
    | "any"
    | "verified_active"
    | "none"
    | "unverified"
    | "inactive"
    | "returning"
    | "provisional"
    | "stale";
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
  conference: string | null;
  distanceMiles: number | null;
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
    sport: string;
    governingBody: string;
    division: string | null;
    conference: string | null;
    programStatus: string;
    lastVerifiedAt: string | null;
    officialAthleticsUrl: string | null;
    staffPageUrl: string | null;
    rosterPageUrl: string | null;
    recruitingQuestionnaireUrl: string | null;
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

export async function searchColleges(
  store: CollegeUniverseStore,
  filters: CollegeSearchFilters = {},
): Promise<PublicInstitutionCard[]> {
  const institutions = await store.listInstitutions();
  const programs = await store.listPrograms({ publishedOnly: true });
  const aliases = await store.listAliases();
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
    const status = footballStatusFor(instPrograms);
    const football = instPrograms.find((row) => row.sport === "football");
    if (filters.query && !matchesQuery(institution, instAliases, filters.query)) continue;
    if (filters.city && (institution.city ?? "").toLowerCase() !== filters.city.toLowerCase()) {
      continue;
    }
    if (filters.state && institution.state !== filters.state.toUpperCase()) continue;
    if (filters.institutionType && institution.institutionType !== filters.institutionType) {
      continue;
    }
    if (filters.ownershipControl && institution.ownershipControl !== filters.ownershipControl) {
      continue;
    }
    if (
      filters.degreeLevel &&
      !institution.degreeLevels.includes(filters.degreeLevel) &&
      institution.predominantDegree !== filters.degreeLevel
    ) {
      continue;
    }
    if (filters.campusEnvironment && institution.campusEnvironment !== filters.campusEnvironment) {
      continue;
    }
    if (filters.intendedMajor && !institution.intendedMajors.includes(filters.intendedMajor)) {
      continue;
    }
    if (filters.minPopulation != null && (institution.studentPopulation ?? 0) < filters.minPopulation) {
      continue;
    }
    if (filters.maxPopulation != null && (institution.studentPopulation ?? Infinity) > filters.maxPopulation) {
      continue;
    }
    if (filters.maxNetPrice != null && (institution.avgNetPrice ?? Infinity) > filters.maxNetPrice) {
      continue;
    }
    if (filters.sport) {
      const hasSport = instPrograms.some((row) => row.sport === filters.sport);
      if (!hasSport) continue;
    }
    if (filters.governingBody && football?.governingBody !== filters.governingBody) continue;
    if (filters.division && football?.division !== filters.division) continue;
    if (filters.conference && football?.conference !== filters.conference) continue;
    if (filters.footballStatus && filters.footballStatus !== "any" && status !== filters.footballStatus) {
      continue;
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
        continue;
      }
    }

    cards.push({
      publicKey: institution.publicKey,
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
      conference: football?.conference ?? null,
      distanceMiles,
    });
  }

  return cards.sort((a, b) => a.officialName.localeCompare(b.officialName));
}

export async function getPublicInstitutionDetail(
  store: CollegeUniverseStore,
  publicKey: string,
): Promise<PublicInstitutionDetail | null> {
  const institution = await store.getInstitutionByPublicKey(publicKey);
  if (!institution || !institution.isPublished) return null;
  const [programs, aliases, campuses] = await Promise.all([
    store.listPrograms({ institutionId: institution.id, publishedOnly: true }),
    store.listAliases(institution.id),
    store.listCampuses(institution.id),
  ]);
  const cards = await searchColleges(store, { state: institution.state ?? undefined });
  const matched = cards.find((row) => row.publicKey === institution.publicKey);
  if (!matched) return null;
  return {
    ...matched,
    zipCode: institution.zipCode,
    officialWebsite: institution.officialWebsite,
    admissionsUrl: institution.admissionsUrl,
    financialAidUrl: institution.financialAidUrl,
    academicProgramUrl: institution.academicProgramUrl,
    institutionStatus: institution.institutionStatus,
    accreditationStatus: institution.accreditationStatus,
    intendedMajors: institution.intendedMajors,
    aliases: aliases.map((row) => row.alias),
    campuses: campuses.map((row) => ({
      campusName: row.campusName,
      campusKind: row.campusKind,
      city: row.city,
      state: row.state,
    })),
    programs: programs.map((row) => ({
      publicKey: row.publicKey,
      sport: row.sport,
      governingBody: row.governingBody,
      division: row.division,
      conference: row.conference,
      programStatus: row.programStatus,
      lastVerifiedAt: row.lastVerifiedAt,
      officialAthleticsUrl: row.officialAthleticsUrl,
      staffPageUrl: row.staffPageUrl,
      rosterPageUrl: row.rosterPageUrl,
      recruitingQuestionnaireUrl: row.recruitingQuestionnaireUrl,
    })),
  };
}

export function publicPayloadHasInternalIds(value: unknown): boolean {
  const text = JSON.stringify(value);
  return /"[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}"/i.test(
    text,
  );
}
