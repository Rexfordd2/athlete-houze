import type { CollegeAthleticProgramRecord, CollegeAthleticProgramSourceRecord } from "./types";
import { isEligibleTop25Program } from "./matcher-adapter";
import type { CollegeInstitutionRecord } from "./types";

export const SEARCHABLE_FOOTBALL_SNAPSHOT_SOURCE_RECORDS = 899;
export const EXPECTED_PUBLISHED_FOOTBALL_PROGRAMS = 900;

export const NCAA_EADA_OVERLAY_PROGRAM_NAMES = [
  "Ferris State University",
  "Florida International University",
  "Johns Hopkins University",
  "Presbyterian College",
  "University of Wisconsin-Stout",
  "Waynesburg University",
] as const;

export const BRANDED_SIBLING_PROGRAM_NAMES = {
  commonwealth: [
    "Bloomsburg University of Pennsylvania",
    "Lock Haven University of Pennsylvania",
  ],
  pennWest: [
    "Pennsylvania Western University, California",
    "Pennsylvania Western University, Clarion",
    "Pennsylvania Western University, Edinboro",
  ],
} as const;

export function sourceIdentityKey(provider: string, key: string): string {
  return `${provider}|${key}`;
}

export function footballProgramDedupeKey(program: CollegeAthleticProgramRecord): string {
  return [
    program.institutionId,
    program.sport,
    program.genderCategory,
    program.designation,
    program.normalizedProgramName ?? program.programName ?? program.publicKey,
  ].join("|");
}

export type FootballUniverseInventory = {
  snapshotSourceRecords: number;
  sourceMappings: number;
  missingSourceMappings: number;
  unresolvedSourceRecords: number;
  mappingsMissingPublishedProgram: number;
  duplicateProviderKeys: number;
  distinctPublishedFootballPrograms: number;
  recommendationEligiblePrograms: number;
  multiSourceOverlayCount: number;
  transitionalReviewPendingCount: number;
  sourceMappingsByProvider: Record<string, number>;
  overlayResults: Array<{
    programName: string;
    mappingCount: number;
    hasNcaa: boolean;
    hasEada: boolean;
    preferredProvider: string | null;
  }>;
};

export function inventoryFootballUniverse(input: {
  snapshotSourceRecords: number;
  snapshotIdentities: Array<{ sourceProvider: string; sourceProgramKey: string }>;
  mappings: CollegeAthleticProgramSourceRecord[];
  programs: CollegeAthleticProgramRecord[];
  institutionsById: Map<string, CollegeInstitutionRecord>;
  unresolvedSourceRecords: number;
}): FootballUniverseInventory {
  const mappingKeys = input.mappings.map((row) =>
    sourceIdentityKey(row.sourceProvider, row.sourceProgramKey),
  );
  const mappingSet = new Set(mappingKeys);
  const missingSourceMappings = input.snapshotIdentities.filter(
    (row) => !mappingSet.has(sourceIdentityKey(row.sourceProvider, row.sourceProgramKey)),
  ).length;
  const duplicateProviderKeys = mappingKeys.length - mappingSet.size;
  const publishedFootball = input.programs.filter(
    (row) => row.sport === "football" && row.isPublished,
  );
  const programById = new Map(publishedFootball.map((row) => [row.id, row]));
  const mappingsMissingPublishedProgram = input.mappings.filter(
    (row) => !programById.get(row.athleticProgramId)?.isPublished,
  ).length;
  const byProgram = new Map<string, CollegeAthleticProgramSourceRecord[]>();
  const sourceMappingsByProvider: Record<string, number> = {};
  for (const mapping of input.mappings) {
    const list = byProgram.get(mapping.athleticProgramId) ?? [];
    list.push(mapping);
    byProgram.set(mapping.athleticProgramId, list);
    sourceMappingsByProvider[mapping.sourceProvider] =
      (sourceMappingsByProvider[mapping.sourceProvider] ?? 0) + 1;
  }
  const overlayResults = NCAA_EADA_OVERLAY_PROGRAM_NAMES.map((programName) => {
    const program = publishedFootball.find((row) => row.programName === programName);
    const mappings = program ? (byProgram.get(program.id) ?? []) : [];
    return {
      programName,
      mappingCount: mappings.length,
      hasNcaa: mappings.some((row) => row.sourceProvider === "ncaa"),
      hasEada: mappings.some((row) => row.sourceProvider === "eada"),
      preferredProvider: program?.sourceProvider ?? null,
    };
  });
  const recommendationEligiblePrograms = publishedFootball.filter((program) => {
    const institution = input.institutionsById.get(program.institutionId);
    return institution ? isEligibleTop25Program(program, institution) : false;
  }).length;
  const transitionalReviewPendingCount = publishedFootball.filter(
    (row) =>
      row.programStatus === "provisional" ||
      row.programStatus === "reclassifying" ||
      row.programStatus === "returning" ||
      row.verificationStatus !== "verified",
  ).length;

  return {
    snapshotSourceRecords: input.snapshotSourceRecords,
    sourceMappings: input.mappings.length,
    missingSourceMappings,
    unresolvedSourceRecords: input.unresolvedSourceRecords,
    mappingsMissingPublishedProgram,
    duplicateProviderKeys,
    distinctPublishedFootballPrograms: publishedFootball.length,
    recommendationEligiblePrograms,
    multiSourceOverlayCount: overlayResults.filter((row) => row.mappingCount >= 2).length,
    transitionalReviewPendingCount,
    sourceMappingsByProvider,
    overlayResults,
  };
}

