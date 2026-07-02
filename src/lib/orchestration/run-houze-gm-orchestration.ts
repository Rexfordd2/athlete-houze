import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { orchestrationRuns } from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import { redactProductionError } from "@/lib/dev/mvp-guards";
import { buildOrchestrationContext } from "./build-orchestration-context";
import { createNotificationDrafts } from "./create-notification-drafts";
import { createOrchestratedActions } from "./create-orchestrated-actions";
import { generateWeeklyAutopilotReview } from "./generate-weekly-autopilot-review";
import { selectSpecialistAgents } from "./select-specialist-agents";
import {
  runSpecialistAgents,
  synthesizeHouzeGmOutput,
} from "./synthesize-houze-gm-output";
import type {
  RunHouzeGmOrchestrationOptions,
  RunHouzeGmOrchestrationResult,
} from "./types";

export async function runHouzeGmOrchestration(
  db: DbClient,
  options: RunHouzeGmOrchestrationOptions,
): Promise<RunHouzeGmOrchestrationResult> {
  assertDemoMutationAllowed();

  const {
    athleteId,
    runType,
    triggerSource,
    forceFullRun = false,
    createActions = true,
    createWeeklyReview = runType === "weekly",
    createNotificationDrafts: shouldCreateDrafts = true,
  } = options;

  const [run] = await db
    .insert(orchestrationRuns)
    .values({
      athleteId,
      runType,
      status: "running",
      triggerSource: triggerSource ?? null,
      startedAt: new Date(),
      humanReviewRequired: true,
      approvalStatus: "needs_review",
    })
    .returning({ id: orchestrationRuns.id });

  const runId = run!.id;

  try {
    const ctx = await buildOrchestrationContext(db, athleteId);
    const selections = selectSpecialistAgents(ctx, { forceFullRun });
    const specialistOutputs = await runSpecialistAgents(db, athleteId, selections);
    const gmOutput = await synthesizeHouzeGmOutput(
      db,
      athleteId,
      ctx,
      selections,
      specialistOutputs,
    );

    let createdActionIds: string[] = [];
    if (createActions && gmOutput.recommendedActions.length > 0) {
      const actionResult = await createOrchestratedActions(
        db,
        athleteId,
        runId,
        gmOutput.recommendedActions,
      );
      createdActionIds = actionResult.createdActionIds;
    }

    let weeklyReviewId: string | undefined;
    if (createWeeklyReview) {
      const reviewResult = await generateWeeklyAutopilotReview(
        db,
        athleteId,
        runId,
        ctx,
        gmOutput,
      );
      weeklyReviewId = reviewResult.reviewId;
    }

    let notificationDraftIds: string[] = [];
    if (shouldCreateDrafts) {
      const draftResult = await createNotificationDrafts(
        db,
        athleteId,
        runId,
        gmOutput,
        weeklyReviewId,
      );
      notificationDraftIds = draftResult.draftIds;
    }

    const finalStatus = gmOutput.humanReviewRequired ? "needs_review" : "completed";

    await db
      .update(orchestrationRuns)
      .set({
        status: finalStatus,
        summary: gmOutput.executiveSummary,
        gmRecommendation: gmOutput as unknown as Record<string, unknown>,
        specialistOutputs,
        selectedPriorities: gmOutput.topPriorities,
        createdActionIds,
        humanReviewRequired: gmOutput.humanReviewRequired,
        approvalStatus: gmOutput.humanReviewRequired ? "needs_review" : "draft",
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(orchestrationRuns.id, runId));

    return {
      runId,
      status: finalStatus,
      gmOutput,
      createdActionIds,
      weeklyReviewId,
      notificationDraftIds,
    };
  } catch (err) {
    const errorMessage = redactProductionError(err, "Orchestration failed");

    await db
      .update(orchestrationRuns)
      .set({
        status: "failed",
        errorMessage,
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(orchestrationRuns.id, runId));

    throw err;
  }
}

export async function runHouzeGmOrchestrationSafe(
  db: DbClient,
  options: RunHouzeGmOrchestrationOptions,
): Promise<RunHouzeGmOrchestrationResult | { success: false; error: string; runId?: string }> {
  try {
    const result = await runHouzeGmOrchestration(db, options);
    return result;
  } catch (err) {
    return {
      success: false,
      error: redactProductionError(err, "Orchestration failed"),
    };
  }
}
