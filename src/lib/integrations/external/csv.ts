/**
 * Small RFC 4180 CSV reader for athlete-uploaded exports.
 * Handles quoted fields, escaped quotes, CRLF, a UTF-8 BOM, and
 * semicolon or tab delimiters (common in European spreadsheet exports).
 */

export const CSV_MAX_BYTES = 2 * 1024 * 1024;
export const CSV_MAX_ROWS = 5000;

export type CsvTable = { headers: string[]; rows: string[][] };

function detectDelimiter(firstLine: string): string {
  const counts = [",", ";", "\t"].map((d) => ({
    d,
    n: firstLine.split(d).length - 1,
  }));
  counts.sort((a, b) => b.n - a.n);
  return counts[0].n > 0 ? counts[0].d : ",";
}

export function parseCsv(text: string): CsvTable {
  const input = text.replace(/^\uFEFF/, "");
  const firstLineEnd = input.search(/\r?\n/);
  const delimiter = detectDelimiter(firstLineEnd === -1 ? input : input.slice(0, firstLineEnd));

  const records: string[][] = [];
  let field = "";
  let record: string[] = [];
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && field.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      record.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && input[i + 1] === "\n") i++;
      record.push(field);
      field = "";
      if (record.some((value) => value.trim().length > 0)) records.push(record);
      record = [];
      if (records.length > CSV_MAX_ROWS + 1) break;
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || record.length > 0) {
    record.push(field);
    if (record.some((value) => value.trim().length > 0)) records.push(record);
  }

  const [headerRow = [], ...rows] = records;
  return {
    headers: headerRow.map((h) => h.trim()),
    rows: rows.slice(0, CSV_MAX_ROWS),
  };
}

/** Lowercase, strip units in brackets and punctuation: "Mean Velocity (m/s)" -> "mean velocity". */
export function normalizeHeader(header: string): string {
  return header
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Unit written in brackets in a header, if any: "Load (lb)" -> "lb". */
export function headerUnit(header: string): string | null {
  const match = header.match(/[([]\s*([^)\]]+?)\s*[)\]]/);
  return match ? match[1].toLowerCase() : null;
}

export function parseNumber(raw: string | undefined): number | null {
  if (raw == null) return null;
  const cleaned = raw.trim().replace(/(\d),(?=\d{3}\b)/g, "$1");
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?\s*[a-zA-Z%/]*$/.test(cleaned)) return null;
  const match = cleaned.match(/^[-+]?(\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) ? value : null;
}

/**
 * Accepts ISO dates, YYYY-MM-DD, M/D/YYYY and M/D/YY (US order, as OVR and
 * US spreadsheet exports use). Returns an ISO string or null.
 */
export function parseDate(raw: string | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value) return null;
  const us = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?)?$/i);
  if (us) {
    const month = Number(us[1]);
    const day = Number(us[2]);
    let year = Number(us[3]);
    if (year < 100) year += 2000;
    let hour = us[4] ? Number(us[4]) : 12;
    const minute = us[5] ? Number(us[5]) : 0;
    const second = us[6] ? Number(us[6]) : 0;
    const meridiem = us[7]?.toLowerCase();
    if (meridiem === "pm" && hour < 12) hour += 12;
    if (meridiem === "am" && hour === 12) hour = 0;
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T12:00:00Z`);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(value)) {
    const date = new Date(value.replace(" ", "T"));
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  return null;
}
