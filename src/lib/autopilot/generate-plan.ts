import { and, eq } from "drizzle-orm";
import { autopilotActions, autopilotPlans } from "@/db/schema";
import type { DbClient } from "@/db/client";
import { buildAthleteContext } from "@/lib/athlete-graph/build-athlete-context";
import { computeMomentumScores } from "@/lib/athlete-graph/compute-momentum-scores";
import { createGraphSnapshot } from "@/lib/athlete-graph/create-graph-snapshot";
import { checkAlumniImpactEligibility } from "@/lib/alumni/check-alumni-impact-eligibility";
import {
  alumniImpactOutputSchema,
  contentDirectorOutputSchema,
  editingAgentOutputSchema,
  parentConfidenceOutputSchema,
  playStyleIdentityOutputSchema,
  recruitingOutreachOutputSchema,
  schoolFitScoutOutputSchema,
  sponsorFitOutputSchema,
  trainingPrescriptionOutputSchema,
} from "@/lib/agents/definitions/index";
import { runTypedAgent } from "@/lib/agents/run-typed-agent";
import { runAgent } from "@/lib/agents/runner";
import { createActionsFromPlan } from "./create-actions-from-plan";
import { applyFitMapAutopilotOverlay } from "@/lib/fitmap/experience/autopilot";
import {
  autopilotPlanOutputSchema,
  type AutopilotPlanOutput,
} from "./schemas";

export interface GeneratePlanOptions {
  forceRegenerate?: boolean;
}

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

async function loadExistingPlanForToday(
  db: DbClient,
  athleteId: string,
): Promise<{
  id: string;
  plan: AutopilotPlanOutput;
  approvalStatus: string;
} | null> {
  const [existing] = await db
    .select({
      id: autopilotPlans.id,
      planJson: autopilotPlans.planJson,
      approvalStatus: autopilotPlans.approvalStatus,
    })
    .from(autopilotPlans)
    .where(
      and(
        eq(autopilotPlans.athleteId, athleteId),
        eq(autopilotPlans.planDate, startOfToday()),
      ),
    )
    .limit(1);

  if (!existing) {
    return null;
  }

  return {
    id: existing.id,
    plan: autopilotPlanOutputSchema.parse(existing.planJson),
    approvalStatus: existing.approvalStatus,
  };
}

async function replaceActionsFromPlan(
  db: DbClient,
  athleteId: string,
  planId: string,
  plan: AutopilotPlanOutput,
  options?: {
    agentRunIds?: Partial<Record<string, string>>;
    includeRecovery?: boolean;
  },
): Promise<void> {
  await db.delete(autopilotActions).where(eq(autopilotActions.planId, planId));
  await createActionsFromPlan(db, athleteId, planId, plan, options);
}

