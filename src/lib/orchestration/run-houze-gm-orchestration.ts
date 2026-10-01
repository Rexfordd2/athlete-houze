import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { orchestrationRuns } from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import { redactProductionError } from "@/lib/dev/mvp-guards";
import { buildOrchestrationContext } from "./build-orchestration-context";
import { createNotificationDrafts } from "./create-notification-drafts";
import { createOrchestratedActions, ensureOrchestrationPlan } from "./create-orchestrated-actions";
import { generateWeeklyAutopilotReview } from "./generate-weekly-autopilot-review";
import { selectSpecialistAgents } from "./select-specialist-agents";
import {
  runSpecialistAgents,
  synthesizeHouzeGmOutput,
} from "./synthesize-houze-gm-output";
import type {
  HouzeGmOutput,
  OrchestrationContext,
  RunHouzeGmOrchestrationOptions,
  RunHouzeGmOrchestrationResult,
} from "./types";

interface WritePhaseInput {
  athleteId: string;
  runId: string;
  ctx: OrchestrationContext;
  gmOutput: HouzeGmOutput;
  specialistOutputs: Record<string, unknown>;
  createActions: boolean;
  createWeeklyReview: boolean;
  shouldCreateDrafts: boolean;
}

interface WritePhaseResult {
  createdActionIds: string[];
  weeklyReviewId?: string;
  notificationDraftIds: string[];
  finalStatus: "completed" | "needs_review";
}

async function executeOrchestrationWritePhase(
  db: DbClient,
  input: WritePhaseInput,
): Promise<WritePhaseResult> {
  const {
    athleteId,
    runId,
    ctx,
    gmOutput,
    specialistOutputs,
    createActions,
    createWeeklyReview,
    shouldCreateDrafts,
  } = input;

  return db.transaction(async (tx) => {
    let createdActionIds: string[] = [];
    if (createActions && gmOutput.recommendedActions.length > 0) {
      const actionResult = await createOrchestratedActions(
        tx,
        athleteId,
        runId,
        gmOutput.recommendedActions,
      );
      createdActionIds = actionResult.createdActionIds;
    }

    let weeklyReviewId: string | undefined;
    if (createWeeklyReview) {
      const reviewResult = await generateWeeklyAutopilotReview(
        tx,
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
        tx,
        athleteId,
        runId,
        gmOutput,
        weeklyReviewId,
      );
      notificationDraftIds = draftResult.draftIds;
    }

    const finalStatus = gmOutput.humanReviewRequired ? "needs_review" : "completed";

    await tx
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
      createdActionIds,
      weeklyReviewId,
      notificationDraftIds,
      finalStatus,
    };
  });
}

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

    if (createActions && gmOutput.recommendedActions.length > 0) {
      await ensureOrchestrationPlan(db, athleteId);
    }

    const writeResult = await executeOrchestrationWritePhase(db, {
      athleteId,
      runId,
      ctx,
      gmOutput,
      specialistOutputs,
      createActions,
      createWeeklyReview,
      shouldCreateDrafts,
    });

    return {
      runId,
      status: writeResult.finalStatus,
      gmOutput,
      createdActionIds: writeResult.createdActionIds,
      weeklyReviewId: writeResult.weeklyReviewId,
      notificationDraftIds: writeResult.notificationDraftIds,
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
