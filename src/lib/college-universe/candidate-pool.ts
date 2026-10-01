import { PUBLIC_COLLEGE_OPPORTUNITIES } from "@/lib/athlete-houze/public-college-opportunities";
import type { FootballOpportunityPreview } from "@/lib/athlete-houze/football-opportunity-graph";
import { nameStateKey, normalizeInstitutionName, normalizeState } from "./identity";

export const CANDIDATE_POOL_MODE_ENV = "COLLEGE_UNIVERSE_CANDIDATE_POOL";

export type CandidatePoolMode = "union" | "legacy" | "normalized";

export type CandidateSourceRole = "normalized" | "legacy_compatibility";

export type TaggedFootballOpportunity = FootballOpportunityPreview & {
  candidateSource: CandidateSourceRole;
};

export type UnionCandidatePoolResult = {
  catalog: TaggedFootballOpportunity[];
  source: "union" | "legacy_public_registry" | "college_universe";
  adapterActive: boolean;
  normalizedCount: number;
  legacyRetainedCount: number;
  replacedCount: number;
  suppressedInactiveCount: number;
};

export function resolveCandidatePoolMode(
  env: NodeJS.ProcessEnv = process.env,
): CandidatePoolMode {
  const raw = env[CANDIDATE_POOL_MODE_ENV]?.trim().toLowerCase();
  if (raw === "legacy") return "legacy";
  if (raw === "normalized") return "normalized";
  return "union";
}

export function athleticsHost(url: string | null | undefined): string | null {
  if (!url?.trim()) return null;
  try {
    const host = new URL(url).hostname.replace(/^www\./i, "").toLowerCase();
    return host || null;
  } catch {
    return null;
  }
}

export function footballIdentityKey(
  name: string,
  state: string | null | undefined,
): string {
  return nameStateKey(normalizeInstitutionName(name), normalizeState(state));
}

function tag(
  row: FootballOpportunityPreview,
  candidateSource: CandidateSourceRole,
): TaggedFootballOpportunity {
  return { ...row, candidateSource };
}

/**
 * Record-level union: keep every unmatched legacy program, replace only the
 * specific legacy rows that match a normalized program, and never drop the
 * whole catalog because a partial normalized set exists.
 */
export function unionCandidatePool(input: {
  eligibleNormalized: readonly FootballOpportunityPreview[];
  /** Identities of verified inactive/discontinued programs — suppress matching legacy. */
  verifiedInactiveIdentities?: readonly { name: string; state?: string | null; sourceUrl?: string | null }[];
  legacy?: readonly FootballOpportunityPreview[];
  mode?: CandidatePoolMode;
}): UnionCandidatePoolResult {
  const mode = input.mode ?? "union";
  const legacy = input.legacy ?? PUBLIC_COLLEGE_OPPORTUNITIES;

  if (mode === "legacy") {
    return {
      catalog: legacy.map((row) => tag(row, "legacy_compatibility")),
      source: "legacy_public_registry",
      adapterActive: true,
      normalizedCount: 0,
      legacyRetainedCount: legacy.length,
      replacedCount: 0,
      suppressedInactiveCount: 0,
    };
  }

  const eligibleByKey = new Map<string, TaggedFootballOpportunity>();
  const eligibleByHost = new Map<string, string>();
  for (const row of input.eligibleNormalized) {
    const key = footballIdentityKey(row.organizationName, row.state);
    eligibleByKey.set(key, tag(row, "normalized"));
    const host = athleticsHost(row.sourceUrl);
    if (host) eligibleByHost.set(host, key);
  }

  if (mode === "normalized") {
    const catalog = [...eligibleByKey.values()];
    return {
      catalog,
      source: "college_universe",
      adapterActive: false,
      normalizedCount: catalog.length,
      legacyRetainedCount: 0,
      replacedCount: 0,
      suppressedInactiveCount: 0,
    };
  }

  const inactiveKeys = new Set<string>();
  const inactiveHosts = new Set<string>();
  for (const row of input.verifiedInactiveIdentities ?? []) {
    inactiveKeys.add(footballIdentityKey(row.name, row.state));
    const host = athleticsHost(row.sourceUrl);
    if (host) inactiveHosts.add(host);
  }

  const catalog: TaggedFootballOpportunity[] = [...eligibleByKey.values()];
  const seenIds = new Set(catalog.map((row) => row.id));
  let replacedCount = 0;
  let legacyRetainedCount = 0;
  let suppressedInactiveCount = 0;

  for (const row of legacy) {
    const key = footballIdentityKey(row.organizationName, row.state);
    const host = athleticsHost(row.sourceUrl);
    if (inactiveKeys.has(key) || (host && inactiveHosts.has(host))) {
      suppressedInactiveCount += 1;
      continue;
    }
    if (eligibleByKey.has(key) || (host && eligibleByHost.has(host))) {
      replacedCount += 1;
      continue;
    }
    if (seenIds.has(row.id)) continue;
    seenIds.add(row.id);
    catalog.push(tag(row, "legacy_compatibility"));
    legacyRetainedCount += 1;
  }

  return {
    catalog,
    source:
      input.eligibleNormalized.length === 0
        ? "legacy_public_registry"
        : "union",
    adapterActive: true,
    normalizedCount: eligibleByKey.size,
    legacyRetainedCount,
    replacedCount,
    suppressedInactiveCount,
  };
}

export class CandidatePoolCollapseError extends Error {
  readonly code = "CANDIDATE_POOL_COLLAPSE" as const;

  constructor(detail: string) {
    super(detail);
    this.name = "CandidatePoolCollapseError";
  }
}

/** Release-validation guard: a partial normalized import must not shrink the pool to only those rows. */
export function assertCandidatePoolDidNotCollapse(
  result: UnionCandidatePoolResult,
  legacyCount: number = PUBLIC_COLLEGE_OPPORTUNITIES.length,
): void {
  if (result.catalog.length !== result.normalizedCount + result.legacyRetainedCount) {
    throw new CandidatePoolCollapseError(
      "Union catalog length does not equal normalized plus retained legacy rows.",
    );
  }
  if (
    result.normalizedCount > 0 &&
    result.normalizedCount < legacyCount &&
    result.legacyRetainedCount === 0 &&
    result.replacedCount + result.suppressedInactiveCount < legacyCount
  ) {
    throw new CandidatePoolCollapseError(
      "Partial normalized import dropped unmatched legacy programs.",
    );
  }
  if (
    result.source === "union" &&
    result.legacyRetainedCount > 0 &&
    result.catalog.length === result.normalizedCount
  ) {
    throw new CandidatePoolCollapseError(
      "Union adapter returned only normalized rows while unmatched legacy remained.",
    );
  }
}
