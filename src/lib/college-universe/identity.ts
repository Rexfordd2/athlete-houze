import type {
  AthleticProgramDraft,
  CollegeInstitutionRecord,
  InstitutionDraft,
} from "./types";

const PUNCTUATION = /[.'’,]/g;
const NON_ALNUM = /[^a-z0-9]+/g;

/** Stable normalized identity for exact name+location matching. */
export function normalizeInstitutionName(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(the|of|at|and|&)\b/g, " ")
    .replace(PUNCTUATION, "")
    .replace(NON_ALNUM, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeAlias(value: string): string {
  return normalizeInstitutionName(value);
}

export function normalizeState(value: string | null | undefined): string | null {
  const trimmed = value?.trim().toUpperCase() ?? "";
  return trimmed || null;
}

export function locationKey(
  normalizedName: string,
  city: string | null | undefined,
  state: string | null | undefined,
): string {
  return [
    normalizedName,
    (city ?? "").trim().toLowerCase(),
    normalizeState(state) ?? "",
  ].join("|");
}

export function institutionPublicKey(draft: InstitutionDraft): string {
  if (draft.publicKey?.trim()) return draft.publicKey.trim();
  if (draft.ipedsUnitid?.trim()) return `ipeds-${draft.ipedsUnitid.trim()}`;
  if (draft.scorecardId?.trim()) return `scorecard-${draft.scorecardId.trim()}`;
  if (draft.opeid?.trim()) return `opeid-${draft.opeid.trim()}`;
  const name = normalizeInstitutionName(draft.officialName);
  const state = normalizeState(draft.state) ?? "xx";
  const city = (draft.city ?? "").trim().toLowerCase().replace(/\s+/g, "-") || "city";
  return `name-${state}-${city}-${name.replace(/\s+/g, "-").slice(0, 48)}`;
}

export function programPublicKey(
  institutionPublicKeyValue: string,
  draft: AthleticProgramDraft,
): string {
  if (draft.publicKey?.trim()) return draft.publicKey.trim();
  const sport = (draft.sport ?? "football").trim().toLowerCase();
  const gender = (draft.genderCategory ?? "men").trim().toLowerCase();
  const designation = (draft.designation ?? "varsity").trim().toLowerCase();
  const program = normalizeInstitutionName(draft.programName ?? "").replace(/\s+/g, "-");
  const identity = program ? `-${program.slice(0, 64)}` : "";
  return `prog-${institutionPublicKeyValue}-${sport}-${gender}-${designation}${identity}`;
}

export type IdentityMatch =
  | { kind: "external_id"; institution: CollegeInstitutionRecord }
  | { kind: "crosswalk"; institution: CollegeInstitutionRecord }
  | { kind: "name_location"; institution: CollegeInstitutionRecord }
  | { kind: "reviewed_alias"; institution: CollegeInstitutionRecord }
  | { kind: "none" };

export function nameStateKey(
  normalizedName: string,
  state: string | null | undefined,
): string {
  return `${normalizedName}|${normalizeState(state) ?? ""}`;
}

export type IdentityIndex = {
  byIpeds: Map<string, CollegeInstitutionRecord>;
  byScorecard: Map<string, CollegeInstitutionRecord>;
  byOpeid: Map<string, CollegeInstitutionRecord>;
  byLocation: Map<string, CollegeInstitutionRecord[]>;
  byNameState: Map<string, CollegeInstitutionRecord[]>;
  byReviewedAlias: Map<string, CollegeInstitutionRecord>;
  byPublicKey: Map<string, CollegeInstitutionRecord>;
};

export function buildIdentityIndex(
  institutions: readonly CollegeInstitutionRecord[],
  aliases: readonly {
    institutionId: string;
    normalizedAlias: string;
    reviewed: boolean;
  }[],
): IdentityIndex {
  const byIpeds = new Map<string, CollegeInstitutionRecord>();
  const byScorecard = new Map<string, CollegeInstitutionRecord>();
  const byOpeid = new Map<string, CollegeInstitutionRecord>();
  const byLocation = new Map<string, CollegeInstitutionRecord[]>();
  const byNameState = new Map<string, CollegeInstitutionRecord[]>();
  const byReviewedAlias = new Map<string, CollegeInstitutionRecord>();
  const byPublicKey = new Map<string, CollegeInstitutionRecord>();
  const byId = new Map(institutions.map((row) => [row.id, row]));

  for (const row of institutions) {
    byPublicKey.set(row.publicKey, row);
    if (row.ipedsUnitid) byIpeds.set(row.ipedsUnitid, row);
    if (row.scorecardId) byScorecard.set(row.scorecardId, row);
    if (row.opeid) byOpeid.set(row.opeid, row);
    const key = locationKey(row.normalizedName, row.city, row.state);
    const existing = byLocation.get(key) ?? [];
    existing.push(row);
    byLocation.set(key, existing);
    const nameState = nameStateKey(row.normalizedName, row.state);
    const nameStateRows = byNameState.get(nameState) ?? [];
    nameStateRows.push(row);
    byNameState.set(nameState, nameStateRows);
  }

  for (const alias of aliases) {
    if (!alias.reviewed) continue;
    const institution = byId.get(alias.institutionId);
    if (institution) byReviewedAlias.set(alias.normalizedAlias, institution);
  }

  return {
    byIpeds,
    byScorecard,
    byOpeid,
    byLocation,
    byNameState,
    byReviewedAlias,
    byPublicKey,
  };
}

/**
 * Resolve in the mandated order. Never merges on similar names.
 * Duplicate official identifiers are the caller's responsibility to exception.
 */
export function resolveInstitutionIdentity(
  draft: InstitutionDraft | AthleticProgramDraft,
  index: IdentityIndex,
  options?: { verifiedCrosswalk?: Record<string, string> },
): IdentityMatch {
  const ipeds =
    "ipedsUnitid" in draft ? draft.ipedsUnitid?.trim() || null : null;
  const scorecard =
    "scorecardId" in draft ? draft.scorecardId?.trim() || null : null;
  const opeid = "opeid" in draft ? draft.opeid?.trim() || null : null;

  if (ipeds && index.byIpeds.has(ipeds)) {
    return { kind: "external_id", institution: index.byIpeds.get(ipeds)! };
  }
  if (scorecard && index.byScorecard.has(scorecard)) {
    return { kind: "external_id", institution: index.byScorecard.get(scorecard)! };
  }
  if (opeid && index.byOpeid.has(opeid)) {
    return { kind: "external_id", institution: index.byOpeid.get(opeid)! };
  }

  const crosswalk = options?.verifiedCrosswalk ?? {};
  for (const id of [ipeds, scorecard, opeid]) {
    if (!id) continue;
    const mappedPublicKey = crosswalk[id];
    if (mappedPublicKey && index.byPublicKey.has(mappedPublicKey)) {
      return {
        kind: "crosswalk",
        institution: index.byPublicKey.get(mappedPublicKey)!,
      };
    }
  }

  const officialName =
    "officialName" in draft && draft.officialName ? draft.officialName : null;
  if (officialName) {
    const loc = locationKey(
      normalizeInstitutionName(officialName),
      "city" in draft ? draft.city : null,
      "state" in draft ? draft.state : null,
    );
    const exact = index.byLocation.get(loc) ?? [];
    if (exact.length === 1) {
      return { kind: "name_location", institution: exact[0]! };
    }
    const city = "city" in draft ? draft.city : null;
    if (!city) {
      const uniqueState = index.byNameState.get(
        nameStateKey(normalizeInstitutionName(officialName), "state" in draft ? draft.state : null),
      ) ?? [];
      if (uniqueState.length === 1) {
        return { kind: "name_location", institution: uniqueState[0]! };
      }
    }
  }

  if (officialName) {
    const aliasHit = index.byReviewedAlias.get(normalizeAlias(officialName));
    if (aliasHit) return { kind: "reviewed_alias", institution: aliasHit };
  }

  return { kind: "none" };
}

export function detectDuplicateExternalIds(
  institutions: readonly CollegeInstitutionRecord[],
): Array<{ field: string; value: string; publicKeys: string[] }> {
  const groups = [
    ["ipedsUnitid", (row: CollegeInstitutionRecord) => row.ipedsUnitid] as const,
    ["scorecardId", (row: CollegeInstitutionRecord) => row.scorecardId] as const,
    ["opeid", (row: CollegeInstitutionRecord) => row.opeid] as const,
  ];
  const found: Array<{ field: string; value: string; publicKeys: string[] }> = [];
  for (const [field, getter] of groups) {
    const map = new Map<string, string[]>();
    for (const row of institutions) {
      const value = getter(row);
      if (!value) continue;
      const list = map.get(value) ?? [];
      list.push(row.publicKey);
      map.set(value, list);
    }
    for (const [value, publicKeys] of map) {
      if (publicKeys.length > 1) found.push({ field, value, publicKeys });
    }
  }
  return found;
}
