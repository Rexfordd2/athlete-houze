import type { AthletePassportRow, PassportProofCardRow } from "@/db/schema/passport";
import {
  parseApprovedShareScope,
  shareReviewRequired,
  shareScopeIsStale,
  type ProofCardShareFields,
} from "./approved-share-scope";
import { DEFAULT_PUBLISH_READINESS_THRESHOLD } from "./types";
import type { ReadinessBreakdown } from "./types";

export const PUBLICATION_ELIGIBILITY_CODES = [
  "below_threshold",
  "approval_required",
  "rejected",
  "no_owned_proof_cards",
  "stale_revision",
  "already_published",
] as const;

export type PublicationEligibilityCode =
  (typeof PUBLICATION_ELIGIBILITY_CODES)[number];

export type PublicationBlockerKind = "mandatory" | "optional";

export interface PublicationBlocker {
  code: string;
  kind: PublicationBlockerKind;
  message: string;
  href?: string;
}

export interface PublicationNextAction {
  label: string;
  href: string;
}

export interface PublicationEligibility {
  eligible: boolean;
  reasonCode: PublicationEligibilityCode | null;
  currentScore: number;
  storedScore: number | null;
  threshold: number;
  approved: boolean;
  reviewStatus: string;
  publicationStatus: string;
  ownedProofCardCount: number;
  approvedShareCardCount: number;
  shareScopeStale: boolean;
  shareReviewRequired: boolean;
  blockers: PublicationBlocker[];
  suggestions: PublicationBlocker[];
  nextAction: PublicationNextAction | null;
  scoreStale: boolean;
  passportUpdatedAt: string | null;
}

export interface EvaluatePublicationEligibilityInput {
  passport: Pick<
    AthletePassportRow,
    | "id"
    | "athleteId"
    | "status"
    | "approvalStatus"
    | "humanReviewRequired"
    | "readinessScore"
    | "updatedAt"
    | "metadata"
  > | null;
  readiness: ReadinessBreakdown | null;
  ownedProofCards: Array<
    Pick<PassportProofCardRow, "id" | "athleteId"> &
      Partial<ProofCardShareFields>
  >;
  expectedUpdatedAt?: Date | string | null;
  athleteId: string;
}

const THRESHOLD = DEFAULT_PUBLISH_READINESS_THRESHOLD;

export class PassportPublicationEligibilityError extends Error {
  readonly name = "PassportPublicationEligibilityError";
  readonly code: PublicationEligibilityCode;
  readonly httpStatus: 409 | 422;
  readonly eligibility: PublicationEligibility;

  constructor(eligibility: PublicationEligibility) {
    const code = eligibility.reasonCode ?? "below_threshold";
    super(publicMessageForCode(code, eligibility));
    this.code = code;
    this.httpStatus = code === "stale_revision" || code === "already_published" ? 409 : 422;
    this.eligibility = eligibility;
  }
}

export function isPassportPublicationEligibilityError(
  error: unknown,
): error is PassportPublicationEligibilityError {
  return (
    error instanceof PassportPublicationEligibilityError ||
    (error instanceof Error && error.name === "PassportPublicationEligibilityError")
  );
}

export function publicMessageForCode(
  code: PublicationEligibilityCode,
  eligibility: PublicationEligibility,
): string {
  switch (code) {
    case "below_threshold":
      return `Passport completeness is ${eligibility.currentScore}/100. Publishing needs ${eligibility.threshold}. This score measures saved evidence on this Passport, not athletic worth or offer chances.`;
    case "approval_required":
      return "A reviewer must approve this Passport before it can be published.";
    case "rejected":
      return "This Passport was returned for changes and cannot be published until it is revised and approved.";
    case "no_owned_proof_cards":
      return "This athlete needs owned proof cards on this Passport before it can be published.";
    case "stale_revision":
      return "This Passport changed after the page loaded. Reload and try again.";
    case "already_published":
      return "This Passport is already published.";
  }
}

