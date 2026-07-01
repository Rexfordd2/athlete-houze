import { count, eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { autopilotActions } from "@/db/schema";
import type { AutopilotPlanOutput } from "./schemas";
import type { ActionCategory } from "./action-schemas";

export type AutopilotActionRow = typeof autopilotActions.$inferSelect;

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

export async function createActionsFromPlan(
  db: DbClient,
  athleteId: string,
  planId: string,
  plan: AutopilotPlanOutput,
  options?: { agentRunIds?: Partial<Record<string, string>>; includeRecovery?: boolean },
): Promise<AutopilotActionRow[]> {
  const [existing] = await db
    .select({ value: count() })
    .from(autopilotActions)
    .where(eq(autopilotActions.planId, planId));

  if ((existing?.value ?? 0) > 0) {
    return db
      .select()
      .from(autopilotActions)
      .where(eq(autopilotActions.planId, planId));
  }

  const planReview = plan.humanReviewRequired;
  const drafts: ActionDraft[] = [
    {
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
      category: "recruiting",
      title: `Approve/send school-fit message`,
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

  const alumniMetadata =
    plan.opportunityMission.alumniImpactUnlock != null
      ? { alumniImpactUnlock: plan.opportunityMission.alumniImpactUnlock }
      : undefined;

  if (alumniMetadata && drafts[3]) {
    drafts[3].instructions = `${drafts[3].instructions}. Alumni unlock: ${plan.opportunityMission.alumniImpactUnlock!.unlockCondition}`;
  }

  if (options?.includeRecovery ?? plan.focus.toLowerCase().includes("performance")) {
    drafts.push({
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

  const inserted: AutopilotActionRow[] = [];
  for (const draft of drafts) {
    const agentRunId = options?.agentRunIds?.[draft.category];
    const metadata =
      draft.category === "opportunity" && alumniMetadata ? alumniMetadata : {};

    const [row] = await db
      .insert(autopilotActions)
      .values({
        athleteId,
        planId,
        agentRunId: agentRunId ?? null,
        category: draft.category,
        title: draft.title,
        description: draft.description,
        whyItMatters: draft.whyItMatters,
        instructions: draft.instructions,
        expectedOutcome: draft.expectedOutcome,
        dueDate: draft.dueDate,
        status: "todo",
        priority: draft.priority,
        humanReviewRequired: draft.humanReviewRequired,
        approvalStatus: draft.approvalStatus,
        metadata,
      })
      .returning();
    if (row) inserted.push(row);
  }

  return inserted;
}
