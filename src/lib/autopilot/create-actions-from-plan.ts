import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { ACTION_KEYS, autopilotActions } from "@/db/schema";
import type { AutopilotPlanOutput } from "./schemas";
import type { ActionCategory } from "./action-schemas";

export type AutopilotActionRow = typeof autopilotActions.$inferSelect;

export { ACTION_KEYS } from "@/db/schema";

export interface CreateActionsResult {
  actions: AutopilotActionRow[];
  createdCount: number;
  existingCount: number;
}

function endOfToday(): Date {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d;
}

function parseFollowUpDate(isoDate: string): Date {
  const d = new Date(isoDate);
  d.setHours(23, 59, 59, 999);
  return d;
}

function categoryNeedsReview(
  category: ActionCategory,
  planRequiresReview: boolean,
): boolean {
  if (!planRequiresReview) return false;
  return category === "recruiting" || category === "content" || category === "parent";
}

const PRESERVED_ACTION_STATUSES = new Set(["completed", "submitted"]);

function isPreservedAction(row: AutopilotActionRow): boolean {
  return (
    PRESERVED_ACTION_STATUSES.has(row.status) ||
    row.completedAt != null ||
    row.approvalStatus === "approved" ||
    row.approvalStatus === "rejected"
  );
}

export interface ActionPersistOptions {
  agentRunIds?: Partial<Record<string, string>>;
  includeRecovery?: boolean;
  trainingHumanReviewRequired?: boolean;
}

interface ActionDraft {
  actionKey: (typeof ACTION_KEYS)[keyof typeof ACTION_KEYS];
  category: ActionCategory;
  title: string;
  description: string;
  whyItMatters: string;
  instructions: string;
  expectedOutcome: string;
  dueDate: Date;
  priority: "low" | "medium" | "high" | "urgent";
  humanReviewRequired: boolean;
  approvalStatus: "draft" | "needs_review";
}

