/**
 * Explainable College Fit Shortlist — additive interpretation over existing
 * Best 25 / safe board targets. Does not change engine matching or ranking,
 * invent academic/roster/scholarship facts, or emit opaque percentages.
 */

import {
  formatTargetLevel,
  formatTargetRegion,
  hasUsableSourceUrl,
  isDoNotUseTarget,
  targetWarningScore,
} from "./target-board";
import { getDefaultTargetStatus } from "./target-status";
import type {
  RecruitingTarget,
  TargetStatusMap,
  TargetWorkflowStatus,
  UrlVerification,
} from "./types";

export const COLLEGE_FIT_SHORTLIST_MIN = 3;
export const COLLEGE_FIT_SHORTLIST_MAX = 5;

export const COLLEGE_FIT_DISCLAIMER =
  "This is a starting-point assessment based on the information currently available. Verify each school’s current roster, admissions information, coaching staff, program details, and official contact pages before making a decision.";

export type FitConfidenceLabel =
  | "Strong starting fit"
  | "Worth exploring"
  | "Needs more review"
  | "Not enough information";

export type FitCategoryStatus =
  | "Good match"
  | "Possible match"
  | "Needs checking"
  | "Not enough information";

export interface FitCategoryAssessment {
  status: FitCategoryStatus;
  explanation: string;
}

export interface CollegeFitShortlistItem {
  targetId: string;
  organizationName: string;
  level: string;
  location: string;
  fitConfidence: FitConfidenceLabel;
  athleticFit: FitCategoryAssessment;
  academicFit: FitCategoryAssessment;
  geographicFit: FitCategoryAssessment;
  opportunityPathFit: FitCategoryAssessment;
  evidenceQuality: FitCategoryAssessment;
  confirmedEvidence: string[];
  unknowns: string[];
  warnings: string[];
  sourceVerification: string;
  lastVerifiedDate: string;
  recommendedNextAction: string;
  targetRank: number;
}

export interface BuildCollegeFitShortlistInput {
  targets: RecruitingTarget[] | null | undefined;
  verifications?: UrlVerification[] | null | undefined;
  targetStatuses?: TargetStatusMap | null | undefined;
  /** Cap between 3–5 unless fewer eligible targets exist. */
  limit?: number;
}

function asTrimmedString(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim();
}

function safeReviewFlags(target: RecruitingTarget): Array<"fallback_only" | "stale" | "needs_manual_review"> {
  if (!Array.isArray(target.reviewFlags)) return [];
  return target.reviewFlags.filter(
    (flag): flag is "fallback_only" | "stale" | "needs_manual_review" =>
      flag === "fallback_only" || flag === "stale" || flag === "needs_manual_review",
  );
}

function targetIsStale(target: RecruitingTarget): boolean {
  return safeReviewFlags(target).includes("stale");
}

function targetIsFallbackOnly(target: RecruitingTarget): boolean {
  return Boolean(target.isFallback) || safeReviewFlags(target).includes("fallback_only");
}

function hasWorkflowDoNotUse(
  target: RecruitingTarget,
  targetStatuses: TargetStatusMap | null | undefined,
): boolean {
  const status = targetStatuses?.[target.id]?.status;
  return status === "do_not_use";
}

function resolveWorkflowStatus(
  target: RecruitingTarget,
  targetStatuses: TargetStatusMap | null | undefined,
): TargetWorkflowStatus {
  const recorded = targetStatuses?.[target.id]?.status;
  if (recorded) return recorded;
  try {
    return getDefaultTargetStatus({
      ...target,
      reviewFlags: safeReviewFlags(target),
    });
  } catch {
    return "needs_review";
  }
}

/** Targets marked do-not-use by contact priority, verification, or workflow. */
export function isExcludedFromCollegeFitShortlist(
  target: RecruitingTarget,
  targetStatuses?: TargetStatusMap | null,
): boolean {
  if (!target || typeof target !== "object") return true;
  if (isDoNotUseTarget(target)) return true;
  if (hasWorkflowDoNotUse(target, targetStatuses)) return true;
  if (!asTrimmedString(target.organizationName)) return true;
  return false;
}

function asFitReasonSafe(target: RecruitingTarget): string {
  return asTrimmedString(target.fitReason);
}

function asExpansionTierSafe(target: RecruitingTarget): string {
  return asTrimmedString(target.expansionTier);
}

