export const REVIEW_ENTITY_TYPES = [
  "autopilot_action",
  "agent_run",
  "autopilot_plan",
  "campaign_deliverable",
  "athlete_passport",
] as const;

export type ReviewEntityType = (typeof REVIEW_ENTITY_TYPES)[number];

export const REVIEW_EVENT_TYPES = [
  "submitted",
  "approved",
  "rejected",
  "changes_requested",
  "auto_flagged",
] as const;

export type ReviewEventType = (typeof REVIEW_EVENT_TYPES)[number];

export type ReviewerRole =
  | "athlete"
  | "parent"
  | "operator"
  | "coach"
  | "admin"
  | "system";

export interface Reviewer {
  id?: string;
  label: string;
  role: ReviewerRole;
}

export const DEFAULT_DEMO_REVIEWER: Reviewer = {
  label: "Demo Operator",
  role: "operator",
};

export interface ReviewQueueItem {
  id: string;
  type: ReviewEntityType;
  title: string;
  summary: string;
  approvalStatus: string;
  humanReviewRequired: boolean;
  createdAt: Date;
  category?: string;
}
