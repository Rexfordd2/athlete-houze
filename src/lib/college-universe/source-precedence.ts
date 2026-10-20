import type { CollegeUniverseProvider, GoverningBody, ProgramStatus } from "./types";

const IDENTITY_RANK: Record<string, number> = {
  reviewed_official_sample: 100,
  ncaa: 80,
  naia: 80,
  njcaa: 80,
  cccaa: 80,
  eada: 20,
  ipeds: 10,
  college_scorecard: 10,
  dapip: 10,
  federal_student_aid: 10,
  legacy_public_registry: 5,
};

const ASSOCIATION_PROVIDERS = new Set(["ncaa", "naia", "njcaa", "cccaa", "reviewed_official_sample"]);

export function sourceIdentityRank(provider: string | null | undefined): number {
  if (!provider) return 0;
  return IDENTITY_RANK[provider] ?? 0;
}

export function isAssociationAuthority(provider: string | null | undefined): boolean {
  return ASSOCIATION_PROVIDERS.has((provider ?? "").trim());
}

export function isNcaaClassificationAuthority(provider: string | null | undefined): boolean {
  return provider === "ncaa" || provider === "reviewed_official_sample";
}

export function preferredSourceIdentity<T extends { provider?: string | null; key?: string | null }>(
  current: T,
  incoming: T,
): T {
  if (!incoming.provider || !incoming.key) return current;
  if (!current.provider || !current.key) return incoming;
  if (sourceIdentityRank(incoming.provider) > sourceIdentityRank(current.provider)) {
    return incoming;
  }
  return current;
}

/**
 * An institution fields one program per sport, gender and designation. When an
 * import names that program differently (an IPEDS campus name against an NCAA
 * display name), the sole existing program is still the same program, unless
 * the same provider already identifies it under a different key.
 */
export function soleProgramForSameSport<
  T extends { sourceProvider?: string | null; sourceProgramKey?: string | null },
>(
  candidates: readonly T[],
  incoming: { sourceProvider?: string | null; sourceProgramKey?: string | null },
): T | undefined {
  if (candidates.length !== 1) return undefined;
  const [only] = candidates;
  if (
    only!.sourceProvider &&
    only!.sourceProgramKey &&
    incoming.sourceProvider === only!.sourceProvider &&
    incoming.sourceProgramKey &&
    incoming.sourceProgramKey !== only!.sourceProgramKey
  ) {
    return undefined;
  }
  return only;
}

function newerThan(incoming: string | null | undefined, current: string | null | undefined): boolean {
  if (!incoming) return false;
  if (!current) return true;
  return incoming > current;
}

export function canWriteAssociationFields(provider: string | null | undefined): boolean {
  if (provider === "eada") return false;
  return isAssociationAuthority(provider);
}

export function mergeCanonicalProgramFields(input: {
  existing: {
    governingBody: GoverningBody;
    division: string | null;
    subdivision: string | null;
    conference: string | null;
    programStatus: ProgramStatus;
    verificationStatus: string;
    lastVerifiedAt: string | null;
    preferredSourceProvider?: string | null;
  };
  incoming: {
    provider: CollegeUniverseProvider;
    governingBody: GoverningBody;
    division: string | null;
    subdivision: string | null;
    conference: string | null;
    programStatus: ProgramStatus;
    verificationStatus: string;
    lastVerifiedAt: string | null;
  };
}): {
  governingBody: GoverningBody;
  division: string | null;
  subdivision: string | null;
  conference: string | null;
  programStatus: ProgramStatus;
  verificationStatus: string;
  lastVerifiedAt: string | null;
} {
  const existingPreferred = input.existing.preferredSourceProvider ?? null;
  const incomingIsNewer = newerThan(input.incoming.lastVerifiedAt, input.existing.lastVerifiedAt);
  const incomingWritesAssociation =
    canWriteAssociationFields(input.incoming.provider) &&
    (incomingIsNewer || sourceIdentityRank(input.incoming.provider) >= sourceIdentityRank(existingPreferred));

  const preserveOfficialReturning =
    existingPreferred === "reviewed_official_sample" &&
    input.existing.programStatus === "returning" &&
    input.incoming.provider !== "reviewed_official_sample";

  const next = {
    governingBody: input.existing.governingBody,
    division: input.existing.division,
    subdivision: input.existing.subdivision,
    conference: input.existing.conference,
    programStatus: input.existing.programStatus,
    verificationStatus: input.existing.verificationStatus,
    lastVerifiedAt: input.existing.lastVerifiedAt,
  };

  if (incomingWritesAssociation) {
    if (input.incoming.provider === "ncaa" || isNcaaClassificationAuthority(input.incoming.provider)) {
      next.governingBody = input.incoming.governingBody;
      next.division = input.incoming.division ?? next.division;
      next.subdivision = input.incoming.subdivision ?? next.subdivision;
    } else if (canWriteAssociationFields(input.incoming.provider) && next.governingBody === "unknown") {
      next.governingBody = input.incoming.governingBody;
      next.division = input.incoming.division ?? next.division;
      next.subdivision = input.incoming.subdivision ?? next.subdivision;
    }
    if (canWriteAssociationFields(input.incoming.provider)) {
      next.conference = input.incoming.conference ?? next.conference;
    }
  }

  if (!preserveOfficialReturning && canWriteAssociationFields(input.incoming.provider)) {
    if (
      input.incoming.provider === "reviewed_official_sample" ||
      incomingIsNewer ||
      sourceIdentityRank(input.incoming.provider) > sourceIdentityRank(existingPreferred)
    ) {
      next.programStatus = input.incoming.programStatus;
    }
  }

  if (
    input.incoming.verificationStatus === "verified" &&
    input.existing.verificationStatus !== "verified"
  ) {
    next.verificationStatus = input.incoming.verificationStatus;
  } else if (incomingWritesAssociation && incomingIsNewer) {
    next.verificationStatus = input.incoming.verificationStatus;
  }

  if (incomingIsNewer && (incomingWritesAssociation || !next.lastVerifiedAt)) {
    next.lastVerifiedAt = input.incoming.lastVerifiedAt;
  }

  return next;
}
