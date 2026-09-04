import { FitMapResearchValidationError, requireReviewer } from "./provenance";
import type { FitMapResearchStore } from "./store.types";
import {
  isFitMapResearchReviewStatus,
  type FitMapQueueStatus,
  type FitMapResearchFactRecord,
  type FitMapResearchReviewStatus,
  type FitMapVerificationQueueRecord,
} from "./types";

export const FITMAP_RESEARCH_REVIEW_ACTIONS = [
  "approve",
  "correct",
  "stale",
  "reject",
] as const;

export type FitMapResearchReviewAction =
  (typeof FITMAP_RESEARCH_REVIEW_ACTIONS)[number];

const ACTION_TO_STATUS: Record<
  FitMapResearchReviewAction,
  FitMapResearchReviewStatus
> = {
  approve: "approved",
  correct: "corrected",
  stale: "stale",
  reject: "rejected",
};

export function parseFitMapResearchReviewAction(
  value: unknown,
): FitMapResearchReviewAction {
  if (
    typeof value === "string" &&
    (FITMAP_RESEARCH_REVIEW_ACTIONS as readonly string[]).includes(value)
  ) {
    return value as FitMapResearchReviewAction;
  }
  throw new FitMapResearchValidationError("Unknown review action.");
}

export async function reviewFitMapResearchFact(
  store: FitMapResearchStore,
  input: {
    factId: string;
    action: FitMapResearchReviewAction;
    factValue?: unknown;
    reviewerLabel?: string | null;
  },
): Promise<FitMapResearchFactRecord> {
  requireReviewer(input.reviewerLabel);
  if (input.action === "correct" && input.factValue === undefined) {
    throw new FitMapResearchValidationError("Corrected facts need a replacement value.");
  }
  const status = ACTION_TO_STATUS[input.action];
  if (!isFitMapResearchReviewStatus(status)) {
    throw new FitMapResearchValidationError("Unknown review status.");
  }
  const updated = await store.updateFactReview({
    factId: input.factId,
    reviewStatus: status,
    factValue: input.action === "correct" ? input.factValue : undefined,
  });
  if (!updated) {
    throw new FitMapResearchValidationError("Fact was not found.");
  }
  return updated;
}

export async function reviewFitMapResearchQueue(
  store: FitMapResearchStore,
  input: { queueId: string; status: FitMapQueueStatus },
): Promise<FitMapVerificationQueueRecord> {
  const updated = await store.updateQueueStatus(input);
  if (!updated) {
    throw new FitMapResearchValidationError("Queue item was not found.");
  }
  return updated;
}
