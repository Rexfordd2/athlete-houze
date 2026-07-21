import { isSafeHttpUrl } from "./safety-gates";
import type { RecruitingTarget } from "./types";

export const TOP_VERIFY_COUNT = 5;

export type TargetVerificationBadge =
  | "unverified"
  | "source_opened"
  | "verified"
  | "needs_review"
  | "do_not_use";

export type VerificationFilter = "all" | "verified" | "unverified" | "needs_review";
export type BoardSort = "rank" | "verification" | "warnings";

const LEVEL_LABELS: Record<string, string> = {
  college_fbs: "Division I (FBS)",
  college_fcs: "Division I (FCS)",
  college_d2: "Division II",
  college_d3: "Division III",
  college: "College",
  juco: "Junior college",
  naia: "NAIA",
  cccaa: "California community college",
  NFL: "Professional (NFL)",
  UFL: "Professional (UFL)",
  youth: "Youth",
  semi_pro: "Semi-pro",
  flag_elite: "Flag football",
  flag: "Flag football",
};

export const VERIFICATION_BADGE_LABELS: Record<TargetVerificationBadge, string> = {
  unverified: "Unverified",
  source_opened: "Source opened",
  verified: "Verified",
  needs_review: "Needs review",
  do_not_use: "Do not use",
};

const VERIFICATION_SORT_ORDER: Record<TargetVerificationBadge, number> = {
  do_not_use: 0,
  needs_review: 1,
  unverified: 2,
  source_opened: 3,
  verified: 4,
};

export function formatTargetLevel(level: string): string {
  const trimmed = level.trim();
  if (!trimmed) return "Level not listed";
  return LEVEL_LABELS[trimmed] ?? trimmed.replace(/_/g, " ");
}

export function formatTargetRegion(target: RecruitingTarget): string {
  const fit = target.fitReason.toLowerCase();
  const expansion = target.expansionTier.toLowerCase();

  if (fit.includes("outside home region") || fit.includes("remote")) {
    return "Outside home region";
  }
  if (fit.includes("national") || expansion === "national_fit") {
    return "National";
  }
  if (fit.includes("nearby") || expansion === "nearby_fit") {
    return "Near your region";
  }
  if (expansion === "pathway_alternative") {
    return "Alternative pathway";
  }
  if (expansion === "fallback_research") {
    return "Fallback research";
  }

  const stateMatch = target.fitReason.match(/\b([A-Z]{2})\b/);
  if (stateMatch?.[1]) {
    return stateMatch[1];
  }

  return "Region not listed";
}

export function getTargetFitBadge(target: RecruitingTarget): {
  label: string;
  tone: "good" | "warn" | "neutral";
} {
  if (target.contactPriority === "do_not_use") {
    return { label: "Verify before using", tone: "warn" };
  }
  if (target.reviewFlags.includes("stale")) {
    return { label: "Might be outdated", tone: "warn" };
  }
  if (target.reviewFlags.includes("needs_manual_review")) {
    return { label: "Needs review", tone: "warn" };
  }
  if (target.isFallback || target.reviewFlags.includes("fallback_only")) {
    return { label: "Fallback path only", tone: "warn" };
  }
  if (target.expansionTier === "nearby_fit" || target.contactPriority === "primary") {
    return { label: "Strong fit", tone: "good" };
  }
  return { label: "Good match", tone: "neutral" };
}

export function buildWhyMayFit(target: RecruitingTarget): string {
  for (const field of [target.whyRecommended, target.fitReason, target.whyThisTarget]) {
    if (field.trim()) {
      return field;
    }
  }

  const parts: string[] = [];

  if (target.opportunityLevel.trim()) {
    parts.push(`Matches your ${formatTargetLevel(target.opportunityLevel)} search`);
  }

  if (target.pathwayType.trim()) {
    const footballLabel =
      target.pathwayType === "flag"
        ? "flag football"
        : `${target.pathwayType} football`;
    parts.push(`Listed under a ${footballLabel} pathway`);
  }

  const region = formatTargetRegion(target);
  if (region !== "Region not listed") {
    parts.push(`Region note: ${region}`);
  }

  if (target.isFallback || target.reviewFlags.includes("fallback_only")) {
    parts.push(
      "This is a general fallback path — double-check that it fits your goals before you prioritize it",
    );
  }

  if (parts.length > 0) {
    return parts.join(". ") + ".";
  }

  return "This program came up in your target search. Open the source and confirm it fits your goals.";
}

export function getTargetVerificationBadge(
  target: RecruitingTarget,
  verified: boolean,
  sourceOpened: boolean,
): TargetVerificationBadge {
  if (target.contactPriority === "do_not_use") {
    return "do_not_use";
  }
  if (
    target.reviewFlags.includes("needs_manual_review") ||
    target.reviewFlags.includes("stale")
  ) {
    return "needs_review";
  }
  if (verified) {
    return "verified";
  }
  if (sourceOpened) {
    return "source_opened";
  }
  return "unverified";
}

export function isDoNotRecommendTarget(target: RecruitingTarget): boolean {
  return (
    target.contactPriority === "do_not_use" ||
    target.reviewFlags.includes("stale") ||
    target.reviewFlags.includes("needs_manual_review")
  );
}

