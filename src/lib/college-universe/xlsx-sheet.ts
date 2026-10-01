/**
 * Minimal first-sheet XLSX reader for official EADA workbooks.
 * Shared-string cells and inline numbers only — no extra dependency.
 */

export function parseSharedStrings(xml: string): string[] {
  return [...xml.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((match) => decodeXml(match[1] ?? ""));
}

export function parseXlsxSheetRows(sheetXml: string, sharedStrings: string[]): string[][] {
  const rows: string[][] = [];
  const rowPattern = /<row[^>]*>([\s\S]*?)<\/row>/g;
  let rowMatch = rowPattern.exec(sheetXml);
  while (rowMatch) {
    const cells = [...rowMatch[1]!.matchAll(/<c([^>]*)>(?:<v>([^<]*)<\/v>)?/g)];
    const values: string[] = [];
    for (const cell of cells) {
      const attrs = cell[1] ?? "";
      const raw = cell[2] ?? "";
      const type = /t="s"/.test(attrs) ? "s" : "n";
      values.push(type === "s" ? (sharedStrings[Number(raw)] ?? "") : raw);
    }
    if (values.some((value) => value.trim())) rows.push(values);
    rowMatch = rowPattern.exec(sheetXml);
  }
  return rows;
}

function decodeXml(value: string): string {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'");
}
