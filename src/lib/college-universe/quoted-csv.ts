/**
 * Quoted-CSV helpers for official federal bulk files.
 * Does not silently drop malformed rows — callers must record them.
 */

export type CsvParseError = {
  lineNumber: number;
  reason: string;
  raw: string;
};

export function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i]!;
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (char === "," && !inQuotes) {
      fields.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  fields.push(current);
  return fields;
}

export function csvRecordsFromText(text: string): {
  headers: string[];
  rows: string[][];
  errors: CsvParseError[];
} {
  const { records, errors } = splitCsvRecords(text);
  if (records.length === 0) {
    return { headers: [], rows: [], errors };
  }
  const headers = parseCsvLine(records[0]!);
  const rows: string[][] = [];
  for (let i = 1; i < records.length; i += 1) {
    const raw = records[i]!;
    if (!raw.trim()) continue;
    const fields = parseCsvLine(raw);
    if (fields.length !== headers.length) {
      errors.push({
        lineNumber: i + 1,
        reason: `column_count_mismatch expected=${headers.length} actual=${fields.length}`,
        raw: raw.slice(0, 400),
      });
      continue;
    }
    rows.push(fields);
  }
  return { headers, rows, errors };
}

export function splitCsvRecords(text: string): {
  records: string[];
  errors: CsvParseError[];
} {
  const records: string[] = [];
  const errors: CsvParseError[] = [];
  let current = "";
  let inQuotes = false;
  let lineNumber = 1;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]!;
    if (char === '"') {
      current += char;
      if (inQuotes && text[i + 1] === '"') {
        current += text[i + 1];
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      records.push(current);
      current = "";
      lineNumber += 1;
      continue;
    }
    current += char;
  }
  if (inQuotes) {
    errors.push({
      lineNumber,
      reason: "unclosed_quote",
      raw: current.slice(0, 400),
    });
  } else if (current.length > 0) {
    records.push(current);
  }
  return { records, errors };
}

export function headerIndex(headers: string[], name: string): number {
  return headers.findIndex((header) => header.trim() === name);
}

export function rowObject(
  headers: string[],
  fields: string[],
  columns: readonly string[],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const column of columns) {
    const index = headerIndex(headers, column);
    out[column] = index >= 0 ? (fields[index] ?? "").trim() : "";
  }
  return out;
}
