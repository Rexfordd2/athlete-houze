/**
 * Safe school comparison over Best 25 targets.
 * Derives cell values only from stored public board fields — never predicts
 * scholarships, admission, coach interest, or roster need.
 */

import { buildProofChecklist } from "./proof-checklist";
import {
  formatTargetLevel,
  formatTargetRegion,
  hasUsableSourceUrl,
  isDoNotUseTarget,
  isFallbackOnlyTarget,
  isStaleTarget,
} from "./target-board";
import type {
  MissingProofItem,
  RecruitingIntakeInput,
  RecruitingTarget,
  TargetStatusMap,
  UrlVerification,
} from "./types";

export const SCHOOL_COMPARISON_MAX = 3;

export const SCHOOL_COMPARISON_DISCLAIMER =
  "This comparison summarizes information already on your board. It does not estimate scholarships, admissions chances, coach interest, or roster need.";

export const FAMILY_VERIFY_CHECKLIST = [
  "Official athletics page",
  "Coaching staff",
  "Current roster",
  "Position depth",
  "Level and conference",
  "Admissions requirements",
  "Academic programs",
  "Official cost",
  "Official financial aid",
  "Campus fit",
  "Source freshness",
] as const;

export type ComparisonCellValue =
  | "Confirmed"
  | "Possible"
  | "Needs checking"
  | "Warning"
  | "Unknown";

export type SchoolComparisonCategoryKey =
  | "competitionLevel"
  | "stateOrRegion"
  | "distanceFit"
  | "positionRelevance"
  | "supportedSchemeEvidence"
  | "academicInformationAvailable"
  | "sourceVerification"
  | "contactPathQuality"
  | "warnings"
  | "proofGaps"
  | "athleteNotes"
  | "recommendedNextAction";

export interface ComparisonCell {
  value: ComparisonCellValue;
  detail: string;
}

export interface SchoolComparisonRow {
  targetId: string;
  organizationName: string;
  targetRank: number;
  cells: Record<SchoolComparisonCategoryKey, ComparisonCell>;
}

export const SCHOOL_COMPARISON_CATEGORY_LABELS: Record<
  SchoolComparisonCategoryKey,
  string
> = {
  competitionLevel: "Competition level",
  stateOrRegion: "State or region",
  distanceFit: "Distance fit",
  positionRelevance: "Position relevance",
  supportedSchemeEvidence: "Supported scheme evidence",
  academicInformationAvailable: "Academic information available",
  sourceVerification: "Source verification",
  contactPathQuality: "Contact-path quality",
  warnings: "Warnings",
  proofGaps: "Proof gaps",
  athleteNotes: "Athlete notes",
  recommendedNextAction: "Recommended next action",
};

export const SCHOOL_COMPARISON_CATEGORY_ORDER: SchoolComparisonCategoryKey[] = [
  "competitionLevel",
  "stateOrRegion",
  "distanceFit",
  "positionRelevance",
  "supportedSchemeEvidence",
  "academicInformationAvailable",
  "sourceVerification",
  "contactPathQuality",
  "warnings",
  "proofGaps",
  "athleteNotes",
  "recommendedNextAction",
];

