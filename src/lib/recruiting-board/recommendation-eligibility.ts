import { isEligibleTop25Program } from "@/lib/college-universe/matcher-adapter";
import { normalizeInstitutionName, normalizeState } from "@/lib/college-universe/identity";
import { legacyMatchSubject } from "@/lib/college-universe/legacy-exception-resolution";
import { REVIEWED_FOOTBALL_ALIASES } from "@/lib/college-universe/reviewed-football-aliases";
import type {
  CollegeAthleticProgramRecord,
  CollegeInstitutionRecord,
} from "@/lib/college-universe/types";
import { resolveRecruitingBoardSessionStoreMode } from "./session-store-mode";
import type { OutreachDraft, ParsedWeeklyPackage, PathwaySummary, RecruitingTarget } from "./types";

/**
 * The contact-lake engine is started with `--include-fallbacks`, which can
 * propose schools that are not in the verified football catalog. This module
 * is the server-side gate: a target is persisted only when one canonical
 * program passes `isEligibleTop25Program`. Contact readiness is not an input.
 * Short boards stay short. Nothing is added to reach 25 or 100.
 */

const CAMPUS_QUALIFIERS = new Set(["campus", "immersion", "main", "tempe"]);
const JOINT_NAME_MARKERS = ["harvey mudd", "scripps", "pitzer", "barnard"];

export const RECOMMENDATION_ELIGIBILITY_UNAVAILABLE =
  "Verified football programs could not be checked, so this board was not saved.";

export type RecommendationCatalogRow = {
  program: CollegeAthleticProgramRecord;
  institution: CollegeInstitutionRecord;
};

export type RecommendationWithholdReason =
  | "ambiguous_name"
  | "missing_program"
  | "source_reported_unverified"
  | "joint_program"
  | "not_in_catalog"
  | "ineligible_program";

export type RecommendationDecision =
  | {
      outcome: "eligible";
      programId: string;
      institutionId: string;
      method: "reviewed_alias" | "exact_program_name" | "exact_institution_name" | "unique_prefix";
    }
  | {
      outcome: "withheld";
      reason: RecommendationWithholdReason;
      programId?: string;
      institutionId?: string;
      explanation: string;
    };

export type RecommendationTargetDecision = {
  targetId: string;
  organizationName: string;
  tier: "best_25" | "additional";
  decision: RecommendationDecision;
};

/**
 * Enforcement follows the database catalog, including when NODE_ENV is test.
 * JSON session storage has no catalog to check. Dev-seed packages are not exempt.
 */
export function recommendationCatalogEnforcementEnabled(): boolean {
  return resolveRecruitingBoardSessionStoreMode() === "db";
}

function stateOf(value: string | null | undefined): string | null {
  return normalizeState(value);
}

function sameState(left: string | null | undefined, right: string | null | undefined): boolean {
  const a = stateOf(left);
  const b = stateOf(right);
  return Boolean(a && b && a === b);
}

function tokensOf(value: string): string[] {
  return value.split(" ").filter(Boolean);
}

function nameMatches(left: string, right: string): "exact" | "campus_suffix" | null {
  if (left === right) return "exact";
  if (!left || !right || left === right) return null;
  const longer = left.length > right.length ? left : right;
  const shorter = left.length > right.length ? right : left;
  if (!longer.startsWith(`${shorter} `)) return null;
  const extra = tokensOf(longer.slice(shorter.length));
  return extra.length > 0 && extra.every((token) => CAMPUS_QUALIFIERS.has(token))
    ? "campus_suffix"
    : null;
}

function inState<T extends { institution: CollegeInstitutionRecord }>(
  rows: readonly T[],
  state: string | null,
): T[] {
  if (!state) return [...rows];
  const matched = rows.filter((row) => sameState(row.institution.state, state));
  return matched.length > 0 ? matched : [];
}

function institutionsInState(
  institutions: readonly CollegeInstitutionRecord[],
  state: string | null,
): CollegeInstitutionRecord[] {
  if (!state) return [...institutions];
  const matched = institutions.filter((row) => sameState(row.state, state));
  return matched.length > 0 ? matched : [];
}

function isJointAthleticName(normalized: string): boolean {
  return JOINT_NAME_MARKERS.some((marker) => normalized.includes(marker));
}

function decidePrograms(
  rows: readonly RecommendationCatalogRow[],
  method: Extract<RecommendationDecision, { outcome: "eligible" }>["method"],
): RecommendationDecision {
  if (rows.length !== 1) {
    return {
      outcome: "withheld",
      reason: "ambiguous_name",
      explanation:
        "More than one catalog record matches this name, so it is not a verified recommendation.",
    };
  }
  const row = rows[0]!;
  if (isEligibleTop25Program(row.program, row.institution)) {
    return {
      outcome: "eligible",
      programId: row.program.id,
      institutionId: row.institution.id,
      method,
    };
  }
  const sourceReported = row.program.verificationStatus === "source_reported";
  return {
    outcome: "withheld",
    reason: sourceReported ? "source_reported_unverified" : "ineligible_program",
    programId: row.program.id,
    institutionId: row.institution.id,
    explanation: sourceReported
      ? "A football program is in the catalog, but its verification status is source_reported, so it is not a verified recommendation. Contact availability was not used."
      : "The matched football program does not meet the verified recommendation policy. Contact availability was not used.",
  };
}