export function targetWarningScore(target: RecruitingTarget): number {
  let score = 0;
  if (target.contactPriority === "do_not_use") score += 100;
  if (target.reviewFlags.includes("stale")) score += 50;
  if (target.reviewFlags.includes("needs_manual_review")) score += 40;
  if (target.reviewFlags.includes("fallback_only")) score += 20;
  if (target.missingProof.trim()) score += 10;
  if (target.warnings.trim()) score += 5;
  return score;
}

export interface BoardTargetViewContext {
  target: RecruitingTarget;
  verified: boolean;
  sourceOpened: boolean;
}

export function filterBoardTargets(
  items: BoardTargetViewContext[],
  verificationFilter: VerificationFilter,
  levelFilter: string,
  regionFilter: string,
): BoardTargetViewContext[] {
  return items.filter(({ target, verified, sourceOpened }) => {
    const badge = getTargetVerificationBadge(target, verified, sourceOpened);

    if (verificationFilter === "verified" && badge !== "verified") {
      return false;
    }
    if (
      verificationFilter === "unverified" &&
      badge !== "unverified" &&
      badge !== "source_opened"
    ) {
      return false;
    }
    if (verificationFilter === "needs_review" && badge !== "needs_review" && badge !== "do_not_use") {
      return false;
    }

    if (levelFilter !== "all" && formatTargetLevel(target.opportunityLevel) !== levelFilter) {
      return false;
    }

    if (regionFilter !== "all" && formatTargetRegion(target) !== regionFilter) {
      return false;
    }

    return true;
  });
}

export function sortBoardTargets(
  items: BoardTargetViewContext[],
  sort: BoardSort,
): BoardTargetViewContext[] {
  const sorted = [...items];

  sorted.sort((a, b) => {
    if (sort === "rank") {
      return a.target.targetRank - b.target.targetRank;
    }

    if (sort === "verification") {
      const badgeA = getTargetVerificationBadge(a.target, a.verified, a.sourceOpened);
      const badgeB = getTargetVerificationBadge(b.target, b.verified, b.sourceOpened);
      return VERIFICATION_SORT_ORDER[badgeA] - VERIFICATION_SORT_ORDER[badgeB];
    }

    const warningDelta = targetWarningScore(b.target) - targetWarningScore(a.target);
    if (warningDelta !== 0) {
      return warningDelta;
    }
    return a.target.targetRank - b.target.targetRank;
  });

  return sorted;
}

export function collectBoardLevelOptions(targets: RecruitingTarget[]): string[] {
  return [...new Set(targets.map((target) => formatTargetLevel(target.opportunityLevel)))].sort();
}

export function collectBoardRegionOptions(targets: RecruitingTarget[]): string[] {
  return [...new Set(targets.map((target) => formatTargetRegion(target)))].sort();
}

export function isDoNotUseTarget(target: RecruitingTarget): boolean {
  return (
    target.contactPriority === "do_not_use" || target.verificationStatus === "do_not_use"
  );
}

export function isStaleTarget(target: RecruitingTarget): boolean {
  return target.reviewFlags.includes("stale");
}

export function isExcludedFromTopVerify(target: RecruitingTarget): boolean {
  return isDoNotUseTarget(target) || isStaleTarget(target);
}

export function isFallbackOnlyTarget(target: RecruitingTarget): boolean {
  return target.isFallback || target.reviewFlags.includes("fallback_only");
}

export function hasUsableSourceUrl(target: RecruitingTarget): boolean {
  const url = target.bestContactUrl.trim();
  return url.length > 0 && isSafeHttpUrl(url);
}

function compareTopVerifyCandidates(a: RecruitingTarget, b: RecruitingTarget): number {
  const aBestTier = a.targetTier === "best_25" ? 0 : 1;
  const bBestTier = b.targetTier === "best_25" ? 0 : 1;
  if (aBestTier !== bBestTier) {
    return aBestTier - bBestTier;
  }

  const aHasUrl = hasUsableSourceUrl(a) ? 0 : 1;
  const bHasUrl = hasUsableSourceUrl(b) ? 0 : 1;
  if (aHasUrl !== bHasUrl) {
    return aHasUrl - bHasUrl;
  }

  const warningDelta = targetWarningScore(a) - targetWarningScore(b);
  if (warningDelta !== 0) {
    return warningDelta;
  }

  return a.targetRank - b.targetRank;
}

export function selectTop5ToVerify(
  targets: RecruitingTarget[],
  count = TOP_VERIFY_COUNT,
): RecruitingTarget[] {
  const eligible = targets.filter((target) => !isExcludedFromTopVerify(target));
  const nonFallback = eligible.filter((target) => !isFallbackOnlyTarget(target));
  const fallbackOnly = eligible.filter((target) => isFallbackOnlyTarget(target));

  const ranked = [
    ...[...nonFallback].sort(compareTopVerifyCandidates),
    ...[...fallbackOnly].sort(compareTopVerifyCandidates),
  ];

  return ranked.slice(0, count);
}

export function targetHasWarningBadge(target: RecruitingTarget): boolean {
  return (
    isFallbackOnlyTarget(target) ||
    target.reviewFlags.includes("needs_manual_review") ||
    Boolean(target.missingProof.trim()) ||
    Boolean(target.warnings.trim()) ||
    Boolean(target.riskWarning.trim())
  );
}
