export {
  createReviewEvent,
  type CreateReviewEventInput,
} from "@/lib/reviews/create-review-event";
export type {
  ReviewEntityType,
  ReviewEventType,
} from "@/lib/reviews/types";

/** @deprecated Use createReviewEvent from @/lib/reviews */
export { createReviewEvent as recordReviewEvent } from "@/lib/reviews/create-review-event";

/** @deprecated Use ReviewEntityType from @/lib/reviews */
export type { ReviewEntityType as ReviewEntityTypeLegacy } from "@/lib/reviews/types";