function buildActionDrafts(
  plan: AutopilotPlanOutput,
  options?: { includeRecovery?: boolean; trainingHumanReviewRequired?: boolean },
): ActionDraft[] {
  const planReview = plan.humanReviewRequired;
  const trainingNeedsReview =
    options?.trainingHumanReviewRequired ??
    plan.trainingHumanReviewRequired === true;
  const drafts: ActionDraft[] = [
    {
      actionKey: ACTION_KEYS.training,
      category: "training",
      title: plan.trainingMission.whatToTrain,
      description: plan.trainingMission.howToTrainIt,
      whyItMatters: plan.trainingMission.whyItMatters,
      instructions: trainingNeedsReview
        ? `${plan.trainingMission.howToTrainIt} Suggested drills stay with a coach until they are approved. Completing this records the planning step, not a measured workout.`
        : `${plan.trainingMission.howToTrainIt}. Connect to play style: ${plan.trainingMission.playStyleConnection}`,
      expectedOutcome: plan.trainingMission.expectedOutcome,
      dueDate: endOfToday(),
      priority: "high",
      humanReviewRequired: false,
      approvalStatus: "draft",
    },
    {
      actionKey: ACTION_KEYS.content,
      category: "content",
      title: plan.contentMission.whatToCapture,
      description: `${plan.contentMission.cameraAngle} — hook: ${plan.contentMission.hook}`,
      whyItMatters: "Proof-of-work content fuels recruiting, audience, and sponsor unlocks.",
      instructions: `Capture: ${plan.contentMission.whatToCapture}. Angle: ${plan.contentMission.cameraAngle}. Caption draft: ${plan.contentMission.caption}`,
      expectedOutcome: `Repurpose for ${plan.contentMission.repurposeUses.join(", ")}`,
      dueDate: endOfToday(),
      priority: "high",
      humanReviewRequired: categoryNeedsReview("content", planReview),
      approvalStatus: categoryNeedsReview("content", planReview) ? "needs_review" : "draft",
    },
    {
      actionKey: ACTION_KEYS.recruiting,
      category: "recruiting",
      title: "Prepare a school-fit message draft",
      description: plan.recruitingMission.messageDraft,
      whyItMatters: plan.recruitingMission.schoolFitReason,
      instructions: `Review this draft. Copying or preparing it does not send a message. Follow up by ${plan.recruitingMission.followUpDate} only after a human send.`,
      expectedOutcome: "Draft saved — not sent",
      dueDate: parseFollowUpDate(plan.recruitingMission.followUpDate),
      priority: "medium",
      humanReviewRequired: categoryNeedsReview("recruiting", planReview),
      approvalStatus: categoryNeedsReview("recruiting", planReview) ? "needs_review" : "draft",
    },
    {
      actionKey: ACTION_KEYS.fitmap,
      category: "recruiting",
      title: plan.fitMapAction?.title ?? "Open Recruiting FitMap",
      description:
        plan.fitMapAction?.whyItMatters ??
        "Review the next school-fit planning step on Recruiting FitMap.",
      whyItMatters:
        plan.fitMapAction?.whyItMatters ??
        "Recruiting FitMap next actions stay on the current board. Autopilot does not contact coaches.",
      instructions: `Open ${plan.fitMapAction?.destinationRoute ?? "/dashboard/recruiting-fitmap"}. Review the planning step. Do not send email or SMS from Autopilot.`,
      expectedOutcome: "Recruiting FitMap next planning step reviewed — no automatic contact",
      dueDate: endOfToday(),
      priority: "medium",
      humanReviewRequired: false,
      approvalStatus: "draft",
    },
    {
      actionKey: ACTION_KEYS.opportunity,
      category: "opportunity",
      title: plan.opportunityMission.nextStep,
      description: plan.opportunityMission.sponsorOrAlumniFit,
      whyItMatters: plan.opportunityMission.currentUnlockCondition,
      instructions: plan.opportunityMission.nextStep,
      expectedOutcome: plan.opportunityMission.currentUnlockCondition,
      dueDate: endOfToday(),
      priority: "medium",
      humanReviewRequired: false,
      approvalStatus: "draft",
    },
  ];

  const opportunity = drafts.find(
    (draft) => draft.actionKey === ACTION_KEYS.opportunity,
  );
  if (plan.opportunityMission.alumniImpactUnlock != null && opportunity) {
    opportunity.instructions = `${opportunity.instructions}. Alumni unlock: ${plan.opportunityMission.alumniImpactUnlock.unlockCondition}`;
  }

  if (options?.includeRecovery ?? plan.focus.toLowerCase().includes("performance")) {
    drafts.push({
      actionKey: ACTION_KEYS.recovery,
      category: "recovery",
      title: "Log recovery notes after a high-load day",
      description: "Record mobility, sleep, and how you feel. Planned time is not an observed duration.",
      whyItMatters: "Recovery notes protect the next training day. This is not medical advice.",
      instructions: "If anything hurts, stop and talk with a coach or trainer. Log only what actually happened.",
      expectedOutcome: "Recovery notes saved — duration stays unknown unless you report it",
      dueDate: endOfToday(),
      priority: "low",
      humanReviewRequired: false,
      approvalStatus: "draft",
    });
  }

  drafts.push({
    actionKey: ACTION_KEYS.parent,
    category: "parent",
    title: "Review weekly progress summary and approve sponsor-safe content",
    description: plan.parentSummary,
    whyItMatters: "Parent/operator approval keeps the athlete safe and unlocks sponsor-ready content.",
    instructions: "Review training progress, recruiting updates, and approve content marked for external use.",
    expectedOutcome: "Parent sign-off on weekly summary and content safety",
    dueDate: endOfToday(),
    priority: "medium",
    humanReviewRequired: categoryNeedsReview("parent", planReview) || true,
    approvalStatus: "needs_review",
  });

  return drafts;
}

function draftMetadata(
  draft: ActionDraft,
  plan: AutopilotPlanOutput,
  options?: ActionPersistOptions,
): Record<string, unknown> {
  const metadata: Record<string, unknown> = {};
  if (
    draft.category === "opportunity" &&
    plan.opportunityMission.alumniImpactUnlock
  ) {
    metadata.alumniImpactUnlock = plan.opportunityMission.alumniImpactUnlock;
  }
  if (draft.actionKey === ACTION_KEYS.training) {
    const trainingNeedsReview =
      options?.trainingHumanReviewRequired ??
      plan.trainingHumanReviewRequired === true;
    metadata.trainingGuidanceState = trainingNeedsReview
      ? "needs_review"
      : "suggested";
    metadata.trainingHumanReviewRequired = trainingNeedsReview;
  }
  if (draft.actionKey === ACTION_KEYS.fitmap) {
    metadata.fitMapReview = true;
    metadata.autoContact = false;
    metadata.draftOnly = true;
  }
  if (draft.actionKey === ACTION_KEYS.recruiting) {
    metadata.outreachDelivery = "draft";
  }
  return metadata;
}