function parseTimestamp(value: Date | string | null | undefined): number | null {
  if (!value) return null;
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

function missingHref(item: string): string | undefined {
  const lower = item.toLowerCase();
  if (lower.includes("recruiting target")) return "/dashboard/recruiting-board";
  if (lower.includes("content") || lower.includes("film") || lower.includes("asset")) {
    return "/dashboard/athlete-graph?tab=evidence";
  }
  if (lower.includes("weekly review") || lower.includes("autopilot") || lower.includes("completed action")) {
    return "/dashboard/autopilot";
  }
  if (
    lower.includes("profile") ||
    lower.includes("brand") ||
    lower.includes("performance") ||
    lower.includes("assessment") ||
    lower.includes("graph")
  ) {
    return "/dashboard/athlete-graph?tab=profile";
  }
  return "/dashboard/athlete-graph?tab=profile";
}

function isMandatoryMissingItem(item: string): boolean {
  const lower = item.toLowerCase();
  return (
    lower.includes("recruiting target") ||
    lower.includes("content") ||
    lower.includes("weekly review") ||
    lower.includes("graph snapshot") ||
    lower.includes("brand profile")
  );
}

export function evaluatePublicationEligibility(
  input: EvaluatePublicationEligibilityInput,
): PublicationEligibility {
  const threshold = THRESHOLD;
  const readiness = input.readiness;
  const currentScore = readiness?.overallScore ?? 0;
  const passport = input.passport;
  const storedScore = passport?.readinessScore ?? null;
  const ownedProofCards = input.ownedProofCards.filter(
    (card) => card.athleteId === input.athleteId,
  );
  const reviewStatus = passport?.approvalStatus ?? "none";
  const publicationStatus = passport?.status ?? "none";
  const approved = reviewStatus === "approved";
  const scoreStale =
    storedScore != null && readiness != null && storedScore !== currentScore;
  const approvedShareScope = parseApprovedShareScope(passport?.metadata);
  const reviewRequired =
    passport != null && shareReviewRequired(passport.metadata);
  const shareScopeStale =
    Boolean(passport?.metadata?.reviewScopeStale) ||
    (passport != null &&
      shareScopeIsStale(
        ownedProofCards as ProofCardShareFields[],
        { athleteId: input.athleteId, passportId: passport.id },
        approvedShareScope,
      ));
  const approvedShareCardCount = approvedShareScope?.cards.length ?? 0;

  const blockers: PublicationBlocker[] = [];
  const suggestions: PublicationBlocker[] = [];

  if (readiness) {
    for (const item of readiness.missingItems) {
      const blocker: PublicationBlocker = {
        code: item,
        kind: isMandatoryMissingItem(item) ? "mandatory" : "optional",
        message: item,
        href: missingHref(item),
      };
      // Combined threshold is the policy. Individual missing signals help
      // recovery; only the overall score is a publication gate.
      suggestions.push({ ...blocker, kind: "optional" });
    }
  }

  let reasonCode: PublicationEligibilityCode | null = null;

  if (!passport) {
    reasonCode = "below_threshold";
    blockers.push({
      code: "no_passport",
      kind: "mandatory",
      message: "Create a Passport draft from your saved records first.",
      href: "/dashboard/passport?tab=edit",
    });
  } else if (publicationStatus === "published") {
    reasonCode = "already_published";
  } else if (reviewStatus === "rejected") {
    reasonCode = "rejected";
    blockers.push({
      code: "rejected",
      kind: "mandatory",
      message: "Revise the draft and submit it for review again.",
      href: "/dashboard/passport?tab=edit",
    });
  } else if (passport.humanReviewRequired && !approved) {
    reasonCode = "approval_required";
    blockers.push({
      code: "approval_required",
      kind: "mandatory",
      message: "Ask a parent or authorized reviewer to approve this Passport.",
      href: "/dashboard/passport?tab=sharing",
    });
  } else if (ownedProofCards.length === 0) {
    reasonCode = "no_owned_proof_cards";
    blockers.push({
      code: "no_owned_proof_cards",
      kind: "mandatory",
      message: "Build proof cards from this athlete's own records.",
      href: "/dashboard/passport?tab=edit",
    });
  } else if (currentScore < threshold) {
    reasonCode = "below_threshold";
    blockers.push({
      code: "below_threshold",
      kind: "mandatory",
      message: `Saved completeness is ${currentScore}. Publishing needs ${threshold}. Add the remaining evidence — this is not a judgment of athletic ability.`,
      href: readiness?.missingItems[0]
        ? missingHref(readiness.missingItems[0])
        : "/dashboard/athlete-graph?tab=profile",
    });
  }

  const expectedMs = parseTimestamp(input.expectedUpdatedAt);
  const actualMs = parseTimestamp(passport?.updatedAt ?? null);
  if (
    expectedMs != null &&
    actualMs != null &&
    expectedMs !== actualMs &&
    publicationStatus !== "published"
  ) {
    reasonCode = "stale_revision";
    blockers.unshift({
      code: "stale_revision",
      kind: "mandatory",
      message: "This Passport changed after the page loaded. Reload to use the current version.",
      href: "/dashboard/passport?tab=sharing",
    });
  }

  const nextAction = blockers[0]
    ? {
        label: blockers[0].message,
        href: blockers[0].href ?? "/dashboard/passport",
      }
    : suggestions[0]
      ? {
          label: suggestions[0].message,
          href: suggestions[0].href ?? "/dashboard/athlete-graph?tab=profile",
        }
      : null;

  return {
    eligible: reasonCode === null,
    reasonCode,
    currentScore,
    storedScore,
    threshold,
    approved,
    reviewStatus,
    publicationStatus,
    ownedProofCardCount: ownedProofCards.length,
    approvedShareCardCount,
    shareScopeStale,
    shareReviewRequired: reviewRequired,
    blockers,
    suggestions,
    nextAction,
    scoreStale,
    passportUpdatedAt: passport?.updatedAt?.toISOString() ?? null,
  };
}
