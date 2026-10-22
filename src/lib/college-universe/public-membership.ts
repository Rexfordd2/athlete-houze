import { COLLEGE_UNIVERSE_IMPORTER_VERSION } from "./types";
import {
  buildIdentityIndex,
  normalizeInstitutionName,
  normalizeState,
  resolveInstitutionIdentity,
  type IdentityIndex,
} from "./identity";
import type { CollegeUniverseStore } from "./store.types";
import type {
  CollegeInstitutionRecord,
  GoverningBody,
} from "./types";

export const PUBLIC_MEMBERSHIP_SOURCES = {
  ncaaMemberList: "https://web3.ncaa.org/directory/api/directory/memberList?type=12",
  ncaaDirectoryPage: "https://www.ncaa.org/about-us/membership-directory/",
  naiaPdf: "https://www.naia.org/wp-content/uploads/2026/07/2026-2027_NAIA_Institutions.pdf",
  cccaaPdf:
    "https://d2o2figo6ddd0g.cloudfront.net/b/f/vkiv1g990c7hwi/2026-27_3C2A_Directory_Updated_09012026.pdf",
  cccaaPage:
    "https://3c2asports.org/about/directory/2026-27_3C2A_Directory_Updated_09012026.pdf",
  njcaaMembers: "https://www.njcaa.org/member_colleges/directory/members",
} as const;

export type PublicMembershipRow = {
  officialName: string;
  state: string | null;
  city: string | null;
  governingBody: Extract<GoverningBody, "ncaa" | "naia" | "njcaa" | "cccaa">;
  division: string | null;
  subdivision: string | null;
  conference: string | null;
  membershipStatus: "active" | "provisional" | "inactive";
  provisionalOrReclassifying: boolean;
  source: string;
};

export type PublicMembershipParse = {
  rows: PublicMembershipRow[];
  rejected: number;
  releaseVersion: string | null;
};

const NAIA_MEMBER_LINE = /^(.+?)\s+[–—-]\s+([A-Z]{2})(?:\s+(.+))?$/;
const CCCAA_TOC_LINE = /^(.+?)\s+(?:\.\s+){2,}(\d+)\s*$/;
const CCCAA_SECTION =
  /conference|alliance|overview|board of directors|management council|championship|affiliate|presidents|table of contents|directory/i;

export function reorderDirectoryName(name: string): string | null {
  const trimmed = name.trim();
  const rules: Array<[RegExp, (body: string) => string]> = [
    [/^(.+),\s+The College of$/i, (body) => `The College of ${body}`],
    [/^(.+),\s+College of the$/i, (body) => `College of the ${body}`],
    [/^(.+),\s+College of$/i, (body) => `College of ${body}`],
    [/^(.+),\s+University of$/i, (body) => `University of ${body}`],
    [/^(.+),\s+The$/i, (body) => `The ${body}`],
  ];
  for (const [pattern, format] of rules) {
    const match = trimmed.match(pattern);
    if (match?.[1]) return format(match[1].trim());
  }
  return null;
}

export function parseNcaaMemberList(payload: unknown): PublicMembershipParse {
  if (!Array.isArray(payload)) {
    throw new Error("NCAA member list was not a JSON array");
  }
  const rows: PublicMembershipRow[] = [];
  let rejected = 0;
  let releaseVersion: string | null = null;
  for (const item of payload) {
    if (!item || typeof item !== "object") {
      rejected += 1;
      continue;
    }
    const record = item as Record<string, unknown>;
    if (releaseVersion == null && record.academicYear != null) {
      releaseVersion = String(record.academicYear);
    }
    const officialName = typeof record.nameOfficial === "string" ? record.nameOfficial.trim() : "";
    const address =
      record.memberOrgAddress && typeof record.memberOrgAddress === "object"
        ? (record.memberOrgAddress as Record<string, unknown>)
        : {};
    const state = typeof address.state === "string" ? address.state.trim().toUpperCase() : "";
    const city = typeof address.city === "string" ? address.city.trim() : "";
    if (!officialName || !state || record.deactive === "Y") {
      rejected += 1;
      continue;
    }
    const provisional = record.provisionalMember === true;
    const reclassifying = record.reclassYear != null || record.reclassDivision != null;
    const division =
      typeof record.divisionRoman === "string" && record.divisionRoman.trim()
        ? record.divisionRoman.trim()
        : null;
    const conference =
      typeof record.conferenceName === "string" ? record.conferenceName.trim() : "";
    rows.push({
      officialName,
      state,
      city: city || null,
      governingBody: "ncaa",
      division,
      subdivision: null,
      conference: conference || null,
      membershipStatus: provisional ? "provisional" : "active",
      provisionalOrReclassifying: provisional || reclassifying,
      source: "ncaa",
    });
  }
  return { rows, rejected, releaseVersion };
}