function programsForInstitution(
  rows: readonly RecommendationCatalogRow[],
  institutionId: string,
): RecommendationCatalogRow[] {
  return rows.filter((row) => row.institution.id === institutionId);
}

export function classifyRecommendationTarget(
  organizationName: string,
  rows: readonly RecommendationCatalogRow[],
  institutions: readonly CollegeInstitutionRecord[] = [],
): RecommendationDecision {
  const subject = legacyMatchSubject(organizationName, null);
  const normalized = normalizeInstitutionName(subject.name);
  const state = stateOf(subject.state);
  const scopedRows = state ? inState(rows, state) : [...rows];
  const scopedInstitutions = state ? institutionsInState(institutions, state) : [...institutions];

  const alias = REVIEWED_FOOTBALL_ALIASES.find(
    (row) =>
      normalizeInstitutionName(row.alias) === normalized &&
      (!state || sameState(row.state, state)),
  );
  if (alias) {
    const canonicalName = normalizeInstitutionName(alias.officialName);
    const aliasRows = scopedRows.filter(
      (row) =>
        row.institution.normalizedName === canonicalName &&
        sameState(row.institution.state, alias.state),
    );
    if (aliasRows.length > 0) {
      return decidePrograms(aliasRows, "reviewed_alias");
    }
    const aliasInstitution = scopedInstitutions.find(
      (row) => row.normalizedName === canonicalName && sameState(row.state, alias.state),
    );
    if (aliasInstitution) {
      return {
        outcome: "withheld",
        reason: "missing_program",
        institutionId: aliasInstitution.id,
        explanation:
          "The alias maps to a catalog institution that has no football program row. That means the program is missing from our catalog, not that the institution does not sponsor football.",
      };
    }
  }

  const programNameMatches = scopedRows.filter((row) => {
    const programName = normalizeInstitutionName(row.program.programName ?? "");
    return nameMatches(normalized, programName) !== null;
  });
  if (programNameMatches.length > 0) {
    return decidePrograms(programNameMatches, "exact_program_name");
  }

  if (isJointAthleticName(normalized)) {
    return {
      outcome: "withheld",
      reason: "joint_program",
      explanation:
        "This name refers to a joint athletic program or one of its campuses and does not match exactly one verified program.",
    };
  }

  const needle = tokensOf(normalized);
  const institutionHits = scopedInstitutions.filter((institution) => {
    if (nameMatches(normalized, institution.normalizedName)) return true;
    const tokens = tokensOf(institution.normalizedName);
    if (needle.length === 0 || needle.length >= tokens.length) return false;
    return needle.every((token, index) => tokens[index] === token);
  });
  if (institutionHits.length > 1) {
    return {
      outcome: "withheld",
      reason: "ambiguous_name",
      explanation:
        "More than one catalog institution matches this name, so it is not a verified recommendation.",
    };
  }
  if (institutionHits.length === 1) {
    const institution = institutionHits[0]!;
    const programs = programsForInstitution(scopedRows, institution.id);
    if (programs.length === 0) {
      return {
        outcome: "withheld",
        reason: "missing_program",
        institutionId: institution.id,
        explanation:
          "The institution is in the catalog and has no football program row. That means the program is missing from our catalog, not that the institution does not sponsor football.",
      };
    }
    const method = nameMatches(normalized, institution.normalizedName)
      ? "exact_institution_name"
      : "unique_prefix";
    return decidePrograms(programs, method);
  }

  return {
    outcome: "withheld",
    reason: "not_in_catalog",
    explanation:
      "No catalog institution or football program matches this name. It was not labeled as a school that does not sponsor football.",
  };
}

function emptyPathway(pkg: ParsedWeeklyPackage): PathwaySummary {
  return {
    athleteId: pkg.best25Targets[0]?.athleteId ?? pkg.additional75Targets[0]?.athleteId ?? "",
    best25Count: 0,
    additional75Count: 0,
    fallbackCount: 0,
    nearbyCount: 0,
    remoteCount: 0,
    internationalCount: 0,
    flagAlternatives: 0,
    tackleAlternatives: 0,
    collegeAlternatives: 0,
    proofGaps: pkg.pathwaySummary?.proofGaps ?? "",
    summary: pkg.pathwaySummary?.summary ?? "",
  };
}

function eligibilityNote(withheld: number, kept: number, duplicates: number): string {
  const countText =
    withheld === 0
      ? `All ${kept} recommended targets match one verified football program.`
      : `${kept} verified recommendations are shown. ${withheld} engine targets were withheld because they are not a unique verified football program.`;
  const duplicateText =
    duplicates > 0
      ? ` ${duplicates} duplicate program matches were kept once.`
      : "";
  return (
    `${countText}${duplicateText} The board is not filled out to 100. ` +
    "Program eligibility is separate from contact availability: a verified program can stay on the board when no outreach draft is exported."
  );
}

