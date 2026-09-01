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
  options?: { includeRecovery?: boolean },
): ActionDraft[] {
  const planReview = plan.humanReviewRequired;
  const drafts: ActionDraft[] = [
    {
      actionKey: ACTION_KEYS.training,
      category: "training",
      title: plan.trainingMission.whatToTrain,
      description: plan.trainingMission.howToTrainIt,
      whyItMatters: plan.trainingMission.whyItMatters,
      instructions: `${plan.trainingMission.howToTrainIt}. Connect to play style: ${plan.trainingMission.playStyleConnection}`,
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
      title: "Approve/send school-fit message",
      description: plan.recruitingMission.messageDraft,
      whyItMatters: plan.recruitingMission.schoolFitReason,
      instructions: `Review draft message and send to target coach. Follow up by ${plan.recruitingMission.followUpDate}.`,
      expectedOutcome: "Coach outreach logged and follow-up scheduled",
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

  if (plan.opportunityMission.alumniImpactUnlock != null && drafts[3]) {
    drafts[3].instructions = `${drafts[3].instructions}. Alumni unlock: ${plan.opportunityMission.alumniImpactUnlock.unlockCondition}`;
  }

  if (options?.includeRecovery ?? plan.focus.toLowerCase().includes("performance")) {
    drafts.push({
      actionKey: ACTION_KEYS.recovery,
      category: "recovery",
      title: "Log recovery session — mobility + hydration reset",
      description: "15-minute mobility flow and hydration check after high-load training day.",
      whyItMatters: "Recovery consistency protects performance momentum and reduces injury risk.",
      instructions: "Complete mobility circuit, log session notes, and confirm sleep target for tonight.",
      expectedOutcome: "Recovery logged — performance momentum protected",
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

export async function createActionsFromPlan(
  db: DbClient,
  athleteId: string,
  planId: string,
  plan: AutopilotPlanOutput,
  options?: { agentRunIds?: Partial<Record<string, string>>; includeRecovery?: boolean },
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
      drafts.map((draft) => {
        const agentRunId = options?.agentRunIds?.[draft.category];
        const metadata =
          draft.category === "opportunity" && plan.opportunityMission.alumniImpactUnlock
            ? { alumniImpactUnlock: plan.opportunityMission.alumniImpactUnlock }
            : {};

        return {
          athleteId,
          planId,
          agentRunId: agentRunId ?? null,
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
          metadata,
        };
      }),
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

export { buildActionDrafts };