export function parseNaiaInstitutionDirectory(text: string): PublicMembershipParse {
  const rows: PublicMembershipRow[] = [];
  let rejected = 0;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/member institutions|total schools|national association/i.test(line)) continue;
    const match = line.match(NAIA_MEMBER_LINE);
    if (!match?.[1] || !match[2]) {
      rejected += 1;
      continue;
    }
    const officialName = match[1].replace(/\s+/g, " ").trim();
    if (!officialName) {
      rejected += 1;
      continue;
    }
    rows.push({
      officialName,
      state: match[2],
      city: null,
      governingBody: "naia",
      division: null,
      subdivision: null,
      conference: match[3]?.replace(/\s+/g, " ").trim() || null,
      membershipStatus: "active",
      provisionalOrReclassifying: false,
      source: "naia",
    });
  }
  return { rows, rejected, releaseVersion: "2026-2027" };
}

export function parseCccaaDirectoryText(text: string): PublicMembershipParse {
  const rows: PublicMembershipRow[] = [];
  const seen = new Set<string>();
  let rejected = 0;
  for (const rawLine of text.split(/\r?\n/)) {
    const match = rawLine.trim().match(CCCAA_TOC_LINE);
    if (!match?.[1] || !match[2]) continue;
    const page = Number(match[2]);
    if (!Number.isFinite(page) || page < 26) continue;
    const officialName = match[1].replace(/\s+/g, " ").trim();
    if (!officialName || CCCAA_SECTION.test(officialName)) {
      rejected += 1;
      continue;
    }
    const key = officialName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({
      officialName,
      state: "CA",
      city: null,
      governingBody: "cccaa",
      division: null,
      subdivision: null,
      conference: null,
      membershipStatus: "active",
      provisionalOrReclassifying: false,
      source: "cccaa",
    });
  }
  return { rows, rejected, releaseVersion: "2026-27" };
}