async function buildPlanFromGraph(
  db: DbClient,
  athleteId: string,
): Promise<{
  plan: AutopilotPlanOutput;
  agentRunIds: Partial<Record<string, string>>;
  weakest: string;
}> {
  const graph = await buildAthleteContext(db, athleteId);
  const momentum = computeMomentumScores(graph);
  const alumniEligibility = checkAlumniImpactEligibility(graph);

  await createGraphSnapshot(db, athleteId);

  await runAgent({ db, athleteId, agentId: "houze-gm" });
  await runAgent({ db, athleteId, agentId: "performance-diagnosis" });

  const training = await runTypedAgent({
    db,
    athleteId,
    agentId: "training-prescription",
    schema: trainingPrescriptionOutputSchema,
    fallback: (raw) =>
      trainingPrescriptionOutputSchema.parse({
        trainingMission: "Release drill + first-step angle work",
        trainingWhy: `Improves ${graph.weaknesses[0] ?? "separation"}`,
        durationMinutes: 45,
        drills: ["Release rep series", "First-step angle cones"],
        ...(typeof raw === "object" && raw !== null ? raw : {}),
      }),
  });
  const playStyle = await runTypedAgent({
    db,
    athleteId,
    agentId: "play-style-identity",
    schema: playStyleIdentityOutputSchema,
    fallback: () => ({
      playStyleFit: "Spread/RPO tempo — slot usage and YAC",
      identityTags: [graph.archetype],
    }),
  });
  const content = await runTypedAgent({
    db,
    athleteId,
    agentId: "content-director",
    schema: contentDirectorOutputSchema,
    fallback: () => ({
      captureTask: "Film release rep + angle drill; 15s vertical",
      suggestedHook: "Detail beats hype",
      platform: "instagram",
      format: "reel",
    }),
  });
  const editing = await runTypedAgent({
    db,
    athleteId,
    agentId: "editing-agent",
    schema: editingAgentOutputSchema,
    fallback: () => ({
      suggestedCaption: "Release, angle, finish.",
      hashtags: ["SlotWR", "2027"],
    }),
  });
  const recruiting = await runTypedAgent({
    db,
    athleteId,
    agentId: "recruiting-outreach",
    schema: recruitingOutreachOutputSchema,
    fallback: () => ({
      recruitingMessageDraft: `Coach — I'm ${graph.displayName}, ${graph.gradYear} WR...`,
      targetSchool: graph.topRecruitingTarget?.schoolName ?? "Target school",
      coachRole: graph.topRecruitingTarget?.coachRole ?? "GA",
    }),
  });
  const schoolFit = await runTypedAgent({
    db,
    athleteId,
    agentId: "school-fit-scout",
    schema: schoolFitScoutOutputSchema,
    fallback: () => ({
      topSchool: graph.topRecruitingTarget?.schoolName ?? "Target school",
      fitReason: "Spread offense alignment",
      fitScore: graph.topRecruitingTarget?.fitScore ?? 80,
    }),
  });
  const sponsor = await runTypedAgent({
    db,
    athleteId,
    agentId: "sponsor-fit",
    schema: sponsorFitOutputSchema,
    fallback: () => ({
      topCategory: "recovery",
      sponsorReadinessStep: graph.topOpportunityUnlock ?? "Complete unlock condition",
      readinessScore: 62,
    }),
  });
  const alumni = await runTypedAgent({
    db,
    athleteId,
    agentId: "alumni-impact",
    schema: alumniImpactOutputSchema,
    fallback: () => ({
      impactSummary: "Alumni training credits available",
      unlockCondition: alumniEligibility.unlockCondition,
      creditPotential: 1,
    }),
  });
  const parent = await runTypedAgent({
    db,
    athleteId,
    agentId: "parent-confidence",
    schema: parentConfidenceOutputSchema,
    fallback: () => ({
      parentSummary: `${graph.displayName} is progressing on training and recruiting this week.`,
      safetyNote: "No overload flags",
      talkingPoints: graph.goals.slice(0, 2),
    }),
  });

  const weakest = Object.entries(momentum).sort(
    ([, a], [, b]) => a.score - b.score,
  )[0]![0];

  const focusLabels: Record<string, string> = {
    performance: "Performance separation",
    content: "Content capture",
    audience: "Audience growth",
    recruiting: "Recruiting outreach",
    opportunity: "Sponsor unlock",
  };

  const needsReview =
    recruiting.humanReviewRequired ||
    content.humanReviewRequired ||
    editing.humanReviewRequired ||
    training.parseFailed ||
    recruiting.parseFailed;

  const reviewReasons: string[] = [];
  if (recruiting.humanReviewRequired) reviewReasons.push("Recruiting message draft");
  if (content.humanReviewRequired) reviewReasons.push("Content capture plan");
  if (editing.humanReviewRequired) reviewReasons.push("Caption and post copy");
  if (training.parseFailed) reviewReasons.push("Training prescription validation fallback");

  const confidences = [
    training.confidenceScore,
    playStyle.confidenceScore,
    content.confidenceScore,
    recruiting.confidenceScore,
    sponsor.confidenceScore,
    parent.confidenceScore,
  ];
  const confidenceScore =
    confidences.reduce((a, b) => a + b, 0) / confidences.length;

  return {
    plan: applyFitMapAutopilotOverlay(
      autopilotPlanOutputSchema.parse({
    focus: focusLabels[weakest] ?? "Balanced growth",
    trainingMission: {
      whatToTrain: training.output.trainingMission,
      whyItMatters: training.output.trainingWhy,
      howToTrainIt: `${training.output.drills.join(" → ")} (${training.output.durationMinutes} min)`,
      playStyleConnection: playStyle.output.playStyleFit,
      expectedOutcome: `Improve ${graph.weaknesses[0] ?? "separation"} — performance momentum ${momentum.performance.score}/100`,
    },
    contentMission: {
      whatToCapture: content.output.captureTask,
      cameraAngle: "Low angle, 15s vertical — slot release + first-step angle",
      hook: content.output.suggestedHook,
      caption: editing.output.suggestedCaption,
      repurposeUses: [
        `${content.output.platform} ${content.output.format}`,
        "Recruiting film link",
        "Parent weekly update clip",
      ],
    },
    recruitingMission: {
      schoolFitReason: schoolFit.output.fitReason,
      messageDraft: recruiting.output.recruitingMessageDraft,
      followUpDate: addDays(5),
    },
    opportunityMission: {
      currentUnlockCondition:
        graph.topOpportunityUnlock ?? sponsor.output.sponsorReadinessStep,
      sponsorOrAlumniFit: `${sponsor.output.topCategory} sponsors · ${alumni.output.impactSummary}`,
      nextStep: sponsor.output.sponsorReadinessStep,
      alumniImpactUnlock: {
        currentCredits: alumniEligibility.currentCredits,
        unlockCondition: alumni.output.unlockCondition ?? alumniEligibility.unlockCondition,
        status: alumniEligibility.status,
        potentialUses: [
          "Content edit support",
          "Recovery credit",
          "Training credit",
          "Recruiting support",
          "Team content day",
        ],
      },
    },
    parentSummary: parent.output.parentSummary,
    generatedAt: new Date().toISOString(),
    confidenceScore,
    humanReviewRequired: needsReview,
    reviewReason: reviewReasons.length > 0 ? reviewReasons.join("; ") : undefined,
    approvalStatus: needsReview ? "needs_review" : "draft",
    }),
    ),
    agentRunIds: {
      training: training.runId,
      content: content.runId,
      recruiting: recruiting.runId,
      opportunity: sponsor.runId,
      parent: parent.runId,
    },
    weakest,
  };
}

