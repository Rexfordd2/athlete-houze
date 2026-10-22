import type { CoverageManifestRecord } from "./types";

export type FootballUniverseStatus = "complete" | "partial" | "blocked" | "stale";

export const ASSOCIATION_BODIES = ["ncaa", "naia", "njcaa", "cccaa"] as const;

export type CollegeReadinessEvaluation = {
  institutionUniverseReady: boolean;
  athleticsCoverageReady: boolean;
  reconciliationReady: boolean;
  authenticatedWorkflowReady: boolean;
  footballUniverseStatus: FootballUniverseStatus;
  /** Always false unless footballUniverseStatus is complete. Blocked sources never set this true. */
  footballUniverseReady: boolean;
  blockers: string[];
};

function isMembershipCatalogManifest(row: CoverageManifestRecord): boolean {
  return (
    row.summary?.scope === "membership" ||
    row.datasetName.endsWith("-membership") ||
    row.status === "membership_parsed"
  );
}

function manifestStatusForReadiness(
  manifests: CoverageManifestRecord[],
  provider: string,
): string | undefined {
  const rows = manifests
    .filter((row) => row.provider === provider && !isMembershipCatalogManifest(row))
    .sort((a, b) => (b.finishedAt ?? "").localeCompare(a.finishedAt ?? ""));
  const latest = rows[0];
  if (!latest) return undefined;
  // A later public directory note must not hide an imported sponsorship file.
  if (
    (latest.status === "public_unparsed" || latest.status === "blocked") &&
    rows.some(
      (row) => row.status === "completed" && row.datasetName.toLowerCase().includes("sponsor"),
    )
  ) {
    return "completed";
  }
  return latest.status;
}

export function footballUniverseStatusFromManifests(
  manifests: CoverageManifestRecord[],
): FootballUniverseStatus {
  const rows = ASSOCIATION_BODIES.map((body) => manifestStatusForReadiness(manifests, body));
  if (rows.some((status) => status === "blocked")) return "blocked";
  if (rows.some((status) => !status || status === "queued" || status === "failed")) {
    return "partial";
  }
  if (rows.some((status) => status === "stale")) return "stale";
  if (rows.some((status) => status === "public_unparsed")) return "partial";
  if (rows.every((status) => status === "completed")) return "complete";
  return "partial";
}

export function evaluateCollegeReadiness(input: {
  manifests: CoverageManifestRecord[];
  canonicalInstitutionTotal: number;
  duplicateUnitids: number;
  sourceRowsAccounted: boolean;
  footballAttachedOrQueued: boolean;
  candidatePoolCollapsed: boolean;
  footballDuplicates: number;
  sampleOnly: boolean;
  unresolvedProgramExceptions: number;
  authenticatedWorkflowReady?: boolean;
}): CollegeReadinessEvaluation {
  const blockers: string[] = [];
  if (input.sampleOnly) blockers.push("reviewed sample is not coverage authority");
  if (input.duplicateUnitids > 0) blockers.push("duplicate canonical UNITIDs");
  if (!input.sourceRowsAccounted) blockers.push("federal source rows are not fully accounted");
  if (input.canonicalInstitutionTotal < 1000) {
    blockers.push("canonical institution table is not a complete official release");
  }

  const institutionUniverseReady =
    !input.sampleOnly &&
    input.duplicateUnitids === 0 &&
    input.sourceRowsAccounted &&
    input.canonicalInstitutionTotal >= 1000;

  const footballUniverseStatus = footballUniverseStatusFromManifests(input.manifests);
  if (footballUniverseStatus === "blocked") {
    blockers.push("governing-body football sources are blocked");
  }
  if (footballUniverseStatus === "partial") {
    blockers.push("governing-body football sources are incomplete");
  }
  if (footballUniverseStatus === "stale") {
    blockers.push("governing-body football sources are stale");
  }
  if (!input.footballAttachedOrQueued) {
    blockers.push("discovered football programs are not all attached or queued");
  }
  if (input.candidatePoolCollapsed) blockers.push("transitional candidate pool collapsed");
  if (input.footballDuplicates > 0) blockers.push("duplicate football programs");
  if (input.unresolvedProgramExceptions > 0) {
    blockers.push("unresolved football program exceptions remain");
  }

  const athleticsCoverageReady =
    institutionUniverseReady &&
    footballUniverseStatus === "complete" &&
    input.footballAttachedOrQueued &&
    !input.candidatePoolCollapsed &&
    input.footballDuplicates === 0;

  const reconciliationReady =
    athleticsCoverageReady && input.unresolvedProgramExceptions === 0;

  const authenticatedWorkflowReady = input.authenticatedWorkflowReady === true;
  if (!authenticatedWorkflowReady) {
    blockers.push("authenticated board-to-FitMap workflow QA is incomplete");
  }

  const footballUniverseReady =
    footballUniverseStatus === "complete" && athleticsCoverageReady;

  return {
    institutionUniverseReady,
    athleticsCoverageReady,
    reconciliationReady,
    authenticatedWorkflowReady,
    footballUniverseStatus,
    footballUniverseReady,
    blockers,
  };
}
