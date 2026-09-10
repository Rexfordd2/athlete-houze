import { z } from "zod";
import {
  actionCategories,
  actionPriorities,
  actionStatuses,
} from "@/db/schema/autopilot-actions";

export const actionCategorySchema = z.enum(actionCategories);
export const actionStatusSchema = z.enum(actionStatuses);
export const actionPrioritySchema = z.enum(actionPriorities);

export const completionPayloadSchema = z.object({
  uploadedContentAssetId: z.string().uuid().optional(),
  socialPostId: z.string().uuid().optional(),
  coachOutreachId: z.string().uuid().optional(),
  campaignDeliverableId: z.string().uuid().optional(),
  notes: z.string().optional(),
  evidenceUrl: z.string().url().optional(),
  reviewerNotes: z.string().optional(),
  /** Athlete-reported duration only. Never inferred from the plan. */
  durationMinutes: z.number().int().positive().max(240).optional(),
  evidenceKind: z.enum(["self_reported", "reviewed", "planned"]).optional(),
});

export type ActionCategory = z.infer<typeof actionCategorySchema>;
export type ActionStatus = z.infer<typeof actionStatusSchema>;
export type ActionPriority = z.infer<typeof actionPrioritySchema>;
export type CompletionPayload = z.infer<typeof completionPayloadSchema>;

export const alumniImpactUnlockSchema = z.object({
  currentCredits: z.number(),
  unlockCondition: z.string(),
  status: z.enum(["locked", "in_progress", "eligible", "unlocked"]),
  potentialUses: z.array(z.string()),
});

export type AlumniImpactUnlock = z.infer<typeof alumniImpactUnlockSchema>;