export function assertFootballSourceGates(inventory: FootballUniverseInventory): void {
  if (inventory.snapshotSourceRecords !== SEARCHABLE_FOOTBALL_SNAPSHOT_SOURCE_RECORDS) {
    throw new Error(`SNAPSHOT_SOURCE_RECORDS expected 899 got ${inventory.snapshotSourceRecords}`);
  }
  if (inventory.sourceMappings !== SEARCHABLE_FOOTBALL_SNAPSHOT_SOURCE_RECORDS) {
    throw new Error(`SOURCE_MAPPINGS expected 899 got ${inventory.sourceMappings}`);
  }
  if (inventory.missingSourceMappings !== 0) {
    throw new Error(`MISSING_SOURCE_MAPPINGS=${inventory.missingSourceMappings}`);
  }
  if (inventory.unresolvedSourceRecords !== 0) {
    throw new Error(`UNRESOLVED_SOURCE_RECORDS=${inventory.unresolvedSourceRecords}`);
  }
  if (inventory.mappingsMissingPublishedProgram !== 0) {
    throw new Error(
      `MAPPINGS_MISSING_PUBLISHED_PROGRAM=${inventory.mappingsMissingPublishedProgram}`,
    );
  }
  if (inventory.duplicateProviderKeys !== 0) {
    throw new Error(`DUPLICATE_PROVIDER_KEYS=${inventory.duplicateProviderKeys}`);
  }
  const incompleteOverlays = inventory.overlayResults.filter(
    (row) => row.mappingCount !== 2 || !row.hasNcaa || !row.hasEada || row.preferredProvider !== "ncaa",
  );
  if (incompleteOverlays.length > 0) {
    throw new Error(`OVERLAY_GATE_FAIL count=${incompleteOverlays.length}`);
  }
  if (inventory.multiSourceOverlayCount !== NCAA_EADA_OVERLAY_PROGRAM_NAMES.length) {
    throw new Error(`MULTI_SOURCE_OVERLAYS expected 6 got ${inventory.multiSourceOverlayCount}`);
  }
}

export function assertPublishedFootballCount(
  inventory: FootballUniverseInventory,
  expectedPublishedFootball = EXPECTED_PUBLISHED_FOOTBALL_PROGRAMS,
): void {
  if (inventory.distinctPublishedFootballPrograms !== expectedPublishedFootball) {
    throw new Error(
      `PUBLISHED_FOOTBALL_COUNT expected ${expectedPublishedFootball} got ${inventory.distinctPublishedFootballPrograms}`,
    );
  }
}
