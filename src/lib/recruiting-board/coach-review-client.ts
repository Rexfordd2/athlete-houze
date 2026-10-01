import type { CoachTargetAction } from "./types";

export function isCoachReviewEnabledClient(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_COACH_REVIEW === "true";
}

export const COACH_TARGET_ACTION_LABELS: Record<CoachTargetAction, string> = {
  needs_review: "Mark needs review",
  do_not_use: "Mark do not use",
  safe_to_verify: "Mark safe to verify",
};
