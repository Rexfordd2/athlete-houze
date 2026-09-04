import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { headerIndex, parseCsvLine, rowObject, splitCsvRecords } from "./quoted-csv";
import type { InstitutionDraft, InstitutionStatus } from "./types";

export const SCORECARD_REQUIRED_HEADERS = [
  "UNITID",
  "OPEID",
  "INSTNM",
  "CITY",
  "STABBR",
  "ZIP",
  "MAIN",
  "PREDDEG",
  "HIGHDEG",
  "CONTROL",
  "LATITUDE",
  "LONGITUDE",
  "CURROPER",
] as const;

export const SCORECARD_OPTIONAL_HEADERS = [
  "OPEID6",
  "INSTURL",
  "NPCURL",
  "ACCREDAGENCY",
  "UGDS",
  "NPT4_PUB",
  "NPT4_PRIV",
  "C150_4",
  "RET_FT4",
  "NUMBRANCH",
] as const;

const SCORECARD_COLUMNS = [...SCORECARD_REQUIRED_HEADERS, ...SCORECARD_OPTIONAL_HEADERS];

const SUPPRESSED = new Set(["", "NULL", "NA", "PrivacySuppressed", "PRIVACYSUPPRESSED", "PS"]);

export type ScorecardHeaderValidation = {
  ok: boolean;
  missingRequired: string[];
  presentOptional: string[];
  columnCount: number;
};

export type ScorecardBulkStats = {
  totalSourceRows: number;
  validRows: number;
  rejectedRows: number;
  duplicateUnitids: number;
  duplicateOpeids: number;
  missingIdentifiers: number;
  closedInstitutions: number;
  operatingInstitutions: number;
  states: Record<string, number>;
  malformedRows: number;
  rejectedReasons: Record<string, number>;
};

export type ScorecardMappedRow = {
  draft: InstitutionDraft;
  unitid: string;
  opeid: string | null;
  mainCampus: boolean;
  rejected: boolean;
  rejectReason: string | null;
};

export function validateScorecardHeaders(headers: string[]): ScorecardHeaderValidation {
  const present = new Set(headers.map((header) => header.trim()));
  const missingRequired = SCORECARD_REQUIRED_HEADERS.filter((name) => !present.has(name));
  const presentOptional = SCORECARD_OPTIONAL_HEADERS.filter((name) => present.has(name));
  return {
    ok: missingRequired.length === 0,
    missingRequired,
    presentOptional,
    columnCount: headers.length,
  };
}

function cleanCell(value: string | undefined): string | null {
  const trimmed = (value ?? "").trim();
  if (SUPPRESSED.has(trimmed) || SUPPRESSED.has(trimmed.toUpperCase())) return null;
  return trimmed;
}

