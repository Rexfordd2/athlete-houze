/**
 * Isolated P3 QA parent-review fixture.
 *
 * This saves a synthetic plan and asks the existing action builder to create
 * its parent-review task. It does not call plan generation, and it writes only
 * when the connection is the verified P3 QA database.
 */
import { and, eq, inArray } from "drizzle-orm";
import { db } from "../../src/db/client";
import { autopilotActions, autopilotPlans } from "../../src/db/schema";
import { createActionsFromPlan } from "../../src/lib/autopilot/create-actions-from-plan";
import { autopilotPlanOutputSchema } from "../../src/lib/autopilot/schemas";
import {
  P3_QA_NON_PRODUCTION_ASSERTION,
  p3QaDatabaseUrlFailure,
} from "../../src/lib/ops/p3-qa-upgrade";
import { loadClerkTestingEnv } from "./clerk-testing-env";

const FIXTURE_REASON = "P3 QA synthetic parent-review fixture. Not produced by plan generation.";

function assertQaDatabase(): void {
  loadClerkTestingEnv();
  const failure = p3QaDatabaseUrlFailure(process.env.DATABASE_URL, {
    projectId: process.env.P3_QA_PROJECT_ID,
    branchId: process.env.P3_QA_BRANCH_ID,
  });
  if (failure) throw new Error(`P3 QA autopilot fixture refused: ${failure}.`);
  if (process.env.P3_QA_DATABASE_ASSERTION?.trim() !== P3_QA_NON_PRODUCTION_ASSERTION) {
    throw new Error("P3 QA autopilot fixture refused: database assertion is not confirmed.");
  }
}

function syntheticPlan() {
  return autopilotPlanOutputSchema.parse({
    focus: "P3 QA parent review",
    trainingMission: {
      whatToTrain: "Record one planned focus for the QA athlete",
      whyItMatters: "The fixture only needs a valid plan shape",
      howToTrainIt: "Write the focus already saved on the profile",
      playStyleConnection: "Unknown until the athlete records it",
      expectedOutcome: "A planning note stays on the QA athlete",
    },
    contentMission: {
      whatToCapture: "Keep one existing clip in the QA library",
      cameraAngle: "Use a saved angle",
      hook: "Synthetic QA note",
      caption: "Not for sending",
      repurposeUses: ["QA record only"],
    },
    recruitingMission: {
      schoolFitReason: "Research note only",
      messageDraft: "Do not send this draft",
      followUpDate: "2026-11-15",
    },
    opportunityMission: {
      currentUnlockCondition: "Parent review of the synthetic plan",
      sponsorOrAlumniFit: "None",
      nextStep: "Ask the guardian to review",
    },
    parentSummary: FIXTURE_REASON,
    generatedAt: new Date().toISOString(),
    confidenceScore: 0.4,
    humanReviewRequired: true,
    reviewReason: FIXTURE_REASON,
    approvalStatus: "needs_review",
    trainingHumanReviewRequired: false,
  });
}

/**
 * Reuse an open parent-review task when one already exists. Otherwise save a
 * synthetic plan and let the domain service create the task.
 */
export async function ensureQaParentReviewAction(athleteId: string): Promise<{
  actionId: string;
  createdFixture: boolean;
}> {
  assertQaDatabase();
  const [existing] = await db
    .select({ id: autopilotActions.id })
    .from(autopilotActions)
    .where(
      and(
        eq(autopilotActions.athleteId, athleteId),
        eq(autopilotActions.actionKey, "parent-review"),
        eq(autopilotActions.humanReviewRequired, true),
        inArray(autopilotActions.status, ["todo", "in_progress"]),
        inArray(autopilotActions.approvalStatus, ["draft", "needs_review"]),
      ),
    )
    .limit(1);
  if (existing) return { actionId: existing.id, createdFixture: false };

  const plan = syntheticPlan();
  const [saved] = await db
    .insert(autopilotPlans)
    .values({
      athleteId,
      planDate: new Date(),
      planJson: plan as unknown as Record<string, unknown>,
      confidenceScore: plan.confidenceScore,
      humanReviewRequired: true,
      reviewReason: FIXTURE_REASON,
      approvalStatus: "needs_review",
    })
    .returning({ id: autopilotPlans.id });
  if (!saved) throw new Error("P3 QA autopilot fixture could not save the synthetic plan.");

  const created = await createActionsFromPlan(db, athleteId, saved.id, plan);
  const parent = created.actions.find((action) => action.actionKey === "parent-review");
  if (!parent?.humanReviewRequired) {
    throw new Error("The action builder did not create a review-required parent-review task.");
  }
  return { actionId: parent.id, createdFixture: true };
}