/** The public NJCAA directory is a client shell when member rows are not in the HTML. */
export function njcaaDirectoryIsUnparsedShell(html: string): boolean {
  const withoutScripts = html.replace(/<script[\s\S]*?<\/script>/gi, " ");
  const text = withoutScripts.replace(/<[^>]+>/g, " ");
  const tableRows = (html.match(/<tr\b/gi) ?? []).length;
  const mentionsMembers = /member college/i.test(text);
  const shell = /id=["']root["']/.test(html);
  return shell && !(mentionsMembers && tableRows > 5);
}

const STATE_NAME_BY_ABBR: Record<string, string> = {
  AL: "alabama",
  AK: "alaska",
  AZ: "arizona",
  AR: "arkansas",
  CA: "california",
  CO: "colorado",
  CT: "connecticut",
  DE: "delaware",
  DC: "district of columbia",
  FL: "florida",
  GA: "georgia",
  HI: "hawaii",
  ID: "idaho",
  IL: "illinois",
  IN: "indiana",
  IA: "iowa",
  KS: "kansas",
  KY: "kentucky",
  LA: "louisiana",
  ME: "maine",
  MD: "maryland",
  MA: "massachusetts",
  MI: "michigan",
  MN: "minnesota",
  MS: "mississippi",
  MO: "missouri",
  MT: "montana",
  NE: "nebraska",
  NV: "nevada",
  NH: "new hampshire",
  NJ: "new jersey",
  NM: "new mexico",
  NY: "new york",
  NC: "north carolina",
  ND: "north dakota",
  OH: "ohio",
  OK: "oklahoma",
  OR: "oregon",
  PA: "pennsylvania",
  RI: "rhode island",
  SC: "south carolina",
  SD: "south dakota",
  TN: "tennessee",
  TX: "texas",
  UT: "utah",
  VT: "vermont",
  VA: "virginia",
  WA: "washington",
  WV: "west virginia",
  WI: "wisconsin",
  WY: "wyoming",
};

/** Drop a trailing "(Indiana)" only when it repeats this row's state. */
export function stripTrailingStateDisambiguator(
  name: string,
  state: string | null,
): string | null {
  const abbreviation = normalizeState(state);
  const stateName = abbreviation ? STATE_NAME_BY_ABBR[abbreviation] : null;
  if (!abbreviation || !stateName) return null;
  const match = name.trim().match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  const base = match?.[1]?.trim() ?? "";
  const inner = match?.[2]?.trim().toLowerCase() ?? "";
  if (!base || (inner !== stateName && inner !== abbreviation.toLowerCase())) return null;
  return base;
}

export type MembershipMatch = {
  institution: CollegeInstitutionRecord;
  method: "name_state" | "reordered_name" | "unique_prefix" | "state_disambiguator";
};

export function matchPublicMembershipInstitution(
  row: PublicMembershipRow,
  institutions: readonly CollegeInstitutionRecord[],
  aliases: readonly {
    institutionId: string;
    normalizedAlias: string;
    reviewed: boolean;
  }[],
): MembershipMatch | null {
  return matchAgainstIndex(row, buildIdentityIndex(institutions, aliases), institutions);
}

function matchAgainstIndex(
  row: PublicMembershipRow,
  index: IdentityIndex,
  institutions: readonly CollegeInstitutionRecord[],
): MembershipMatch | null {
  const exact = resolveInstitutionIdentity(
    { officialName: row.officialName, state: row.state, city: row.city },
    index,
  );
  if (exact.kind !== "none" && exact.institution.institutionStatus === "current") {
    return { institution: exact.institution, method: "name_state" };
  }
  const reordered = reorderDirectoryName(row.officialName);
  if (reordered) {
    const again = resolveInstitutionIdentity(
      { officialName: reordered, state: row.state, city: row.city },
      index,
    );
    if (again.kind !== "none" && again.institution.institutionStatus === "current") {
      return { institution: again.institution, method: "reordered_name" };
    }
  }
  const prefix = uniqueCurrentPrefix(reordered ?? row.officialName, row.state, institutions);
  if (prefix) return { institution: prefix, method: "unique_prefix" };
  const disambiguated = uniqueStateDisambiguator(row, institutions);
  if (disambiguated) return { institution: disambiguated, method: "state_disambiguator" };
  return null;
}

function uniqueStateDisambiguator(
  row: PublicMembershipRow,
  institutions: readonly CollegeInstitutionRecord[],
): CollegeInstitutionRecord | null {
  const stripped = stripTrailingStateDisambiguator(row.officialName, row.state);
  const normalized = stripped ? normalizeInstitutionName(stripped) : "";
  const stateKey = normalizeState(row.state);
  if (!normalized || !stateKey) return null;
  const hits = institutions.filter(
    (institution) =>
      institution.institutionStatus === "current" &&
      normalizeState(institution.state) === stateKey &&
      institution.normalizedName === normalized,
  );
  return hits.length === 1 ? hits[0]! : null;
}

function uniqueCurrentPrefix(
  name: string,
  state: string | null,
  institutions: readonly CollegeInstitutionRecord[],
): CollegeInstitutionRecord | null {
  const normalized = normalizeInstitutionName(name);
  const stateKey = normalizeState(state);
  if (!normalized || normalized.length < 4 || !stateKey) return null;
  const hits = institutions.filter((row) => {
    if (row.institutionStatus !== "current") return false;
    if (normalizeState(row.state) !== stateKey) return false;
    return row.normalizedName === normalized || row.normalizedName.startsWith(`${normalized} `);
  });
  return hits.length === 1 ? hits[0]! : null;
}

export type PublicMembershipIngestResult = {
  provider: string;
  importedRowCount: number;
  matched: number;
  created: number;
  updated: number;
  unresolved: number;
  institutionsBefore: number;
  institutionsAfter: number;
  programsBefore: number;
  programsAfter: number;
  exceptionsResolved: number;
  unresolvedSample: string[];
  footballProgramsCreated: 0;
};

export async function ingestPublicMembershipDirectory(
  store: CollegeUniverseStore,
  input: {
    provider: PublicMembershipRow["governingBody"];
    releaseVersion: string;
    sourceUrl: string;
    rows: readonly PublicMembershipRow[];
    dryRun?: boolean;
    now?: string;
  },
): Promise<PublicMembershipIngestResult> {
  const now = input.now ?? new Date().toISOString();
  const institutions = await store.listInstitutions();
  const institutionsBefore = institutions.length;
  const programsBefore = (await store.listPrograms()).length;
  const aliases = await store.listAliases();
  const identity = buildIdentityIndex(institutions, aliases);
  const memberships = await store.listMemberships();
  const existingKeys = new Set(
    memberships.map((row) => `${row.institutionId}|${row.governingBody}`),
  );

  let matched = 0;
  let created = 0;
  let updated = 0;
  const unresolvedSample: string[] = [];
  for (const row of input.rows) {
    if (row.governingBody !== input.provider) continue;
    const hit = matchAgainstIndex(row, identity, institutions);
    if (!hit) {
      if (unresolvedSample.length < 20) {
        unresolvedSample.push(`${row.officialName} (${row.state ?? "??"})`);
      }
      continue;
    }
    matched += 1;
    const key = `${hit.institution.id}|${row.governingBody}`;
    if (existingKeys.has(key)) updated += 1;
    else {
      created += 1;
      existingKeys.add(key);
    }
    if (input.dryRun) continue;
    await store.upsertMembership({
      institutionId: hit.institution.id,
      governingBody: row.governingBody,
      division: row.division,
      subdivision: null,
      conference: row.conference,
      membershipStatus: row.membershipStatus,
      provisionalOrReclassifying: row.provisionalOrReclassifying,
      source: row.source,
      lastVerifiedAt: now,
    });
  }

  const unresolved = input.rows.length - matched;
  let exceptionsResolved = 0;
  if (!input.dryRun && matched > 0) {
    const open = await store.listExceptions("open");
    for (const exception of open) {
      if (
        exception.exceptionKind !== "governing_body_source_blocked" ||
        exception.provider !== input.provider
      ) {
        continue;
      }
      await store.updateException(exception.id, {
        status: "resolved",
        detail:
          "Public membership rows were matched to existing institutions. No football programs were created. Membership is not football sponsorship, and football coverage stays incomplete.",
        payload: {
          matched,
          unresolved,
          footballProgramsCreated: 0,
        },
      });
      exceptionsResolved += 1;
    }
    await store.upsertCoverageManifest({
      provider: input.provider,
      datasetName: `${input.provider}-membership`,
      releaseVersion: input.releaseVersion,
      sourceUrl: input.sourceUrl,
      sourceRole: "official_directory",
      importerVersion: COLLEGE_UNIVERSE_IMPORTER_VERSION,
      importedRowCount: input.rows.length,
      canonicalMatches: matched,
      createdRecords: created,
      updatedRecords: updated,
      unresolvedRecords: unresolved,
      finishedAt: now,
      status: "membership_parsed",
      summary: {
        scope: "membership",
        footballProgramsCreated: 0,
        accessBlocked: false,
        ingestion: "membership_only",
        unresolvedSample,
      },
    });
  }

  const institutionsAfter = (await store.listInstitutions()).length;
  const programsAfter = (await store.listPrograms()).length;
  if (institutionsAfter !== institutionsBefore || programsAfter !== programsBefore) {
    throw new Error(
      `REFUSE: membership ingestion changed institutions ${institutionsBefore}->${institutionsAfter} or programs ${programsBefore}->${programsAfter}`,
    );
  }

  return {
    provider: input.provider,
    importedRowCount: input.rows.length,
    matched,
    created,
    updated,
    unresolved,
    institutionsBefore,
    institutionsAfter,
    programsBefore,
    programsAfter,
    exceptionsResolved,
    unresolvedSample,
    footballProgramsCreated: 0,
  };
}
