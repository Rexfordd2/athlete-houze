import { createHash } from "node:crypto";
import type { PassportProofCardRow } from "@/db/schema/passport";

export const APPROVED_SHARE_SCOPE_VERSION = 1 as const;

export interface ApprovedShareScopeCard {
  id: string;
  proofKey: string;
  proofType: string;
  title: string;
  summary: string;
  metricLabel: string | null;
  metricValue: string | null;
  evidenceUrl: string | null;
  confidenceScore: number | null;
  contentFingerprint: string;
  updatedAt: string;
}

export interface ApprovedShareScope {
  version: typeof APPROVED_SHARE_SCOPE_VERSION;
  reviewedAt: string;
  reviewedBy: string;
  cards: ApprovedShareScopeCard[];
}

export type ProofCardShareFields = Pick<
  PassportProofCardRow,
  | "id"
  | "athleteId"
  | "passportId"
  | "proofKey"
  | "proofType"
  | "title"
  | "summary"
  | "metricLabel"
  | "metricValue"
  | "evidenceUrl"
  | "confidenceScore"
  | "visibility"
  | "approvalStatus"
  | "metadata"
  | "createdAt"
  | "updatedAt"
>;

export interface ProofCardContentInput {
  proofKey: string;
  proofType: string;
  title: string;
  summary: string;
  metricLabel: string | null;
  metricValue: string | null;
  evidenceUrl: string | null;
}

export function proofCardContentFingerprint(
  card: ProofCardContentInput,
): string {
  const payload = JSON.stringify({
    proofKey: card.proofKey,
    proofType: card.proofType,
    title: card.title,
    summary: card.summary,
    metricLabel: card.metricLabel,
    metricValue: card.metricValue,
    evidenceUrl: card.evidenceUrl,
  });
  return createHash("sha256").update(payload).digest("hex");
}

function isShareExcluded(card: Pick<ProofCardShareFields, "metadata">): boolean {
  const metadata = card.metadata ?? {};
  return metadata.excludedFromShare === true || metadata.shareExcluded === true;
}

/**
 * Cards the authorized reviewer can approve for sharing: owned, linked to
 * this Passport, not rejected, and not explicitly excluded from share.
 * Being owned by the same athlete is necessary but not sufficient.
 */
export function isReviewableProofCard(
  card: ProofCardShareFields,
  input: { athleteId: string; passportId: string },
): boolean {
  if (card.athleteId !== input.athleteId) return false;
  if (card.passportId !== input.passportId) return false;
  if (card.approvalStatus === "rejected") return false;
  if (isShareExcluded(card)) return false;
  return true;
}

export function selectReviewableProofCards(
  cards: ProofCardShareFields[],
  input: { athleteId: string; passportId: string },
): ProofCardShareFields[] {
  return cards.filter((card) => isReviewableProofCard(card, input));
}

export function toApprovedShareScopeCard(
  card: ProofCardShareFields,
): ApprovedShareScopeCard {
  return {
    id: card.id,
    proofKey: card.proofKey,
    proofType: card.proofType,
    title: card.title,
    summary: card.summary,
    metricLabel: card.metricLabel,
    metricValue: card.metricValue,
    evidenceUrl: card.evidenceUrl,
    confidenceScore: card.confidenceScore,
    contentFingerprint: proofCardContentFingerprint(card),
    updatedAt:
      card.updatedAt instanceof Date
        ? card.updatedAt.toISOString()
        : new Date(card.updatedAt).toISOString(),
  };
}

export function buildApprovedShareScope(
  cards: ProofCardShareFields[],
  input: { athleteId: string; passportId: string; reviewedBy: string; reviewedAt?: Date },
): ApprovedShareScope {
  const reviewedAt = input.reviewedAt ?? new Date();
  return {
    version: APPROVED_SHARE_SCOPE_VERSION,
    reviewedAt: reviewedAt.toISOString(),
    reviewedBy: input.reviewedBy,
    cards: selectReviewableProofCards(cards, input).map(toApprovedShareScopeCard),
  };
}

function isScopeCard(value: unknown): value is ApprovedShareScopeCard {
  if (!value || typeof value !== "object") return false;
  const card = value as Record<string, unknown>;
  return (
    typeof card.id === "string" &&
    typeof card.proofKey === "string" &&
    typeof card.proofType === "string" &&
    typeof card.title === "string" &&
    typeof card.summary === "string" &&
    typeof card.contentFingerprint === "string" &&
    typeof card.updatedAt === "string"
  );
}

export function parseApprovedShareScope(
  metadata: Record<string, unknown> | null | undefined,
): ApprovedShareScope | null {
  const raw = metadata?.approvedShareScope;
  if (!raw || typeof raw !== "object") return null;
  const scope = raw as Record<string, unknown>;
  if (scope.version !== APPROVED_SHARE_SCOPE_VERSION) return null;
  if (typeof scope.reviewedAt !== "string" || typeof scope.reviewedBy !== "string") {
    return null;
  }
  if (!Array.isArray(scope.cards) || !scope.cards.every(isScopeCard)) return null;
  return {
    version: APPROVED_SHARE_SCOPE_VERSION,
    reviewedAt: scope.reviewedAt,
    reviewedBy: scope.reviewedBy,
    cards: scope.cards,
  };
}

