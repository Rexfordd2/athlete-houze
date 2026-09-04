import type { AthleticProgramDraft, GoverningBody } from "./types";
import { parseSharedStrings, parseXlsxSheetRows } from "./xlsx-sheet";

export const EADA_COLLECTION_LABEL = "2024-2025";

export type EadaInstitutionRow = {
  unitid: string;
  opeid: string | null;
  officialName: string;
  city: string | null;
  state: string | null;
  classification: string | null;
  footballSponsorship: "yes" | "no" | "unknown";
  inferredBody: GoverningBody;
  inferredDivision: string | null;
  inferredSubdivision: string | null;
};

export function classifyEadaFootball(classification: string | null): {
  footballSponsorship: EadaInstitutionRow["footballSponsorship"];
  inferredBody: GoverningBody;
  inferredDivision: string | null;
  inferredSubdivision: string | null;
} {
  const text = (classification ?? "").toLowerCase();
  const footballSponsorship = /\bwithout football\b|\bno football\b/.test(text)
    ? "no"
    : /\bwith football\b|\bw\/football\b|\bfbs\b|\bfcs\b/.test(text)
      ? "yes"
      : "unknown";
  let inferredBody: GoverningBody = "unknown";
  let inferredDivision: string | null = null;
  let inferredSubdivision: string | null = null;
  if (/\bncaa\b/.test(text)) {
    inferredBody = "ncaa";
    if (/\bdivision i\b|\bdiv(?:ision)?\s*i\b|\bfbs\b|\bfcs\b/.test(text)) {
      inferredDivision = "I";
      if (/\bfbs\b/.test(text)) inferredSubdivision = "FBS";
      else if (/\bfcs\b/.test(text)) inferredSubdivision = "FCS";
    } else if (/\bdivision ii\b|\bdiv(?:ision)?\s*ii\b/.test(text)) {
      inferredDivision = "II";
    } else if (/\bdivision iii\b|\bdiv(?:ision)?\s*iii\b/.test(text)) {
      inferredDivision = "III";
    }
  } else if (/\bnaia\b/.test(text)) {
    inferredBody = "naia";
    inferredDivision = "NAIA";
  } else if (/\bnjcaa\b/.test(text)) {
    inferredBody = "njcaa";
    inferredDivision = "NJCAA";
  } else if (/\bccc[a2]a\b|\b3c2a\b/.test(text)) {
    inferredBody = "cccaa";
    inferredDivision = "CCCAA";
  }
  return { footballSponsorship, inferredBody, inferredDivision, inferredSubdivision };
}

export function parseEadaInstitutionSheet(
  sharedXml: string,
  sheetXml: string,
): EadaInstitutionRow[] {
  const rows = parseXlsxSheetRows(sheetXml, parseSharedStrings(sharedXml));
  const header = rows[0] ?? [];
  const index = Object.fromEntries(header.map((name, i) => [name, i]));
  const out: EadaInstitutionRow[] = [];
  for (const row of rows.slice(1)) {
    const unitid = (row[index.unitid ?? 0] ?? "").trim();
    const officialName = (row[index.institution_name ?? 2] ?? "").trim();
    if (!unitid || !officialName) continue;
    const classification = (row[index.classification_name ?? 9] ?? "").trim() || null;
    const classified = classifyEadaFootball(classification);
    out.push({
      unitid,
      opeid: (row[index.OPEID ?? 1] ?? "").trim() || null,
      officialName,
      city: (row[index.city_txt ?? 5] ?? "").trim() || null,
      state: (row[index.state_cd ?? 6] ?? "").trim() || null,
      classification,
      ...classified,
    });
  }
  return out;
}

export function eadaFootballProgramDraft(row: EadaInstitutionRow): AthleticProgramDraft {
  return {
    ipedsUnitid: row.unitid,
    officialName: row.officialName,
    city: row.city,
    state: row.state,
    sport: "football",
    genderCategory: "men",
    designation: "varsity",
    governingBody: row.inferredBody,
    division: row.inferredDivision,
    subdivision: row.inferredSubdivision,
    programStatus: "active",
    verificationStatus: "verified",
    lastVerifiedAt: "2026-09-02",
  };
}