function withoutDuplicatePrograms(
  best: RecruitingTarget[],
  additional: RecruitingTarget[],
): { best: RecruitingTarget[]; additional: RecruitingTarget[]; duplicates: number } {
  const seen = new Set<string>();
  let duplicates = 0;
  const take = (targets: RecruitingTarget[]) => {
    const kept: RecruitingTarget[] = [];
    for (const target of targets) {
      const programId = target.canonicalProgramId;
      if (!programId || seen.has(programId)) {
        duplicates += 1;
        continue;
      }
      seen.add(programId);
      kept.push(target);
    }
    return kept;
  };
  return { best: take(best), additional: take(additional), duplicates };
}

function rerank(targets: RecruitingTarget[]): RecruitingTarget[] {
  return targets.map((target, index) => ({ ...target, targetRank: index + 1 }));
}

function keptDrafts(drafts: OutreachDraft[], best: readonly RecruitingTarget[]): OutreachDraft[] {
  const names = new Set(best.map((target) => normalizeInstitutionName(target.organizationName)));
  return drafts.filter((draft) => names.has(normalizeInstitutionName(draft.organizationName)));
}

export function applyVerifiedRecommendationPolicy(
  pkg: ParsedWeeklyPackage,
  rows: readonly RecommendationCatalogRow[],
  institutions: readonly CollegeInstitutionRecord[] = [],
): { package: ParsedWeeklyPackage; decisions: RecommendationTargetDecision[] } {
  const decisions: RecommendationTargetDecision[] = [];
  const keep = (targets: RecruitingTarget[], tier: "best_25" | "additional") => {
    const kept: RecruitingTarget[] = [];
    for (const target of targets) {
      const decision = classifyRecommendationTarget(target.organizationName, rows, institutions);
      decisions.push({
        targetId: target.id,
        organizationName: target.organizationName,
        tier,
        decision,
      });
      if (decision.outcome === "eligible") {
        kept.push({ ...target, canonicalProgramId: decision.programId });
      }
    }
    return rerank(kept);
  };

  const unique = withoutDuplicatePrograms(
    keep(pkg.best25Targets, "best_25"),
    keep(pkg.additional75Targets, "additional"),
  );
  const best25Targets = rerank(unique.best);
  const additional75Targets = rerank(unique.additional);
  const withheld = decisions.filter((row) => row.decision.outcome === "withheld").length;
  const kept = best25Targets.length + additional75Targets.length;
  const pathway = pkg.pathwaySummary ?? emptyPathway(pkg);

  return {
    decisions,
    package: {
      ...pkg,
      best25Targets,
      additional75Targets,
      outreachDrafts: keptDrafts(pkg.outreachDrafts, best25Targets),
      pathwaySummary: {
        ...pathway,
        best25Count: best25Targets.length,
        additional75Count: additional75Targets.length,
        verifiedRecommendationCount: kept,
        withheldCount: withheld,
        eligibilityNote: eligibilityNote(withheld, kept, unique.duplicates),
      },
    },
  };
}

export async function enforceVerifiedRecommendationPackage(
  pkg: ParsedWeeklyPackage,
): Promise<
  | { ok: true; package: ParsedWeeklyPackage }
  | { ok: false; publicError: string; code: "RECOMMENDATION_ELIGIBILITY_UNAVAILABLE" }
> {
  if (!recommendationCatalogEnforcementEnabled()) {
    return { ok: true, package: pkg };
  }
  const incoming = pkg.best25Targets.length + pkg.additional75Targets.length;
  try {
    const { getCollegeUniverseStore } = await import("@/lib/college-universe/get-store");
    const store = getCollegeUniverseStore();
    if (!store.listFootballProgramInstitutionPairs) {
      if (incoming === 0) return { ok: true, package: pkg };
      return {
        ok: false,
        publicError: RECOMMENDATION_ELIGIBILITY_UNAVAILABLE,
        code: "RECOMMENDATION_ELIGIBILITY_UNAVAILABLE",
      };
    }
    const [pairs, institutions] = await Promise.all([
      store.listFootballProgramInstitutionPairs(),
      store.listInstitutions(),
    ]);
    if (pairs.length === 0 && incoming > 0) {
      return {
        ok: false,
        publicError: RECOMMENDATION_ELIGIBILITY_UNAVAILABLE,
        code: "RECOMMENDATION_ELIGIBILITY_UNAVAILABLE",
      };
    }
    return {
      ok: true,
      package: applyVerifiedRecommendationPolicy(pkg, pairs, institutions).package,
    };
  } catch {
    return {
      ok: false,
      publicError: RECOMMENDATION_ELIGIBILITY_UNAVAILABLE,
      code: "RECOMMENDATION_ELIGIBILITY_UNAVAILABLE",
    };
  }
}
