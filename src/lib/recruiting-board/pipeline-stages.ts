/**
 * Athlete-facing CRM pipeline lanes — display mapping over TargetWorkflowStatus.
 * Does not change engine persistence enums.
 */

import type { TargetStatusMap, TargetWorkflowStatus } from "./types";
import { getDefaultTargetStatus } from "./target-status";
import type { RecruitingTarget } from "./types";

export const ATHLETE_PIPELINE_STAGES = [
  "researching",
  "build_first",
  "ready_to_contact",
  "contacted",
  "replied",
  "camp_or_visit",
  "strong_interest",
  "closed_or_not_a_fit",
] as const;

export type AthletePipelineStage = (typeof ATHLETE_PIPELINE_STAGES)[number];

export const ATHLETE_PIPELINE_STAGE_LABELS: Record<AthletePipelineStage, string> = {
  researching: "Researching",
  build_first: "Build First",
  ready_to_contact: "Ready to Contact",
  contacted: "Contacted",
  replied: "Replied",
  camp_or_visit: "Camp or Visit",
  strong_interest: "Strong Interest",
  closed_or_not_a_fit: "Closed or Not a Fit",
};

/** Optional manual outcome tags stored client-side / in notes context. */
export type PipelineOutcomeTag = "camp_or_visit" | "strong_interest" | null;

export function mapWorkflowStatusToPipelineStage(
  status: TargetWorkflowStatus,
  options?: {
    hasProofGaps?: boolean;
    outcomeTag?: PipelineOutcomeTag;
  },
): AthletePipelineStage {
  if (options?.outcomeTag === "camp_or_visit") return "camp_or_visit";
  if (options?.outcomeTag === "strong_interest") return "strong_interest";

  switch (status) {
    case "new":
    case "needs_review":
      return options?.hasProofGaps ? "build_first" : "researching";
    case "source_verified":
    case "draft_ready":
      return "ready_to_contact";
    case "contacted_manually":
      return "contacted";
    case "follow_up_needed":
      // Honest label: awaiting follow-up, not confirmed strong interest
      return "strong_interest";
    case "replied":
      return "replied";
    case "not_a_fit":
    case "do_not_use":
      return "closed_or_not_a_fit";
    default:
      return "researching";
  }
}

export interface PipelineLaneCount {
  stage: AthletePipelineStage;
  label: string;
  count: number;
}

export interface SchoolPipelineSummary {
  total: number;
  lanes: PipelineLaneCount[];
  /** Plain-language note when Camp/Visit or Strong Interest are sparse */
  honestyNote: string;
}

export function buildSchoolPipelineSummary(input: {
  targets: RecruitingTarget[];
  statuses: TargetStatusMap;
  hasProofGaps?: boolean;
  outcomeTags?: Record<string, PipelineOutcomeTag>;
}): SchoolPipelineSummary {
  const counts = Object.fromEntries(
    ATHLETE_PIPELINE_STAGES.map((s) => [s, 0]),
  ) as Record<AthletePipelineStage, number>;

  for (const target of input.targets) {
    const status =
      input.statuses[target.id]?.status ?? getDefaultTargetStatus(target);
    const stage = mapWorkflowStatusToPipelineStage(status, {
      hasProofGaps: input.hasProofGaps,
      outcomeTag: input.outcomeTags?.[target.id] ?? null,
    });
    counts[stage] += 1;
  }

  const lanes: PipelineLaneCount[] = ATHLETE_PIPELINE_STAGES.map((stage) => ({
    stage,
    label: ATHLETE_PIPELINE_STAGE_LABELS[stage],
    count: counts[stage],
  }));

  return {
    total: input.targets.length,
    lanes,
    honestyNote:
      "Camp or Visit and Strong Interest fill when you log those outcomes. Follow-up needed maps to Strong Interest as a working label — confirm interest before treating it as committed recruiting interest.",
  };
}