/**
 * Get-or-create today's Autopilot Plan per athlete.
 * TODO: OpenAI integration — replace stub agent outputs with LLM completions.
 */
export async function generateAutopilotPlan(
  db: DbClient,
  athleteId: string,
  options?: GeneratePlanOptions,
): Promise<AutopilotPlanOutput> {
  const existing = await loadExistingPlanForToday(db, athleteId);
  const forceRegenerate = Boolean(options?.forceRegenerate);

  /*
   * Reusing today's plan is fine only while at least one completable action
   * remains. Completed/submitted rows + onConflictDoNothing otherwise leave
   * Autopilot with a next-step card and no Complete/Submit control.
   */
  if (existing && !forceRegenerate) {
    const ensured = await createActionsFromPlan(
      db,
      athleteId,
      existing.id,
      existing.plan,
      {
        includeRecovery: existing.plan.focus.toLowerCase().includes("performance"),
      },
    );
    const hasExecutable = ensured.actions.some(
      (action) => action.status === "todo" || action.status === "in_progress",
    );
    if (hasExecutable) {
      return existing.plan;
    }
  }

  const built = await buildPlanFromGraph(db, athleteId);
  const { plan, agentRunIds, weakest } = built;

  const needsReview = plan.humanReviewRequired;
  const confidenceScore = plan.confidenceScore;

  if (existing) {
    await db
      .update(autopilotPlans)
      .set({
        planJson: plan,
        confidenceScore,
        humanReviewRequired: needsReview,
        reviewReason: plan.reviewReason,
        approvalStatus: plan.approvalStatus,
      })
      .where(eq(autopilotPlans.id, existing.id));

    await replaceActionsFromPlan(db, athleteId, existing.id, plan, {
      agentRunIds,
      includeRecovery: weakest === "performance",
    });
    return plan;
  }

  const [planRow] = await db
    .insert(autopilotPlans)
    .values({
      athleteId,
      planDate: startOfToday(),
      planJson: plan,
      confidenceScore,
      humanReviewRequired: needsReview,
      reviewReason: plan.reviewReason,
      approvalStatus: plan.approvalStatus,
    })
    .onConflictDoNothing({
      target: [autopilotPlans.athleteId, autopilotPlans.planDate],
    })
    .returning({ id: autopilotPlans.id });

  const planId =
    planRow?.id ?? (await loadExistingPlanForToday(db, athleteId))?.id;

  if (planId) {
    if (planRow?.id) {
      await createActionsFromPlan(db, athleteId, planId, plan, {
        agentRunIds,
        includeRecovery: weakest === "performance",
      });
    } else {
      await replaceActionsFromPlan(db, athleteId, planId, plan, {
        agentRunIds,
        includeRecovery: weakest === "performance",
      });
    }
  }

  return plan;
}
