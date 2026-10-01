/**
 * Read-only “Review With My Support Team” model.
 * Aggregates existing board data for family/coach discussion — no accounts,
 * invitations, messaging, or private contact collection.
 */

import { buildCollegeFitShortlist, type CollegeFitShortlistItem } from "./college-fit-shortlist";
import {
  decideRecruitingNextAction,
  type RecruitingPrimaryAction,
} from "./decide-recruiting-next-action";
import { buildProofChecklist } from "./proof-checklist";
import { sanitizeDisplayText } from "./safety-gates";
import { formatTargetLevel, formatTargetRegion } from "./target-board";
import type {
  AthleteFacingWeeklyPackage,
  ClientRecruitingPackage,
  RecruitingIntakeInput,
  TargetStatusMap,
  UrlVerification,
} from "./types";
import { buildPlainEnglishWeeklyPlan } from "./weekly-plan-copy";

export const SUPPORT_TEAM_REVIEW_DISCLAIMER =
  "A recruiting contact list is not an offer list. The goal is to identify realistic paths, verify them, and take consistent action.";

export const SUPPORT_TEAM_FAMILY_CHECKLIST = [
  "Official athletics website checked",
  "Staff page checked",
  "Program level confirmed",
  "Roster reviewed",
  "Academic programs reviewed",
  "Admissions information reviewed",
  "Official cost reviewed",
  "Financial aid information reviewed",
  "Distance discussed",
  "Athlete genuinely wants the school",
] as const;

const PRIVATE_REVIEW_PATTERN =
  /\b(?:parent|guardian|phone|address|email|ssn|social security|date of birth|dob)\b|\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

export function toPublicReviewText(value: unknown, fallback = "Not listed"): string {
  if (typeof value !== "string") return fallback;
  const sanitized = sanitizeDisplayText(value);
  if (!sanitized) return fallback;
  if (PRIVATE_REVIEW_PATTERN.test(sanitized)) {
    return "Private details removed from this review.";
  }
  return sanitized;
}

export interface SupportTeamShortlistSchool {
  targetId: string;
  organizationName: string;
  targetRank: number;
  level: string;
  location: string;
  fitConfidence: string;
  whyItAppears: string;
  confirmedEvidence: string[];
  unknowns: string[];
  warnings: string[];
}

export interface SupportTeamReviewModel {
  athleteGoals: string;
  desiredLevel: string;
  preferredRegion: string;
  shortlist: SupportTeamShortlistSchool[];
  proofGaps: string[];
  weeklyPlanLines: string[];
  nextAction: RecruitingPrimaryAction;
  familyChecklist: readonly string[];
  disclaimer: string;
  emptyShortlistMessage: string | null;
}

function uniqueJoined(values: string[]): string {
  const cleaned = [...new Set(values.map((v) => v.trim()).filter(Boolean))];
  return cleaned.length > 0 ? cleaned.join(" · ") : "Not listed";
}

function whyFromShortlistItem(item: CollegeFitShortlistItem): string {
  const athletic = item.athleticFit.explanation;
  const geo = item.geographicFit.explanation;
  const evidence = item.confirmedEvidence[0];
  const parts = [evidence, athletic, geo]
    .map((part) => toPublicReviewText(part, ""))
    .filter(Boolean);
  if (parts.length === 0) {
    return "Listed on your College Fit Shortlist from stored board evidence.";
  }
  return parts[0]!;
}

function mapShortlistSchool(item: CollegeFitShortlistItem): SupportTeamShortlistSchool {
  return {
    targetId: item.targetId,
    organizationName: toPublicReviewText(item.organizationName, "Program not listed"),
    targetRank: item.targetRank,
    level: toPublicReviewText(item.level),
    location: toPublicReviewText(item.location),
    fitConfidence: item.fitConfidence,
    whyItAppears: whyFromShortlistItem(item),
    confirmedEvidence: item.confirmedEvidence
      .map((line) => toPublicReviewText(line, ""))
      .filter(Boolean),
    unknowns: item.unknowns.map((line) => toPublicReviewText(line, "")).filter(Boolean),
    warnings: item.warnings.map((line) => toPublicReviewText(line, "")).filter(Boolean),
  };
}