export function shareScopeIsStale(
  cards: ProofCardShareFields[],
  input: { athleteId: string; passportId: string },
  scope: ApprovedShareScope | null,
): boolean {
  if (!scope) return false;
  const current = selectReviewableProofCards(cards, input).map(toApprovedShareScopeCard);
  if (current.length !== scope.cards.length) return true;
  const byId = new Map(scope.cards.map((card) => [card.id, card]));
  for (const card of current) {
    const approved = byId.get(card.id);
    if (!approved) return true;
    if (approved.contentFingerprint !== card.contentFingerprint) return true;
  }
  return false;
}

/**
 * Live cards that may be promoted to shareable at publish (or on re-review of
 * an already published Passport). Fingerprint must still match the approved
 * snapshot so a post-approval edit cannot ride along.
 */
export function listProofCardsToPromote(
  cards: ProofCardShareFields[],
  input: { athleteId: string; passportId: string },
  scope: ApprovedShareScope | null,
): ProofCardShareFields[] {
  if (!scope) return [];
  const approvedById = new Map(scope.cards.map((card) => [card.id, card]));
  return selectReviewableProofCards(cards, input).filter((card) => {
    const approved = approvedById.get(card.id);
    if (!approved) return false;
    return proofCardContentFingerprint(card) === approved.contentFingerprint;
  });
}

export const SHARE_SAFE_VISIBILITIES = ["private_share", "public_demo"] as const;

export const SHARE_REVIEW_REQUIRED_MESSAGE =
  "Review required before sharing" as const;

export function isShareSafeVisibility(
  visibility: string,
): visibility is (typeof SHARE_SAFE_VISIBILITIES)[number] {
  return (SHARE_SAFE_VISIBILITIES as readonly string[]).includes(visibility);
}

export function shareReviewRequired(
  metadata: Record<string, unknown> | null | undefined,
): boolean {
  return parseApprovedShareScope(metadata) == null;
}

export type PassportShareUsabilityReason =
  | "ok"
  | "not_published"
  | "review_required"
  | "rejected"
  | "archived"
  | "visibility";

/**
 * UI, share-link creation, token resolution, and Studio must use the same
 * gate. A missing or unparsable review scope never authorizes coach-visible
 * proof, even when live rows are approved/shareable from an earlier release.
 */
export function isPassportShareUsable(passport: {
  status: string;
  visibility: string;
  approvalStatus: string;
  metadata?: Record<string, unknown> | null;
}): { usable: boolean; reason: PassportShareUsabilityReason } {
  if (passport.status === "archived") {
    return { usable: false, reason: "archived" };
  }
  if (passport.approvalStatus === "rejected") {
    return { usable: false, reason: "rejected" };
  }
  if (passport.status !== "published") {
    return { usable: false, reason: "not_published" };
  }
  if (
    passport.visibility !== "private_share" &&
    passport.visibility !== "public_demo"
  ) {
    return { usable: false, reason: "visibility" };
  }
  if (shareReviewRequired(passport.metadata)) {
    return { usable: false, reason: "review_required" };
  }
  return { usable: true, reason: "ok" };
}

function currentlyShareAuthorized(
  card: ProofCardShareFields,
): boolean {
  if (card.approvalStatus === "rejected") return false;
  if (card.passportId == null) return false;
  if (!isShareSafeVisibility(card.visibility)) return false;
  if (isShareExcluded(card)) return false;
  return card.approvalStatus === "approved";
}

/**
 * Coach-facing proof requires an explicit authorized review snapshot.
 * Missing, malformed, or unsupported scopes authorize nothing — live
 * approvalStatus, share-safe visibility, or a score cannot reconstruct
 * approval. Withdrawn permission (rejected, private, excluded, unlinked,
 * or removed) drops the card even if it remains in an old snapshot.
 * Remaining cards serve the reviewed field values, including confidence.
 */
export function proofCardsForPublicShare(
  liveCards: ProofCardShareFields[],
  scope: ApprovedShareScope | null,
): ProofCardShareFields[] {
  if (!scope) return [];

  const shareableLive = liveCards.filter(currentlyShareAuthorized);
  const liveById = new Map(shareableLive.map((card) => [card.id, card]));
  const result: ProofCardShareFields[] = [];

  for (const approved of scope.cards) {
    const live = liveById.get(approved.id);
    if (!live) continue;
    result.push({
      ...live,
      title: approved.title,
      summary: approved.summary,
      metricLabel: approved.metricLabel,
      metricValue: approved.metricValue,
      evidenceUrl: approved.evidenceUrl,
      confidenceScore: approved.confidenceScore,
      proofKey: approved.proofKey,
      proofType: approved.proofType as ProofCardShareFields["proofType"],
    });
  }

  return result;
}

export function proofCardShareState(
  card: ProofCardShareFields,
  input: { athleteId: string; passportId: string },
  scope: ApprovedShareScope | null,
): "approved-share" | "rejected" | "excluded" | "pending" {
  if (card.approvalStatus === "rejected") return "rejected";
  if (!isReviewableProofCard(card, input)) return "excluded";
  if (!scope) return "pending";
  const approved = scope.cards.find((entry) => entry.id === card.id);
  if (!approved) return "pending";
  if (approved.contentFingerprint !== proofCardContentFingerprint(card)) {
    return "pending";
  }
  return "approved-share";
}