function parseNumber(value: string | null): number | null {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function ownershipControl(control: string | null): string | null {
  if (control === "1") return "public";
  if (control === "2") return "private_nonprofit";
  if (control === "3") return "private_for_profit";
  return null;
}

function institutionType(preddeg: string | null, highdeg: string | null): string | null {
  const degree = preddeg ?? highdeg;
  if (degree === "1") return "certificate";
  if (degree === "2") return "two_year";
  if (degree === "3" || degree === "4") return "four_year";
  return null;
}

function institutionStatus(curroper: string | null): InstitutionStatus {
  if (curroper === "0") return "closed";
  if (curroper === "1") return "current";
  return "unknown";
}

export function mapScorecardCsvRow(
  headers: string[],
  fields: string[],
): ScorecardMappedRow {
  const row = rowObject(headers, fields, SCORECARD_COLUMNS);
  const unitid = cleanCell(row.UNITID);
  const officialName = cleanCell(row.INSTNM);
  const opeid = cleanCell(row.OPEID) ?? cleanCell(row.OPEID6);
  if (!unitid) {
    return {
      draft: { officialName: officialName ?? "Unknown institution" },
      unitid: "",
      opeid,
      mainCampus: cleanCell(row.MAIN) === "1",
      rejected: true,
      rejectReason: "missing_unitid",
    };
  }
  if (!officialName) {
    return {
      draft: { officialName: "Unknown institution", ipedsUnitid: unitid, scorecardId: unitid },
      unitid,
      opeid,
      mainCampus: cleanCell(row.MAIN) === "1",
      rejected: true,
      rejectReason: "missing_institution_name",
    };
  }
  const preddeg = cleanCell(row.PREDDEG);
  const highdeg = cleanCell(row.HIGHDEG);
  const netPublic = parseNumber(cleanCell(row.NPT4_PUB));
  const netPrivate = parseNumber(cleanCell(row.NPT4_PRIV));
  const draft: InstitutionDraft = {
    ipedsUnitid: unitid,
    scorecardId: unitid,
    opeid,
    officialName,
    city: cleanCell(row.CITY),
    state: cleanCell(row.STABBR),
    zipCode: cleanCell(row.ZIP),
    country: "US",
    latitude: parseNumber(cleanCell(row.LATITUDE)),
    longitude: parseNumber(cleanCell(row.LONGITUDE)),
    officialWebsite: cleanCell(row.INSTURL),
    financialAidUrl: cleanCell(row.NPCURL),
    ownershipControl: ownershipControl(cleanCell(row.CONTROL)),
    predominantDegree: preddeg,
    institutionType: institutionType(preddeg, highdeg),
    degreeLevels: [preddeg, highdeg].filter((value): value is string => Boolean(value)),
    studentPopulation: parseNumber(cleanCell(row.UGDS)),
    avgNetPrice: netPublic ?? netPrivate,
    completionRate: parseNumber(cleanCell(row.C150_4)),
    retentionRate: parseNumber(cleanCell(row.RET_FT4)),
    accreditationStatus: cleanCell(row.ACCREDAGENCY),
    institutionStatus: institutionStatus(cleanCell(row.CURROPER)),
    campuses: [
      {
        campusName: officialName,
        campusKind: cleanCell(row.MAIN) === "1" ? "main" : "branch",
        city: cleanCell(row.CITY),
        state: cleanCell(row.STABBR),
        latitude: parseNumber(cleanCell(row.LATITUDE)),
        longitude: parseNumber(cleanCell(row.LONGITUDE)),
        source: "college_scorecard",
        campusStatus: institutionStatus(cleanCell(row.CURROPER)),
      },
    ],
  };
  return {
    draft,
    unitid,
    opeid,
    mainCampus: cleanCell(row.MAIN) === "1",
    rejected: false,
    rejectReason: null,
  };
}

export function analyzeScorecardCsv(text: string): {
  headers: ScorecardHeaderValidation;
  stats: ScorecardBulkStats;
  mapped: ScorecardMappedRow[];
} {
  const { records, errors } = splitCsvRecords(text);
  const headerLine = records[0] ?? "";
  const headers = parseCsvLine(headerLine);
  const headerValidation = validateScorecardHeaders(headers);
  const mapped: ScorecardMappedRow[] = [];
  const stats: ScorecardBulkStats = {
    totalSourceRows: 0,
    validRows: 0,
    rejectedRows: 0,
    duplicateUnitids: 0,
    duplicateOpeids: 0,
    missingIdentifiers: 0,
    closedInstitutions: 0,
    operatingInstitutions: 0,
    states: {},
    malformedRows: errors.length,
    rejectedReasons: {},
  };
  const seenUnitid = new Map<string, number>();
  const seenOpeid = new Map<string, number>();
  for (const error of errors) {
    stats.rejectedRows += 1;
    stats.rejectedReasons[error.reason] = (stats.rejectedReasons[error.reason] ?? 0) + 1;
  }
  for (let i = 1; i < records.length; i += 1) {
    const raw = records[i]!;
    if (!raw.trim()) continue;
    stats.totalSourceRows += 1;
    const fields = parseCsvLine(raw);
    if (headerValidation.ok && fields.length !== headers.length) {
      stats.rejectedRows += 1;
      stats.malformedRows += 1;
      stats.rejectedReasons.column_count_mismatch =
        (stats.rejectedReasons.column_count_mismatch ?? 0) + 1;
      mapped.push({
        draft: { officialName: "Malformed Scorecard row" },
        unitid: "",
        opeid: null,
        mainCampus: false,
        rejected: true,
        rejectReason: `column_count_mismatch expected=${headers.length} actual=${fields.length}`,
      });
      continue;
    }
    const row = mapScorecardCsvRow(headers, fields);
    mapped.push(row);
    if (row.rejected) {
      stats.rejectedRows += 1;
      stats.missingIdentifiers += 1;
      const reason = row.rejectReason ?? "rejected";
      stats.rejectedReasons[reason] = (stats.rejectedReasons[reason] ?? 0) + 1;
      continue;
    }
    stats.validRows += 1;
    if (row.draft.institutionStatus === "closed") stats.closedInstitutions += 1;
    else stats.operatingInstitutions += 1;
    const state = row.draft.state ?? "unknown";
    stats.states[state] = (stats.states[state] ?? 0) + 1;
    seenUnitid.set(row.unitid, (seenUnitid.get(row.unitid) ?? 0) + 1);
    if (row.opeid) seenOpeid.set(row.opeid, (seenOpeid.get(row.opeid) ?? 0) + 1);
  }
  stats.duplicateUnitids = [...seenUnitid.values()].filter((count) => count > 1).length;
  stats.duplicateOpeids = [...seenOpeid.values()].filter((count) => count > 1).length;
  return { headers: headerValidation, stats, mapped };
}

export function scorecardNeededColumnIndexes(headers: string[]): number[] {
  return SCORECARD_COLUMNS.map((name) => headerIndex(headers, name)).filter((index) => index >= 0);
}

function emptyStats(): ScorecardBulkStats {
  return {
    totalSourceRows: 0,
    validRows: 0,
    rejectedRows: 0,
    duplicateUnitids: 0,
    duplicateOpeids: 0,
    missingIdentifiers: 0,
    closedInstitutions: 0,
    operatingInstitutions: 0,
    states: {},
    malformedRows: 0,
    rejectedReasons: {},
  };
}

function accumulateStats(
  stats: ScorecardBulkStats,
  row: ScorecardMappedRow,
  seenUnitid: Map<string, number>,
  seenOpeid: Map<string, number>,
): void {
  stats.totalSourceRows += 1;
  if (row.rejected) {
    stats.rejectedRows += 1;
    stats.missingIdentifiers += 1;
    const reason = row.rejectReason ?? "rejected";
    stats.rejectedReasons[reason] = (stats.rejectedReasons[reason] ?? 0) + 1;
    return;
  }
  stats.validRows += 1;
  if (row.draft.institutionStatus === "closed") stats.closedInstitutions += 1;
  else stats.operatingInstitutions += 1;
  const state = row.draft.state ?? "unknown";
  stats.states[state] = (stats.states[state] ?? 0) + 1;
  seenUnitid.set(row.unitid, (seenUnitid.get(row.unitid) ?? 0) + 1);
  if (row.opeid) seenOpeid.set(row.opeid, (seenOpeid.get(row.opeid) ?? 0) + 1);
}

export async function* iterateScorecardCsvFile(filePath: string): AsyncGenerator<
  | { kind: "headers"; headers: string[]; validation: ScorecardHeaderValidation }
  | { kind: "row"; row: ScorecardMappedRow }
  | { kind: "malformed"; reason: string; raw: string }
> {
  const rl = createInterface({
    input: createReadStream(filePath, { encoding: "utf8" }),
    crlfDelay: Infinity,
  });
  let headers: string[] | null = null;
  let expected = 0;
  let pending = "";
  for await (const line of rl) {
    const combined = pending ? `${pending}\n${line}` : line;
    const fields = parseCsvLine(combined);
    if (!headers) {
      headers = fields;
      expected = headers.length;
      yield { kind: "headers", headers, validation: validateScorecardHeaders(headers) };
      pending = "";
      continue;
    }
    if (fields.length < expected && (combined.match(/"/g) ?? []).length % 2 === 1) {
      pending = combined;
      continue;
    }
    pending = "";
    if (!combined.trim()) continue;
    if (fields.length !== expected) {
      yield {
        kind: "malformed",
        reason: `column_count_mismatch expected=${expected} actual=${fields.length}`,
        raw: combined.slice(0, 400),
      };
      continue;
    }
    yield { kind: "row", row: mapScorecardCsvRow(headers, fields) };
  }
}

export async function analyzeScorecardCsvFile(filePath: string): Promise<{
  headers: ScorecardHeaderValidation;
  stats: ScorecardBulkStats;
}> {
  const stats = emptyStats();
  const seenUnitid = new Map<string, number>();
  const seenOpeid = new Map<string, number>();
  let headers: ScorecardHeaderValidation = {
    ok: false,
    missingRequired: [...SCORECARD_REQUIRED_HEADERS],
    presentOptional: [],
    columnCount: 0,
  };
  for await (const event of iterateScorecardCsvFile(filePath)) {
    if (event.kind === "headers") {
      headers = event.validation;
      continue;
    }
    if (event.kind === "malformed") {
      stats.rejectedRows += 1;
      stats.malformedRows += 1;
      stats.rejectedReasons.column_count_mismatch =
        (stats.rejectedReasons.column_count_mismatch ?? 0) + 1;
      continue;
    }
    accumulateStats(stats, event.row, seenUnitid, seenOpeid);
  }
  stats.duplicateUnitids = [...seenUnitid.values()].filter((count) => count > 1).length;
  stats.duplicateOpeids = [...seenOpeid.values()].filter((count) => count > 1).length;
  return { headers, stats };
}