function draftInsertValues(
  athleteId: string,
  planId: string,
  plan: AutopilotPlanOutput,
  draft: ActionDraft,
  options?: ActionPersistOptions,
) {
  return {
    athleteId,
    planId,
    agentRunId: options?.agentRunIds?.[draft.category] ?? null,
    actionKey: draft.actionKey,
    category: draft.category,
    title: draft.title,
    description: draft.description,
    whyItMatters: draft.whyItMatters,
    instructions: draft.instructions,
    expectedOutcome: draft.expectedOutcome,
    dueDate: draft.dueDate,
    status: "todo" as const,
    priority: draft.priority,
    humanReviewRequired: draft.humanReviewRequired,
    approvalStatus: draft.approvalStatus,
    metadata: draftMetadata(draft, plan, options),
  };
}

export async function createActionsFromPlan(
  db: DbClient,
  athleteId: string,
  planId: string,
  plan: AutopilotPlanOutput,
  options?: ActionPersistOptions,
): Promise<CreateActionsResult> {
  const drafts = buildActionDrafts(plan, options);

  const existingBefore = await db
    .select({ actionKey: autopilotActions.actionKey })
    .from(autopilotActions)
    .where(eq(autopilotActions.planId, planId));
  const existingKeys = new Set(existingBefore.map((row) => row.actionKey));

  await db
    .insert(autopilotActions)
    .values(
      drafts.map((draft) =>
        draftInsertValues(athleteId, planId, plan, draft, options),
      ),
    )
    .onConflictDoNothing({
      target: [autopilotActions.planId, autopilotActions.actionKey],
    });

  const actions = await db
    .select()
    .from(autopilotActions)
    .where(eq(autopilotActions.planId, planId));

  const createdCount = actions.filter((a) => !existingKeys.has(a.actionKey)).length;
  const existingCount = actions.length - createdCount;

  return { actions, createdCount, existingCount };
}

/**
 * Align unfinished drafts with a regenerated plan without deleting completed,
 * submitted, or reviewed rows. Neon HTTP has no interactive transaction, so
 * this is sequential insert + targeted updates only.
 */
export async function syncActionsFromPlan(
  db: DbClient,
  athleteId: string,
  planId: string,
  plan: AutopilotPlanOutput,
  options?: ActionPersistOptions,
): Promise<CreateActionsResult> {
  const drafts = buildActionDrafts(plan, options);
  const existing = await db
    .select()
    .from(autopilotActions)
    .where(eq(autopilotActions.planId, planId));
  const existingByKey = new Map(existing.map((row) => [row.actionKey, row]));

  const toInsert = drafts.filter((draft) => !existingByKey.has(draft.actionKey));
  if (toInsert.length > 0) {
    await db
      .insert(autopilotActions)
      .values(
        toInsert.map((draft) =>
          draftInsertValues(athleteId, planId, plan, draft, options),
        ),
      )
      .onConflictDoNothing({
        target: [autopilotActions.planId, autopilotActions.actionKey],
      });
  }

  for (const draft of drafts) {
    const row = existingByKey.get(draft.actionKey);
    if (!row || isPreservedAction(row)) continue;
    await db
      .update(autopilotActions)
      .set({
        title: draft.title,
        description: draft.description,
        whyItMatters: draft.whyItMatters,
        instructions: draft.instructions,
        expectedOutcome: draft.expectedOutcome,
        dueDate: draft.dueDate,
        priority: draft.priority,
        humanReviewRequired: draft.humanReviewRequired,
        approvalStatus: draft.approvalStatus,
        metadata: {
          ...(row.metadata ?? {}),
          ...draftMetadata(draft, plan, options),
        },
        updatedAt: new Date(),
      })
      .where(eq(autopilotActions.id, row.id));
  }

  const actions = await db
    .select()
    .from(autopilotActions)
    .where(eq(autopilotActions.planId, planId));
  const createdCount = actions.filter(
    (row) => !existingByKey.has(row.actionKey),
  ).length;

  return {
    actions,
    createdCount,
    existingCount: actions.length - createdCount,
  };
}

export { buildActionDrafts, isPreservedAction };