export interface BuildSupportTeamReviewInput {
  sessionId: string | null;
  status?: ClientRecruitingPackage["status"] | null;
  package?: AthleteFacingWeeklyPackage | null;
  verifications?: UrlVerification[] | null;
  verificationProgress?: ClientRecruitingPackage["verificationProgress"] | null;
  targetStatuses?: TargetStatusMap | null;
  targetStatusProgress?: ClientRecruitingPackage["targetStatusProgress"] | null;
  /** Optional when available — never required for the section to render. */
  intake?: Partial<RecruitingIntakeInput> | null;
}

export function buildSupportTeamReview(
  input: BuildSupportTeamReviewInput,
): SupportTeamReviewModel {
  const pkg = input.package ?? null;
  const verifications = Array.isArray(input.verifications) ? input.verifications : [];
  const shortlistItems = buildCollegeFitShortlist({
    targets: pkg?.best25Targets,
    verifications,
    targetStatuses: input.targetStatuses,
  });

  const intake = input.intake ?? null;
  const desiredFromIntake = Array.isArray(intake?.desiredLevels)
    ? uniqueJoined(intake.desiredLevels.map((level) => formatTargetLevel(level)))
    : "Not listed";
  const desiredFromBoard = uniqueJoined(
    shortlistItems.map((item) => item.level).filter((level) => level !== "Level not listed"),
  );
  const regionFromIntake = Array.isArray(intake?.statesRegions)
    ? uniqueJoined(intake.statesRegions)
    : "Not listed";
  const regionFromBoard = uniqueJoined(
    (pkg?.best25Targets ?? []).map((target) => formatTargetRegion(target)),
  );

  const goalsFromNotes = toPublicReviewText(intake?.notes, "");
  const goalsFromPathway = toPublicReviewText(pkg?.pathwaySummary?.summary, "");
  const athleteGoals =
    goalsFromNotes && goalsFromNotes !== "Not listed"
      ? goalsFromNotes
      : goalsFromPathway && goalsFromPathway !== "Not listed"
        ? goalsFromPathway
        : "Not listed";

  const proofGaps = buildProofChecklist(pkg?.missingProof ?? [])
    .map((item) => toPublicReviewText(`${item.whatIsMissing}: ${item.whyItMatters}`, ""))
    .filter(Boolean);

  const weeklyPlanLines = pkg
    ? buildPlainEnglishWeeklyPlan(pkg).map((line) => toPublicReviewText(line, "")).filter(Boolean)
    : ["Weekly plan appears after your board finishes building."];

  const nextAction = decideRecruitingNextAction({
    sessionId: input.sessionId,
    status: input.status,
    package: pkg,
    verifications,
    verificationProgress: input.verificationProgress,
    targetStatuses: input.targetStatuses,
    targetStatusProgress: input.targetStatusProgress,
    intake,
  });

  return {
    athleteGoals,
    desiredLevel:
      desiredFromIntake !== "Not listed" ? desiredFromIntake : desiredFromBoard,
    preferredRegion:
      regionFromIntake !== "Not listed" ? regionFromIntake : regionFromBoard,
    shortlist: shortlistItems.map(mapShortlistSchool),
    proofGaps,
    weeklyPlanLines,
    nextAction: {
      ...nextAction,
      title: toPublicReviewText(nextAction.title),
      whyItMatters: toPublicReviewText(nextAction.whyItMatters),
      ctaLabel: toPublicReviewText(nextAction.ctaLabel),
    },
    familyChecklist: SUPPORT_TEAM_FAMILY_CHECKLIST,
    disclaimer: SUPPORT_TEAM_REVIEW_DISCLAIMER,
    emptyShortlistMessage:
      shortlistItems.length === 0
        ? "No College Fit Shortlist schools are ready yet. Finish building and verifying safe targets first."
        : null,
  };
}
