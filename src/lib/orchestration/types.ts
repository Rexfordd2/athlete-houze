import { z } from "zod";
import type { athletes } from "@/db/schema";
import type { orchestrationRuns, weeklyAutopilotReviews, notificationDrafts } from "@/db/schema";
import type { AutopilotPlanOutput } from "@/lib/autopilot/schemas";
import type {
  AthleteGraphContext,
  MomentumScores,
} from "@/lib/athlete-graph/types";
import type { AgentId } from "@/lib/agents/types";
import type { ReviewQueueItem } from "@/lib/reviews/types";
import type { AlumniImpactEligibility } from "@/lib/alumni/check-alumni-impact-eligibility";
import type { AutopilotActionRow } from "@/lib/autopilot/create-actions-from-plan";

export const ORCHESTRATION_ACTION_KEYS = {
  trainingFocus: "gm-training-focus",
  contentProof: "gm-content-proof",
  recruitingTouchpoint: "gm-recruiting-touchpoint",
  opportunityUnlock: "gm-opportunity-unlock",
  parentReview: "gm-parent-review",
  recoveryPriority: "gm-recovery-priority",
} as const;

export type OrchestrationRunType = "daily" | "weekly" | "manual" | "event_triggered";

export type MissingDataFlag =
  | "no_recent_performance_assessment"
  | "no_recent_content_asset"
  | "no_recruiting_targets"
  | "no_sponsor_readiness_data"
  | "no_recent_recovery_log"
  | "no_completed_actions_this_week";

export interface OrchestrationContext {
  athlete: typeof athletes.$inferSelect;
  athleteGraph: AthleteGraphContext;
  latestGraphSnapshot: { id: string; createdAt: Date } | null;
  momentumScores: MomentumScores;
  scoreDeltas: Record<string, number>;
  todayPlan: AutopilotPlanOutput | null;
  currentActions: AutopilotActionRow[];
  completedActions: AutopilotActionRow[];
  reviewQueue: ReviewQueueItem[];
  recentAgentRuns: Array<{
    id: string;
    agentId: string;
    createdAt: Date;
    approvalStatus: string;
  }>;
  recentOrchestrationRuns: Array<typeof orchestrationRuns.$inferSelect>;
  recentWeeklyReview: typeof weeklyAutopilotReviews.$inferSelect | null;
  alumniImpactStatus: AlumniImpactEligibility;
  riskFlags: string[];
  missingDataFlags: MissingDataFlag[];
}

export interface SpecialistAgentSelection {
  agentId: AgentId;
  reason: string;
  priority: number;
  expectedOutput: string;
}

export const recommendedActionSchema = z.object({
  actionKey: z.string(),
  category: z.enum([
    "training",
    "content",
    "recruiting",
    "opportunity",
    "recovery",
    "parent",
    "admin",
  ]),
  priority: z.enum(["low", "medium", "high", "urgent"]),
  title: z.string(),
  description: z.string(),
  sourceAgentId: z.string(),
  reason: z.string(),
  humanReviewRequired: z.boolean(),
  approvalStatus: z.enum(["draft", "needs_review", "approved", "rejected"]),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type RecommendedAction = z.infer<typeof recommendedActionSchema>;

export const houzeGmOutputSchema = z.object({
  headline: z.string(),
  executiveSummary: z.string(),
  topPriorities: z.array(z.string()),
  selectedSpecialists: z.array(
    z.object({
      agentId: z.string(),
      reason: z.string(),
    }),
  ),
  recommendedActions: z.array(recommendedActionSchema),
  risks: z.array(z.string()),
  wins: z.array(z.string()),
  parentSummary: z.string(),
  operatorNotes: z.string(),
  opportunityUnlocks: z.array(z.string()),
  humanReviewRequired: z.boolean(),
});

export type HouzeGmOutput = z.infer<typeof houzeGmOutputSchema>;

export const weeklyReviewOutputSchema = z.object({
  headline: z.string(),
  summary: z.string(),
  performanceSummary: z.record(z.string(), z.unknown()),
  contentSummary: z.record(z.string(), z.unknown()),
  recruitingSummary: z.record(z.string(), z.unknown()),
  opportunitySummary: z.record(z.string(), z.unknown()),
  parentSummary: z.string(),
  operatorNotes: z.string(),
  wins: z.array(z.string()),
  risks: z.array(z.string()),
  nextWeekPriorities: z.array(z.string()),
  recommendedActions: z.array(recommendedActionSchema),
  humanReviewRequired: z.boolean(),
});

export type WeeklyReviewOutput = z.infer<typeof weeklyReviewOutputSchema>;

export interface RunHouzeGmOrchestrationOptions {
  athleteId: string;
  runType: OrchestrationRunType;
  triggerSource?: string;
  forceFullRun?: boolean;
  createActions?: boolean;
  createWeeklyReview?: boolean;
  createNotificationDrafts?: boolean;
}

export interface RunHouzeGmOrchestrationResult {
  runId: string;
  status: "completed" | "failed" | "needs_review";
  gmOutput: HouzeGmOutput;
  createdActionIds: string[];
  weeklyReviewId?: string;
  notificationDraftIds: string[];
  errorMessage?: string;
}

export type OrchestrationRunRow = typeof orchestrationRuns.$inferSelect;
export type WeeklyAutopilotReviewRow = typeof weeklyAutopilotReviews.$inferSelect;
export type NotificationDraftRow = typeof notificationDrafts.$inferSelect;

export interface LatestOrchestrationBundle {
  latestRun: OrchestrationRunRow | null;
  weeklyReview: WeeklyAutopilotReviewRow | null;
  notificationDrafts: NotificationDraftRow[];
}
