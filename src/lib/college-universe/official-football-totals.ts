/**
 * Versioned official-source coverage expectations.
 * Counts are tied to a source URL + retrieval date and must be replaced when
 * a newer official snapshot is imported. They are not timeless facts.
 */

export type OfficialFootballTotalRecord = {
  provider: "ncaa" | "naia" | "njcaa" | "cccaa";
  datasetName: string;
  releaseVersion: string;
  sourceUrl: string;
  retrievedAt: string;
  metric: "active_football_programs";
  expectedCount: number | null;
  status: "blocked" | "completed" | "partial" | "stale" | "public_unparsed";
  notes: string;
};

export const OFFICIAL_FOOTBALL_TOTALS_VERSION = "2026-09-03";

export const OFFICIAL_FOOTBALL_TOTALS: OfficialFootballTotalRecord[] = [
  {
    provider: "ncaa",
    datasetName: "projected-sports-sponsorship-by-school",
    releaseVersion: "2025-26",
    sourceUrl: "https://ncaaorg.s3.amazonaws.com/research/sportpart/RES_ProjectedSportsSponsorshipbySchool.xlsx",
    retrievedAt: "2026-09-03T00:00:00.000Z",
    metric: "active_football_programs",
    expectedCount: 665,
    status: "completed",
    notes: "All 665 football rows in the official NCAA by-school sponsorship workbook are included in the versioned searchable snapshot.",
  },
  {
    provider: "naia",
    datasetName: "institutions-pdf",
    releaseVersion: "2026-2027",
    sourceUrl: "https://www.naia.org/wp-content/uploads/2026/07/2026-2027_NAIA_Institutions.pdf",
    retrievedAt: "2026-10-22T04:40:00.000Z",
    metric: "active_football_programs",
    expectedCount: null,
    status: "public_unparsed",
    notes: "The 2026-2027 NAIA institutions PDF is a public membership list. Membership rows can be stored without creating football programs. Football sponsorship stays public_unparsed. EADA football rows stay source-reported.",
  },
  {
    provider: "njcaa",
    datasetName: "member-directory",
    releaseVersion: OFFICIAL_FOOTBALL_TOTALS_VERSION,
    sourceUrl: "https://www.njcaa.org/member_colleges/directory/members",
    retrievedAt: "2026-10-22T04:40:00.000Z",
    metric: "active_football_programs",
    expectedCount: null,
    status: "public_unparsed",
    notes: "The NJCAA member directory URL returns a public JavaScript shell. Member rows are client-rendered and have not been parsed. This is not an access restriction. EADA football rows stay source-reported.",
  },
  {
    provider: "cccaa",
    datasetName: "3c2a-directory",
    releaseVersion: OFFICIAL_FOOTBALL_TOTALS_VERSION,
    sourceUrl: "https://www.cccaasports.org/about/directory/2026-27_3C2A_Directory_Updated_09012026.pdf",
    retrievedAt: "2026-10-22T04:40:00.000Z",
    metric: "active_football_programs",
    expectedCount: null,
    status: "public_unparsed",
    notes: "The 3C2A directory PDF is a public membership directory. Membership rows can be stored without creating football programs. Football sponsorship stays public_unparsed. EADA football rows stay source-reported.",
  },
];

export type OfficialCoverageExpectation = {
  version: string;
  expectedWhenKnown: number | null;
  blockedProviders: string[];
  publicUnparsedProviders: string[];
  completedProviders: string[];
  notes: string[];
};

export function officialCoverageExpectation(
  rows: OfficialFootballTotalRecord[] = OFFICIAL_FOOTBALL_TOTALS,
): OfficialCoverageExpectation {
  const known = rows
    .map((row) => row.expectedCount)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  return {
    version: OFFICIAL_FOOTBALL_TOTALS_VERSION,
    expectedWhenKnown: known.length === rows.length && known.length > 0
      ? known.reduce((sum, value) => sum + value, 0)
      : null,
    blockedProviders: rows.filter((row) => row.status === "blocked").map((row) => row.provider),
    publicUnparsedProviders: rows
      .filter((row) => row.status === "public_unparsed")
      .map((row) => row.provider),
    completedProviders: rows.filter((row) => row.status === "completed").map((row) => row.provider),
    notes: rows.map((row) => `${row.provider}: ${row.notes}`),
  };
}

export class OfficialCoverageCollapseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OfficialCoverageCollapseError";
  }
}

export function assertOfficialCoverageDidNotCollapse(input: {
  candidatePoolSize: number;
  expectedWhenKnown: number | null;
  explainedExceptionCount: number;
  floor?: number;
}): void {
  const floor = input.floor ?? 170;
  if (input.candidatePoolSize < floor && input.explainedExceptionCount < floor - input.candidatePoolSize) {
    throw new OfficialCoverageCollapseError(
      `Football candidate pool collapsed to ${input.candidatePoolSize} below the transitional floor ${floor}.`,
    );
  }
  if (
    input.expectedWhenKnown != null &&
    input.candidatePoolSize + input.explainedExceptionCount < Math.floor(input.expectedWhenKnown * 0.85)
  ) {
    throw new OfficialCoverageCollapseError(
      `Football candidate pool ${input.candidatePoolSize} is substantially below versioned official expectation ${input.expectedWhenKnown}.`,
    );
  }
}