function locationLabel(target: RecruitingTarget): string {
  try {
    // formatTargetRegion assumes string fields; guard malformed optionals.
    const safe: RecruitingTarget = {
      ...target,
      fitReason: asFitReasonSafe(target),
      expansionTier: asExpansionTierSafe(target),
      reviewFlags: safeReviewFlags(target),
    };
    return formatTargetRegion(safe);
  } catch {
    return "Region not listed";
  }
}

function textBlob(target: RecruitingTarget): string {
  return [
    target.fitReason,
    target.whyRecommended,
    target.whyThisTarget,
    target.opportunityLevel,
    target.pathwayType,
    target.expansionTier,
  ]
    .map(asTrimmedString)
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function hasGeographicSignal(target: RecruitingTarget): boolean {
  const region = locationLabel(target);
  if (region !== "Region not listed") return true;
  const blob = textBlob(target);
  return (
    blob.includes("nearby") ||
    blob.includes("region") ||
    blob.includes("national") ||
    blob.includes("remote") ||
    blob.includes("state")
  );
}

function hasAthleticSignal(target: RecruitingTarget): boolean {
  if (asTrimmedString(target.opportunityLevel)) return true;
  if (asTrimmedString(target.pathwayType)) return true;
  const blob = textBlob(target);
  return (
    blob.includes("fit") ||
    blob.includes("pathway") ||
    blob.includes("program") ||
    blob.includes("football") ||
    blob.includes("level")
  );
}

function hasAcademicSignal(target: RecruitingTarget): boolean {
  const blob = textBlob(target);
  return (
    blob.includes("academic") ||
    blob.includes("gpa") ||
    blob.includes("admission") ||
    blob.includes("eligibility") ||
    blob.includes("schoolwork")
  );
}

function collectWarnings(target: RecruitingTarget): string[] {
  const warnings: string[] = [];
  const flags = safeReviewFlags(target);

  if (targetIsFallbackOnly(target)) {
    warnings.push("Board lists this as a fallback research path — confirm it matches your goals.");
  }
  if (targetIsStale(target) || flags.includes("stale")) {
    warnings.push("Source or contact may be outdated — re-check before prioritizing.");
  }
  if (flags.includes("needs_manual_review")) {
    warnings.push("Board flagged this target for manual review.");
  }
  if (!hasUsableSourceUrl(target)) {
    warnings.push("No safe public source URL is available to open.");
  }

  for (const field of [target.warnings, target.riskWarning, target.missingProof]) {
    const text = asTrimmedString(field);
    if (text) warnings.push(text);
  }

  return [...new Set(warnings)];
}

function collectConfirmedEvidence(
  target: RecruitingTarget,
  userVerified: boolean,
): string[] {
  const evidence: string[] = [];

  const why =
    asTrimmedString(target.whyRecommended) ||
    asTrimmedString(target.fitReason) ||
    asTrimmedString(target.whyThisTarget);
  if (why) {
    evidence.push(`Board fit notes: ${why}`);
  }

  if (asTrimmedString(target.opportunityLevel)) {
    evidence.push(`Listed opportunity level: ${formatTargetLevel(target.opportunityLevel)}`);
  }

  if (asTrimmedString(target.pathwayType)) {
    evidence.push(`Listed pathway: ${target.pathwayType}`);
  }

  if (asTrimmedString(target.expansionTier)) {
    evidence.push(`Expansion tier on board: ${target.expansionTier.replace(/_/g, " ")}`);
  }

  if (asTrimmedString(target.bestContactPathType)) {
    evidence.push(`Contact path type: ${target.bestContactPathType.replace(/_/g, " ")}`);
  }

  if (asTrimmedString(target.verificationStatus) === "verified_current") {
    evidence.push("Engine verification status recorded as verified current.");
  }

  if (userVerified) {
    evidence.push("You confirmed the public source page on this board.");
  }

  return evidence;
}

function collectUnknowns(target: RecruitingTarget, userVerified: boolean): string[] {
  const unknowns: string[] = [];

  if (!hasAcademicSignal(target)) {
    unknowns.push("Academic fit (GPA, admissions, and eligibility expectations) is not recorded on this board target.");
  }
  if (!hasAthleticSignal(target)) {
    unknowns.push("Athletic fit details beyond the board listing are not recorded.");
  }
  if (!hasGeographicSignal(target)) {
    unknowns.push("Geographic preference match is not listed beyond region labels.");
  }
  if (!userVerified) {
    unknowns.push("You have not confirmed the public source page yet.");
  }
  if (!asTrimmedString(target.whyRecommended) && !asTrimmedString(target.fitReason) && !asTrimmedString(target.whyThisTarget)) {
    unknowns.push("No board-written fit reason is stored for this program.");
  }
  unknowns.push("Current roster needs, scheme fit, scholarship availability, and coach interest are not stored here.");

  return unknowns;
}

function assessAthleticFit(target: RecruitingTarget): FitCategoryAssessment {
  if (!hasAthleticSignal(target)) {
    return {
      status: "Not enough information",
      explanation: "No athletic level, pathway, or fit notes are stored on this target.",
    };
  }
  if (targetIsFallbackOnly(target) || targetIsStale(target)) {
    return {
      status: "Needs checking",
      explanation: targetIsFallbackOnly(target)
        ? "Athletic path is listed as fallback research only."
        : "Athletic listing may be outdated — re-check the program.",
    };
  }
  if (asTrimmedString(target.opportunityLevel) && (asTrimmedString(target.fitReason) || asTrimmedString(target.whyRecommended))) {
    return {
      status: "Good match",
      explanation: `Board lists ${formatTargetLevel(target.opportunityLevel)} with stored fit notes.`,
    };
  }
  return {
    status: "Possible match",
    explanation: "Board includes athletic level or pathway fields; confirm details on the school site.",
  };
}

function assessAcademicFit(target: RecruitingTarget): FitCategoryAssessment {
  if (!hasAcademicSignal(target)) {
    return {
      status: "Not enough information",
      explanation: "No academic admissions or GPA signals are stored on this board target.",
    };
  }
  return {
    status: "Needs checking",
    explanation: "Board text mentions academics — verify current admissions requirements on the official school site.",
  };
}

function assessGeographicFit(target: RecruitingTarget): FitCategoryAssessment {
  const region = locationLabel(target);
  if (!hasGeographicSignal(target)) {
    return {
      status: "Not enough information",
      explanation: "No geographic or region fit notes are stored for this target.",
    };
  }
  if (targetIsFallbackOnly(target)) {
    return {
      status: "Needs checking",
      explanation: `Region label: ${region}. Fallback research paths need location confirmation.`,
    };
  }
  if (region === "Near your region" || target.expansionTier === "nearby_fit") {
    return {
      status: "Good match",
      explanation: `Board region signal: ${region}.`,
    };
  }
  if (region === "National" || region === "Outside home region") {
    return {
      status: "Possible match",
      explanation: `Board region signal: ${region}. Confirm travel and preference fit.`,
    };
  }
  return {
    status: "Possible match",
    explanation: `Board region signal: ${region}.`,
  };
}

function assessOpportunityPathFit(target: RecruitingTarget): FitCategoryAssessment {
  if (targetIsFallbackOnly(target)) {
    return {
      status: "Needs checking",
      explanation: "Marked as fallback-only on the board — treat as research, not a priority commitment.",
    };
  }
  if (!asTrimmedString(target.pathwayType) && !asTrimmedString(target.expansionTier) && !asTrimmedString(target.bestContactPathType)) {
    return {
      status: "Not enough information",
      explanation: "No pathway or contact-path fields are stored for this target.",
    };
  }
  if (target.contactPriority === "primary" || target.expansionTier === "nearby_fit") {
    return {
      status: "Good match",
      explanation: "Board lists a primary or nearby expansion pathway for this program.",
    };
  }
  return {
    status: "Possible match",
    explanation: `Pathway fields on board: ${[target.pathwayType, target.expansionTier, target.bestContactPathType]
      .map(asTrimmedString)
      .filter(Boolean)
      .join(", ")
      .replace(/_/g, " ")}.`,
  };
}

function assessEvidenceQuality(
  target: RecruitingTarget,
  userVerified: boolean,
): FitCategoryAssessment {
  if (!hasUsableSourceUrl(target)) {
    return {
      status: "Needs checking",
      explanation: "No safe public URL is stored, so evidence cannot be re-checked from the board.",
    };
  }
  if (targetIsStale(target) || safeReviewFlags(target).includes("needs_manual_review")) {
    return {
      status: "Needs checking",
      explanation: "Review flags indicate stale or manual-review evidence.",
    };
  }
  if (userVerified && asTrimmedString(target.verificationStatus) === "verified_current") {
    return {
      status: "Good match",
      explanation: "Engine status is verified current and you confirmed the source on this board.",
    };
  }
  if (userVerified || asTrimmedString(target.verificationStatus) === "verified_current") {
    return {
      status: "Possible match",
      explanation: userVerified
        ? "You confirmed the source; keep monitoring for roster and staff changes."
        : "Engine marked verified current; you still need to confirm the live page.",
    };
  }
  return {
    status: "Needs checking",
    explanation: "Source has not been confirmed on this board yet.",
  };
}

function formatSourceVerification(
  target: RecruitingTarget,
  userVerified: boolean,
): string {
  if (!hasUsableSourceUrl(target)) {
    return "No safe source URL — cannot verify from board";
  }
  if (userVerified) {
    return "Confirmed on this board";
  }
  const status = asTrimmedString(target.verificationStatus);
  if (status === "verified_current") {
    return "Engine: verified current (not yet confirmed by you)";
  }
  if (status === "needs_recheck") {
    return "Engine: needs recheck";
  }
  if (status === "fallback_only") {
    return "Engine: fallback-only path";
  }
  if (status === "manual_review") {
    return "Engine: manual review required";
  }
  if (status) {
    return `Engine: ${status.replace(/_/g, " ")}`;
  }
  return "Not verified yet";
}

function formatLastVerifiedDate(
  target: RecruitingTarget,
  verifications: UrlVerification[],
): string {
  const match = verifications.find((v) => v?.targetId === target.id);
  const raw = asTrimmedString(match?.verifiedAt);
  if (!raw) return "Not recorded";
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return "Not recorded";
  try {
    return new Date(parsed).toLocaleDateString();
  } catch {
    return "Not recorded";
  }
}

function recommendedNextAction(
  target: RecruitingTarget,
  userVerified: boolean,
  workflowStatus: TargetWorkflowStatus,
): string {
  const stored = asTrimmedString(target.nextAction);
  if (stored) return stored;

  if (!hasUsableSourceUrl(target)) {
    return "Find and confirm an official public program page before prioritizing this school.";
  }
  if (targetIsStale(target) || workflowStatus === "needs_review") {
    return "Re-open the source page and confirm it is still the correct, current program page.";
  }
  if (targetIsFallbackOnly(target)) {
    return "Treat as research only — verify the contact path and whether the program matches your goals.";
  }
  if (!userVerified) {
    return "Open the source link and confirm it is the official program page.";
  }
  return "Review fit notes, then copy a draft only after you are satisfied with the source.";
}

/**
 * Confidence labels from stored board evidence only — never percentages.
 * Stale / fallback / unverifiable sources cannot be Strong starting fit.
 */
export function resolveFitConfidence(
  target: RecruitingTarget,
  userVerified: boolean,
): FitConfidenceLabel {
  const flags = safeReviewFlags(target);
  const hasFitText = Boolean(
    asTrimmedString(target.whyRecommended) ||
      asTrimmedString(target.fitReason) ||
      asTrimmedString(target.whyThisTarget),
  );
  const hasCoreFields =
    Boolean(asTrimmedString(target.organizationName)) &&
    (Boolean(asTrimmedString(target.opportunityLevel)) || hasFitText);

  if (!hasCoreFields) {
    return "Not enough information";
  }

  if (
    targetIsFallbackOnly(target) ||
    targetIsStale(target) ||
    flags.includes("needs_manual_review") ||
    !hasUsableSourceUrl(target)
  ) {
    return "Needs more review";
  }

  const engineCurrent = asTrimmedString(target.verificationStatus) === "verified_current";
  const strongSignals =
    (target.contactPriority === "primary" ||
      target.expansionTier === "nearby_fit" ||
      target.targetTier === "best_25") &&
    hasFitText &&
    (userVerified || engineCurrent) &&
    collectWarnings(target).length === 0;

  if (strongSignals && !targetIsStale(target) && !targetIsFallbackOnly(target)) {
    return "Strong starting fit";
  }

  if (hasFitText || asTrimmedString(target.opportunityLevel)) {
    return "Worth exploring";
  }

  return "Not enough information";
}

function safeWarningScore(target: RecruitingTarget): number {
  try {
    // Prefer a flag-safe computation when reviewFlags is malformed.
    if (!Array.isArray(target.reviewFlags)) {
      let score = 0;
      if (isDoNotUseTarget(target)) score += 100;
      if (targetIsStale(target)) score += 50;
      if (safeReviewFlags(target).includes("needs_manual_review")) score += 40;
      if (targetIsFallbackOnly(target)) score += 20;
      if (asTrimmedString(target.missingProof)) score += 10;
      if (asTrimmedString(target.warnings)) score += 5;
      return score;
    }
    return targetWarningScore(target);
  } catch {
    return 0;
  }
}

function compareShortlistCandidates(a: RecruitingTarget, b: RecruitingTarget): number {
  const aStale = targetIsStale(a) ? 1 : 0;
  const bStale = targetIsStale(b) ? 1 : 0;
  if (aStale !== bStale) return aStale - bStale;

  const aFallback = targetIsFallbackOnly(a) ? 1 : 0;
  const bFallback = targetIsFallbackOnly(b) ? 1 : 0;
  if (aFallback !== bFallback) return aFallback - bFallback;

  const aUrl = hasUsableSourceUrl(a) ? 0 : 1;
  const bUrl = hasUsableSourceUrl(b) ? 0 : 1;
  if (aUrl !== bUrl) return aUrl - bUrl;

  const warn = safeWarningScore(a) - safeWarningScore(b);
  if (warn !== 0) return warn;

  const aRank = typeof a.targetRank === "number" && Number.isFinite(a.targetRank) ? a.targetRank : 9999;
  const bRank = typeof b.targetRank === "number" && Number.isFinite(b.targetRank) ? b.targetRank : 9999;
  return aRank - bRank;
}

export function selectCollegeFitShortlistTargets(
  targets: RecruitingTarget[] | null | undefined,
  targetStatuses?: TargetStatusMap | null,
  limit = COLLEGE_FIT_SHORTLIST_MAX,
): RecruitingTarget[] {
  if (!Array.isArray(targets) || targets.length === 0) return [];

  const capped = Math.min(
    COLLEGE_FIT_SHORTLIST_MAX,
    Math.max(1, Number.isFinite(limit) ? Math.floor(limit) : COLLEGE_FIT_SHORTLIST_MAX),
  );

  const eligible = targets.filter(
    (target) => target && !isExcludedFromCollegeFitShortlist(target, targetStatuses),
  );

  return [...eligible].sort(compareShortlistCandidates).slice(0, capped);
}

export function buildCollegeFitShortlistItem(
  target: RecruitingTarget,
  verifications: UrlVerification[] = [],
  targetStatuses?: TargetStatusMap | null,
): CollegeFitShortlistItem {
  const safeVerifications = Array.isArray(verifications) ? verifications : [];
  const userVerified = safeVerifications.some((v) => v?.targetId === target.id);
  const workflowStatus = resolveWorkflowStatus(target, targetStatuses);

  return {
    targetId: asTrimmedString(target.id) || `unknown-${target.targetRank}`,
    organizationName: asTrimmedString(target.organizationName) || "Program name not listed",
    level: formatTargetLevel(asTrimmedString(target.opportunityLevel)),
    location: locationLabel(target),
    fitConfidence: resolveFitConfidence(target, userVerified),
    athleticFit: assessAthleticFit(target),
    academicFit: assessAcademicFit(target),
    geographicFit: assessGeographicFit(target),
    opportunityPathFit: assessOpportunityPathFit(target),
    evidenceQuality: assessEvidenceQuality(target, userVerified),
    confirmedEvidence: collectConfirmedEvidence(target, userVerified),
    unknowns: collectUnknowns(target, userVerified),
    warnings: collectWarnings(target),
    sourceVerification: formatSourceVerification(target, userVerified),
    lastVerifiedDate: formatLastVerifiedDate(target, safeVerifications),
    recommendedNextAction: recommendedNextAction(target, userVerified, workflowStatus),
    targetRank: typeof target.targetRank === "number" && Number.isFinite(target.targetRank)
      ? target.targetRank
      : 0,
  };
}

export function buildCollegeFitShortlist(
  input: BuildCollegeFitShortlistInput,
): CollegeFitShortlistItem[] {
  const targets = Array.isArray(input.targets) ? input.targets : [];
  const verifications = Array.isArray(input.verifications) ? input.verifications : [];
  const selected = selectCollegeFitShortlistTargets(
    targets,
    input.targetStatuses,
    input.limit ?? COLLEGE_FIT_SHORTLIST_MAX,
  );

  return selected.map((target) =>
    buildCollegeFitShortlistItem(target, verifications, input.targetStatuses),
  );
}
