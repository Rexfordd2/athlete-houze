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
  status: "blocked" | "completed" | "partial" | "stale";
  notes: string;
};

export const OFFICIAL_FOOTBALL_TOTALS_VERSION = "2026-09-02";

export const OFFICIAL_FOOTBALL_TOTALS: OfficialFootballTotalRecord[] = [
  {
    provider: "ncaa",
    datasetName: "membership-directory",
    releaseVersion: OFFICIAL_FOOTBALL_TOTALS_VERSION,
    sourceUrl: "https://www.ncaa.org/about-us/membership-directory/",
    retrievedAt: "2026-09-02T00:00:00.000Z",
    metric: "active_football_programs",
    expectedCount: null,
    status: "blocked",
    notes: "NCAA membership and sport-sponsorship pages are HTML-only. No official bulk football file was imported.",
  },
  {
    provider: "naia",
    datasetName: "institutions-pdf",
    releaseVersion: "2026-2027",
    sourceUrl: "https://www.naia.org/wp-content/uploads/2026/07/2026-2027_NAIA_Institutions.pdf",
    retrievedAt: "2026-09-02T00:00:00.000Z",
    metric: "active_football_programs",
    expectedCount: null,
    status: "blocked",
    notes: "NAIA published a member-institution PDF. Members are not assumed to sponsor football. PDF members were not auto-parsed as football programs.",
  },
  {
    provider: "njcaa",
    datasetName: "member-directory",
    releaseVersion: OFFICIAL_FOOTBALL_TOTALS_VERSION,
    sourceUrl: "https://www.njcaa.org/member_colleges/directory/members",
    retrievedAt: "2026-09-02T00:00:00.000Z",
    metric: "active_football_programs",
    expectedCount: null,
    status: "blocked",
    notes: "NJCAA member directory is HTML-only. Membership is not football sponsorship.",
  },
  {
    provider: "cccaa",
    datasetName: "3c2a-directory",
    releaseVersion: OFFICIAL_FOOTBALL_TOTALS_VERSION,
    sourceUrl: "https://www.cccaasports.org/",
    retrievedAt: "2026-09-02T00:00:00.000Z",
    metric: "active_football_programs",
    expectedCount: null,
    status: "blocked",
    notes: "3C2A/CCCAA has no official bulk football-sponsorship file.",
  },
];

export type OfficialCoverageExpectation = {
  version: string;
  expectedWhenKnown: number | null;
  blockedProviders: string[];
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
