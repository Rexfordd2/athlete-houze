import { parseCsvLine, rowObject, splitCsvRecords } from "./quoted-csv";
import type { InstitutionDraft, InstitutionStatus } from "./types";

export const IPEDS_HD_REQUIRED_HEADERS = [
  "UNITID",
  "INSTNM",
  "CITY",
  "STABBR",
  "ZIP",
  "OPEID",
  "CONTROL",
  "ICLEVEL",
  "CYACTIVE",
  "LATITUDE",
  "LONGITUD",
] as const;

export const IPEDS_HD_OPTIONAL_HEADERS = [
  "IALIAS",
  "WEBADDR",
  "ADMINURL",
  "FAIDURL",
  "ATHURL",
  "CLOSEDAT",
  "DEATHYR",
  "FIPS",
  "SECTOR",
  "INSTCAT",
  "ADDR",
] as const;

const COLUMNS = [...IPEDS_HD_REQUIRED_HEADERS, ...IPEDS_HD_OPTIONAL_HEADERS];

export type IpedsHeaderValidation = {
  ok: boolean;
  missingRequired: string[];
  columnCount: number;
};

export type IpedsMappedRow = {
  draft: InstitutionDraft;
  unitid: string;
  aliases: string[];
  rejected: boolean;
  rejectReason: string | null;
};

export function validateIpedsHdHeaders(headers: string[]): IpedsHeaderValidation {
  const present = new Set(headers.map((header) => header.trim()));
  return {
    ok: IPEDS_HD_REQUIRED_HEADERS.every((name) => present.has(name)),
    missingRequired: IPEDS_HD_REQUIRED_HEADERS.filter((name) => !present.has(name)),
    columnCount: headers.length,
  };
}

function clean(value: string | undefined): string | null {
  const trimmed = (value ?? "").trim();
  if (!trimmed || trimmed === "-1" || trimmed === "-2") return null;
  return trimmed;
}

function parseNumber(value: string | null): number | null {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function ownership(control: string | null): string | null {
  if (control === "1") return "public";
  if (control === "2") return "private_nonprofit";
  if (control === "3") return "private_for_profit";
  return null;
}

function institutionType(iclevel: string | null): string | null {
  if (iclevel === "1") return "four_year";
  if (iclevel === "2") return "two_year";
  if (iclevel === "3") return "less_than_two_year";
  return null;
}

function status(cyactive: string | null): InstitutionStatus {
  if (cyactive === "1") return "current";
  if (cyactive === "2" || cyactive === "3") return "closed";
  return "unknown";
}

export function mapIpedsHdRow(headers: string[], fields: string[]): IpedsMappedRow {
  const row = rowObject(headers, fields, COLUMNS);
  const unitid = clean(row.UNITID);
  const officialName = clean(row.INSTNM);
  const aliases = (clean(row.IALIAS) ?? "")
    .split("|")
    .map((part) => part.trim())
    .filter(Boolean);
  if (!unitid || !officialName) {
    return {
      draft: { officialName: officialName ?? "Unknown IPEDS institution" },
      unitid: unitid ?? "",
      aliases,
      rejected: true,
      rejectReason: !unitid ? "missing_unitid" : "missing_institution_name",
    };
  }
  const draft: InstitutionDraft = {
    ipedsUnitid: unitid,
    scorecardId: unitid,
    opeid: clean(row.OPEID),
    officialName,
    city: clean(row.CITY),
    state: clean(row.STABBR),
    zipCode: clean(row.ZIP),
    country: "US",
    latitude: parseNumber(clean(row.LATITUDE)),
    longitude: parseNumber(clean(row.LONGITUD)),
    officialWebsite: clean(row.WEBADDR),
    admissionsUrl: clean(row.ADMINURL),
    financialAidUrl: clean(row.FAIDURL),
    ownershipControl: ownership(clean(row.CONTROL)),
    institutionType: institutionType(clean(row.ICLEVEL)),
    institutionStatus: status(clean(row.CYACTIVE)),
    aliases: aliases.map((alias) => ({ alias, aliasKind: "former_or_common", reviewed: true })),
    campuses: [
      {
        campusName: officialName,
        campusKind: "main",
        city: clean(row.CITY),
        state: clean(row.STABBR),
        latitude: parseNumber(clean(row.LATITUDE)),
        longitude: parseNumber(clean(row.LONGITUD)),
        source: "ipeds",
      },
    ],
  };
  return { draft, unitid, aliases, rejected: false, rejectReason: null };
}

export function analyzeIpedsHdCsv(text: string): {
  headers: IpedsHeaderValidation;
  totalSourceRows: number;
  validRows: number;
  rejectedRows: number;
  mapped: IpedsMappedRow[];
} {
  const { records, errors } = splitCsvRecords(text);
  const headers = parseCsvLine(records[0] ?? "");
  const headerValidation = validateIpedsHdHeaders(headers);
  const mapped: IpedsMappedRow[] = [];
  let totalSourceRows = 0;
  let validRows = 0;
  let rejectedRows = errors.length;
  for (let i = 1; i < records.length; i += 1) {
    const raw = records[i]!;
    if (!raw.trim()) continue;
    totalSourceRows += 1;
    const fields = parseCsvLine(raw);
    if (fields.length !== headers.length) {
      rejectedRows += 1;
      mapped.push({
        draft: { officialName: "Malformed IPEDS row" },
        unitid: "",
        aliases: [],
        rejected: true,
        rejectReason: `column_count_mismatch expected=${headers.length} actual=${fields.length}`,
      });
      continue;
    }
    const row = mapIpedsHdRow(headers, fields);
    mapped.push(row);
    if (row.rejected) rejectedRows += 1;
    else validRows += 1;
  }
  return { headers: headerValidation, totalSourceRows, validRows, rejectedRows, mapped };
}
