import { z } from "zod";
import type { ApprovalStatus } from "@/lib/athlete-graph/types";

export const humanReviewSchema = z.object({
  humanReviewRequired: z.boolean(),
  reviewReason: z.string().optional(),
  reviewedAt: z.string().optional(),
  reviewedBy: z.string().optional(),
  approvalStatus: z.enum(["draft", "needs_review", "approved", "rejected"]),
});

export const trainingMissionSchema = z.object({
  whatToTrain: z.string(),
  whyItMatters: z.string(),
  howToTrainIt: z.string(),
  playStyleConnection: z.string(),
  expectedOutcome: z.string(),
});

export const contentMissionSchema = z.object({
  whatToCapture: z.string(),
  cameraAngle: z.string(),
  hook: z.string(),
  caption: z.string(),
  repurposeUses: z.array(z.string()),
});

export const recruitingMissionSchema = z.object({
  schoolFitReason: z.string(),
  messageDraft: z.string(),
  followUpDate: z.string(),
});

export const opportunityMissionSchema = z.object({
  currentUnlockCondition: z.string(),
  sponsorOrAlumniFit: z.string(),
  nextStep: z.string(),
  alumniImpactUnlock: z
    .object({
      currentCredits: z.number(),
      unlockCondition: z.string(),
      status: z.enum(["locked", "in_progress", "eligible", "unlocked"]),
      potentialUses: z.array(z.string()),
    })
    .optional(),
});

export const fitMapAutopilotActionSchema = z.object({
  title: z.string(),
  whyItMatters: z.string(),
  destinationRoute: z.string(),
  ctaLabel: z.string(),
  actionKey: z.literal("recruiting-fitmap-review"),
  draftOnly: z.literal(true),
  autoContact: z.literal(false),
});

export const autopilotPlanOutputSchema = z.object({
  focus: z.string(),
  trainingMission: trainingMissionSchema,
  contentMission: contentMissionSchema,
  recruitingMission: recruitingMissionSchema,
  opportunityMission: opportunityMissionSchema,
  parentSummary: z.string(),
  generatedAt: z.string(),
  confidenceScore: z.number(),
  humanReviewRequired: z.boolean(),
  reviewReason: z.string().optional(),
  reviewedAt: z.string().optional(),
  reviewedBy: z.string().optional(),
  approvalStatus: z.enum(["draft", "needs_review", "approved", "rejected"]),
  fitMapAction: fitMapAutopilotActionSchema.optional(),
  /** True when training guidance still needs a coach before it is a workout. */
  trainingHumanReviewRequired: z.boolean().optional(),
});

export type AutopilotPlanOutput = z.infer<typeof autopilotPlanOutputSchema>;
export type TrainingMission = z.infer<typeof trainingMissionSchema>;
export type ContentMission = z.infer<typeof contentMissionSchema>;
export type RecruitingMission = z.infer<typeof recruitingMissionSchema>;
export type OpportunityMission = z.infer<typeof opportunityMissionSchema>;
export type HumanReviewMeta = z.infer<typeof humanReviewSchema> & {
  approvalStatus: ApprovalStatus;
};

export const weeklyReportOutputSchema = z.object({
  trainingSummary: z.string(),
  recruitingSummary: z.string(),
  contentSummary: z.string(),
  safetyNote: z.string(),
  talkingPoints: z.array(z.string()),
  generatedAt: z.string(),
  humanReviewRequired: z.boolean().default(false),
  approvalStatus: z
    .enum(["draft", "needs_review", "approved", "rejected"])
    .default("draft"),
});

export type WeeklyReportOutput = z.infer<typeof weeklyReportOutputSchema>;
