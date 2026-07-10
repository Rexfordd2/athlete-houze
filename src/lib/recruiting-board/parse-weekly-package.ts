import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseCsvObjects } from "./csv-parse";
import {
  mapCsvRowToDraft,
  mapCsvRowToTarget,
  stripPrivateFieldsFromRecord,
} from "./safety-gates";
import type {
  MissingProofItem,
  ParsedWeeklyPackage,
  PathwaySummary,
} from "./types";
import { getEngineRoot } from "./athlete-csv";

export const WEEKLY_PACKAGE_FILES = {
  best25: "best_25_targets.csv",
  additional75: "additional_75_targets.csv",
  outreachDrafts: "outreach_drafts.csv",
  missingProof: "missing_proof.csv",
  pathwaySummary: "pathway_summary.csv",
  expansionReport: "target_expansion_report.md",
  readme: "README_WEEKLY_USE.md",
} as const;

export function getWeeklyPackageDir(customRoot?: string): string {
  const engineRoot = customRoot ?? getEngineRoot();
  return path.join(engineRoot, "outputs", "current_athlete_weekly_package");
}

async function readPackageFile(
  packageDir: string,
  filename: string,
): Promise<string> {
  try {
    return await readFile(path.join(packageDir, filename), "utf8");
  } catch {
    return "";
  }
}

function mapTargetsFromCsv(content: string) {
  const rows = parseCsvObjects(content).map(stripPrivateFieldsFromRecord);
  return rows
    .map(mapCsvRowToTarget)
    .filter((t): t is NonNullable<typeof t> => t != null)
    .sort((a, b) => a.targetRank - b.targetRank);
}

function mapDraftsFromCsv(content: string) {
  const rows = parseCsvObjects(content).map(stripPrivateFieldsFromRecord);
  return rows
    .map((row, index) => mapCsvRowToDraft(row, index))
    .filter((d): d is NonNullable<typeof d> => d != null);
}

function mapMissingProof(content: string): MissingProofItem[] {
  return parseCsvObjects(content).map((row) => ({
    athleteId: row.athlete_id ?? "",
    proofItem: row.proof_item ?? "",
    priority: row.priority ?? "",
    notes: row.notes ?? "",
  }));
}

function mapPathwaySummary(content: string): PathwaySummary | null {
  const rows = parseCsvObjects(content);
  const row = rows[0];
  if (!row) return null;
  return {
    athleteId: row.athlete_id ?? "",
    best25Count: Number.parseInt(row.best_25_count ?? "0", 10) || 0,
    additional75Count: Number.parseInt(row.additional_75_count ?? "0", 10) || 0,
    fallbackCount: Number.parseInt(row.fallback_count ?? "0", 10) || 0,
    nearbyCount: Number.parseInt(row.nearby_count ?? "0", 10) || 0,
    remoteCount: Number.parseInt(row.remote_count ?? "0", 10) || 0,
    internationalCount: Number.parseInt(row.international_count ?? "0", 10) || 0,
    flagAlternatives: Number.parseInt(row.flag_alternatives ?? "0", 10) || 0,
    tackleAlternatives: Number.parseInt(row.tackle_alternatives ?? "0", 10) || 0,
    collegeAlternatives: Number.parseInt(row.college_alternatives ?? "0", 10) || 0,
    proofGaps: row.proof_gaps ?? "",
    summary: row.summary ?? "",
  };
}

export async function parseWeeklyPackageFromDir(
  packageDir?: string,
): Promise<ParsedWeeklyPackage> {
  const dir = packageDir ?? getWeeklyPackageDir();

  const [
    best25Raw,
    additional75Raw,
    draftsRaw,
    missingProofRaw,
    pathwayRaw,
    expansionMd,
    readmeMd,
  ] = await Promise.all([
    readPackageFile(dir, WEEKLY_PACKAGE_FILES.best25),
    readPackageFile(dir, WEEKLY_PACKAGE_FILES.additional75),
    readPackageFile(dir, WEEKLY_PACKAGE_FILES.outreachDrafts),
    readPackageFile(dir, WEEKLY_PACKAGE_FILES.missingProof),
    readPackageFile(dir, WEEKLY_PACKAGE_FILES.pathwaySummary),
    readPackageFile(dir, WEEKLY_PACKAGE_FILES.expansionReport),
    readPackageFile(dir, WEEKLY_PACKAGE_FILES.readme),
  ]);

  const best25Targets = mapTargetsFromCsv(best25Raw);
  const additional75Targets = mapTargetsFromCsv(additional75Raw);
  const pathwaySummary = mapPathwaySummary(pathwayRaw);
  // Reflect post-safety counts (blocked schemes / invalid URLs may drop rows).
  if (pathwaySummary) {
    pathwaySummary.best25Count = best25Targets.length;
    pathwaySummary.additional75Count = additional75Targets.length;
  }

  return {
    parsedAt: new Date().toISOString(),
    best25Targets,
    additional75Targets,
    outreachDrafts: mapDraftsFromCsv(draftsRaw),
    missingProof: mapMissingProof(missingProofRaw),
    pathwaySummary,
    targetExpansionReportMd: expansionMd,
    readmeWeeklyUseMd: readmeMd,
  };
}