function asTrimmed(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function textBlob(target: RecruitingTarget): string {
  return [
    target.fitReason,
    target.whyRecommended,
    target.whyThisTarget,
    target.opportunityLevel,
    target.pathwayType,
    target.expansionTier,
    target.bestContactPathType,
  ]
    .map(asTrimmed)
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

/** Safe targets eligible for comparison (excludes do-not-use). */
export function listComparableTargets(
  targets: RecruitingTarget[] | null | undefined,
  targetStatuses?: TargetStatusMap | null,
): RecruitingTarget[] {
  if (!Array.isArray(targets)) return [];
  return targets.filter((target) => {
    if (!target || typeof target !== "object") return false;
    if (!asTrimmed(target.organizationName)) return false;
    if (isDoNotUseTarget(target)) return false;
    if (targetStatuses?.[target.id]?.status === "do_not_use") return false;
    return true;
  });
}

/**
 * Keep only currently safe IDs, preserve order, cap at max.
 * Removes stale/invalid selections.
 */
export function sanitizeComparisonSelectionIds(
  selectedIds: unknown,
  safeTargets: readonly Pick<RecruitingTarget, "id">[],
  max = SCHOOL_COMPARISON_MAX,
): string[] {
  if (!Array.isArray(selectedIds)) return [];
  const safeIds = new Set(safeTargets.map((t) => t.id));
  const seen = new Set<string>();
  const next: string[] = [];

  for (const raw of selectedIds) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    const id = raw.trim();
    if (!safeIds.has(id) || seen.has(id)) continue;
    seen.add(id);
    next.push(id);
    if (next.length >= max) break;
  }

  return next;
}

export function toggleComparisonSelection(
  selectedIds: string[],
  targetId: string,
  safeTargets: readonly Pick<RecruitingTarget, "id">[],
  max = SCHOOL_COMPARISON_MAX,
): string[] {
  const safe = sanitizeComparisonSelectionIds(selectedIds, safeTargets, max);
  if (safe.includes(targetId)) {
    return safe.filter((id) => id !== targetId);
  }
  if (!safeTargets.some((t) => t.id === targetId)) {
    return safe;
  }
  if (safe.length >= max) {
    return safe;
  }
  return sanitizeComparisonSelectionIds([...safe, targetId], safeTargets, max);
}

function cell(value: ComparisonCellValue, detail: string): ComparisonCell {
  return { value, detail };
}

function assessCompetitionLevel(target: RecruitingTarget): ComparisonCell {
  const level = asTrimmed(target.opportunityLevel);
  if (!level) {
    return cell("Unknown", "No competition level is stored on this target.");
  }
  if (isFallbackOnlyTarget(target) || isStaleTarget(target)) {
    return cell(
      "Needs checking",
      `${formatTargetLevel(level)} is listed, but review flags say confirm before relying on it.`,
    );
  }
  return cell("Confirmed", `Board lists ${formatTargetLevel(level)}.`);
}

function assessStateOrRegion(target: RecruitingTarget): ComparisonCell {
  const region = formatTargetRegion(target);
  if (region === "Region not listed") {
    return cell("Unknown", "No state or region label is stored for this target.");
  }
  if (isStaleTarget(target)) {
    return cell("Needs checking", `Region signal: ${region}. Re-check because the source may be outdated.`);
  }
  if (/\b[A-Z]{2}\b/.test(asTrimmed(target.fitReason)) || region.length === 2) {
    return cell("Confirmed", `Board region signal: ${region}.`);
  }
  return cell("Possible", `Board region signal: ${region}.`);
}

function assessDistanceFit(target: RecruitingTarget): ComparisonCell {
  const region = formatTargetRegion(target);
  const expansion = asTrimmed(target.expansionTier);
  if (region === "Region not listed" && !expansion) {
    return cell("Unknown", "No distance or nearby/remote fit signal is stored.");
  }
  if (expansion === "nearby_fit" || region === "Near your region") {
    return cell("Confirmed", "Board marks this as a nearby / regional fit.");
  }
  if (region === "Outside home region" || region === "National" || expansion === "national_fit") {
    return cell("Possible", `Distance signal: ${region !== "Region not listed" ? region : expansion.replace(/_/g, " ")}.`);
  }
  if (isFallbackOnlyTarget(target)) {
    return cell("Needs checking", "Fallback research path — confirm travel fit yourself.");
  }
  return cell("Possible", `Distance/region label: ${region}.`);
}

function assessPositionRelevance(
  target: RecruitingTarget,
  intake?: Partial<RecruitingIntakeInput> | null,
): ComparisonCell {
  const athletePosition = asTrimmed(intake?.position).toLowerCase();
  const blob = textBlob(target);
  if (athletePosition && blob.includes(athletePosition)) {
    return cell(
      "Confirmed",
      `Board fit notes mention your position (${asTrimmed(intake?.position)}).`,
    );
  }
  if (asTrimmed(target.whyRecommended) || asTrimmed(target.fitReason) || asTrimmed(target.pathwayType)) {
    return cell(
      "Possible",
      "Board includes fit or pathway notes, but not an explicit position match against your profile.",
    );
  }
  return cell("Unknown", "No position-relevance evidence is stored on this target.");
}

function assessSchemeEvidence(target: RecruitingTarget): ComparisonCell {
  const blob = textBlob(target);
  const schemeHints =
    /\b(scheme|spread|rpo|air raid|option|pro.?style|west coast|3-3-5|4-2-5|offense|defense)\b/i.test(
      blob,
    );
  if (!schemeHints) {
    return cell(
      "Unknown",
      "No supported scheme evidence is stored. Verify scheme fit on the official athletics pages.",
    );
  }
  if (isStaleTarget(target) || isFallbackOnlyTarget(target)) {
    return cell(
      "Needs checking",
      "Scheme language appears in board notes — confirm current scheme on the official site.",
    );
  }
  return cell(
    "Possible",
    "Board notes mention scheme-related language. Confirm current scheme on the official site.",
  );
}

function assessAcademicInfo(target: RecruitingTarget): ComparisonCell {
  const blob = textBlob(target);
  if (/\b(academic|gpa|admission|eligibility|schoolwork)\b/i.test(blob)) {
    return cell(
      "Needs checking",
      "Board text mentions academics — verify official admissions and eligibility requirements.",
    );
  }
  return cell(
    "Unknown",
    "No academic information is stored on this board target.",
  );
}

function assessSourceVerification(
  target: RecruitingTarget,
  verifications: UrlVerification[],
): ComparisonCell {
  if (!hasUsableSourceUrl(target)) {
    return cell("Warning", "No safe public source URL is stored.");
  }
  const verified = verifications.some((v) => v?.targetId === target.id);
  if (verified) {
    return cell("Confirmed", "You confirmed the public source page on this board.");
  }
  if (asTrimmed(target.verificationStatus) === "verified_current") {
    return cell(
      "Possible",
      "Public registry verification is current; you have not confirmed the live page yet.",
    );
  }
  if (isStaleTarget(target) || asTrimmed(target.verificationStatus) === "needs_recheck") {
    return cell("Warning", "Source may be outdated — re-check before outreach.");
  }
  return cell("Needs checking", "Source page has not been confirmed on this board yet.");
}

function assessContactPathQuality(target: RecruitingTarget): ComparisonCell {
  const path = asTrimmed(target.bestContactPathType);
  if (!path && !hasUsableSourceUrl(target)) {
    return cell("Unknown", "No contact path or URL is stored.");
  }
  if (isFallbackOnlyTarget(target) || target.contactPriority === "fallback") {
    return cell("Warning", "Contact path is marked fallback — verify the route carefully.");
  }
  if (path && hasUsableSourceUrl(target) && target.contactPriority === "primary") {
    return cell("Confirmed", `Primary contact path: ${path.replace(/_/g, " ")}.`);
  }
  if (path || hasUsableSourceUrl(target)) {
    return cell(
      "Possible",
      path
        ? `Contact path listed: ${path.replace(/_/g, " ")}.`
        : "A public URL is stored without a detailed path type.",
    );
  }
  return cell("Needs checking", "Contact path details are incomplete.");
}

function assessWarnings(target: RecruitingTarget): ComparisonCell {
  const parts: string[] = [];
  if (isStaleTarget(target)) parts.push("stale");
  if (isFallbackOnlyTarget(target)) parts.push("fallback-only");
  if (Array.isArray(target.reviewFlags) && target.reviewFlags.includes("needs_manual_review")) {
    parts.push("manual review");
  }
  const warningText = [target.warnings, target.riskWarning]
    .map(asTrimmed)
    .filter(Boolean);
  if (parts.length === 0 && warningText.length === 0) {
    return cell("Confirmed", "No board warnings recorded for this target.");
  }
  if (parts.includes("stale") || parts.includes("manual review")) {
    return cell(
      "Warning",
      `Board warnings: ${[...parts, ...warningText].join("; ")}.`,
    );
  }
  return cell(
    "Needs checking",
    `Board notes: ${[...parts, ...warningText].join("; ")}.`,
  );
}

function assessProofGaps(
  target: RecruitingTarget,
  missingProof: MissingProofItem[],
): ComparisonCell {
  const targetProof = asTrimmed(target.missingProof);
  const checklist = buildProofChecklist(Array.isArray(missingProof) ? missingProof : []);
  const highGaps = checklist.filter((item) => item.priority === "High");

  if (!targetProof && highGaps.length === 0) {
    return cell("Confirmed", "No high-priority proof gaps are listed for this board.");
  }
  if (highGaps.length > 0) {
    return cell(
      "Needs checking",
      `High-priority proof still missing: ${highGaps.map((g) => g.whatIsMissing).join(", ")}.`,
    );
  }
  return cell("Possible", `Target note: ${targetProof}`);
}

function assessAthleteNotes(
  target: RecruitingTarget,
  intake?: Partial<RecruitingIntakeInput> | null,
): ComparisonCell {
  const schoolName = asTrimmed(target.organizationName).toLowerCase();
  const notes = asTrimmed(intake?.notes);
  if (!notes) {
    return cell(
      "Unknown",
      "No athlete-entered notes are stored for this school on the board.",
    );
  }
  if (schoolName && notes.toLowerCase().includes(schoolName)) {
    return cell("Confirmed", "Your setup notes mention this school.");
  }
  return cell(
    "Possible",
    "You entered general recruiting notes on setup (not school-specific).",
  );
}

function assessRecommendedNextAction(
  target: RecruitingTarget,
  verifications: UrlVerification[],
): ComparisonCell {
  const stored = asTrimmed(target.nextAction);
  const verified = verifications.some((v) => v?.targetId === target.id);
  if (stored) {
    return cell(verified ? "Confirmed" : "Possible", stored);
  }
  if (!hasUsableSourceUrl(target)) {
    return cell("Warning", "Find an official public program page before prioritizing this school.");
  }
  if (!verified) {
    return cell("Needs checking", "Open and confirm the official source page.");
  }
  return cell(
    "Possible",
    "Review fit notes on the board, then personalize a draft only after you are satisfied.",
  );
}

export function buildSchoolComparisonRow(
  target: RecruitingTarget,
  options: {
    verifications?: UrlVerification[] | null;
    missingProof?: MissingProofItem[] | null;
    intake?: Partial<RecruitingIntakeInput> | null;
  } = {},
): SchoolComparisonRow {
  const verifications = Array.isArray(options.verifications) ? options.verifications : [];
  const missingProof = Array.isArray(options.missingProof) ? options.missingProof : [];

  return {
    targetId: target.id,
    organizationName: asTrimmed(target.organizationName) || "Program not listed",
    targetRank:
      typeof target.targetRank === "number" && Number.isFinite(target.targetRank)
        ? target.targetRank
        : 0,
    cells: {
      competitionLevel: assessCompetitionLevel(target),
      stateOrRegion: assessStateOrRegion(target),
      distanceFit: assessDistanceFit(target),
      positionRelevance: assessPositionRelevance(target, options.intake),
      supportedSchemeEvidence: assessSchemeEvidence(target),
      academicInformationAvailable: assessAcademicInfo(target),
      sourceVerification: assessSourceVerification(target, verifications),
      contactPathQuality: assessContactPathQuality(target),
      warnings: assessWarnings(target),
      proofGaps: assessProofGaps(target, missingProof),
      athleteNotes: assessAthleteNotes(target, options.intake),
      recommendedNextAction: assessRecommendedNextAction(target, verifications),
    },
  };
}

export function buildSchoolComparison(
  selectedIds: string[],
  targets: RecruitingTarget[] | null | undefined,
  options: {
    verifications?: UrlVerification[] | null;
    targetStatuses?: TargetStatusMap | null;
    missingProof?: MissingProofItem[] | null;
    intake?: Partial<RecruitingIntakeInput> | null;
  } = {},
): SchoolComparisonRow[] {
  const safe = listComparableTargets(targets, options.targetStatuses);
  const ids = sanitizeComparisonSelectionIds(selectedIds, safe);
  const byId = new Map(safe.map((t) => [t.id, t]));

  return ids
    .map((id) => byId.get(id))
    .filter((t): t is RecruitingTarget => Boolean(t))
    .map((target) =>
      buildSchoolComparisonRow(target, {
        verifications: options.verifications,
        missingProof: options.missingProof,
        intake: options.intake,
      }),
    );
}
