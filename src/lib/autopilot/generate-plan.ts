import { autopilotPlans } from "@/db/schema";
import type { DbClient } from "@/db/client";
import { buildAthleteContext } from "@/lib/athlete-graph/build-athlete-context";
import { computeMomentumScores } from "@/lib/athlete-graph/compute-momentum-scores";
import { runAgent } from "@/lib/agents/runner";
import { createActionsFromPlan } from "./create-actions-from-plan";
import {
  autopilotPlanOutputSchema,
  type AutopilotPlanOutput,
} from "./schemas";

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

/**
 * Builds today's Autopilot Plan from AthleteGraphContext + agent stubs.
 * TODO: OpenAI integration — replace stub agent outputs with LLM completions
 * using graph context as the primary prompt payload.
 */
export async function generateAutopilotPlan(
  db: DbClient,
  athleteId: string,
): Promise<AutopilotPlanOutput> {
  const graph = await buildAthleteContext(db, athleteId);
  const momentum = computeMomentumScores(graph);

  await runAgent({ db, athleteId, agentId: "houze-gm" });
  await runAgent({ db, athleteId, agentId: "performance-diagnosis" });

  const training = await runAgent({
    db,
    athleteId,
    agentId: "training-prescription",
  });
  const playStyle = await runAgent({
    db,
    athleteId,
    agentId: "play-style-identity",
  });
  const content = await runAgent({
    db,
    athleteId,
    agentId: "content-director",
  });
  const editing = await runAgent({
    db,
    athleteId,
    agentId: "editing-agent",
  });
  const recruiting = await runAgent({
    db,
    athleteId,
    agentId: "recruiting-outreach",
  });
  const schoolFit = await runAgent({
    db,
    athleteId,
    agentId: "school-fit-scout",
  });
  const sponsor = await runAgent({
    db,
    athleteId,
    agentId: "sponsor-fit",
  });
  const alumni = await runAgent({ db, athleteId, agentId: "alumni-impact" });
  const parent = await runAgent({
    db,
    athleteId,
    agentId: "parent-confidence",
  });

  const trainingOut = training.result.output as {
    trainingMission: string;
    trainingWhy: string;
    drills: string[];
    durationMinutes: number;
  };
  const playStyleOut = playStyle.result.output as { playStyleFit: string };
  const contentOut = content.result.output as {
    captureTask: string;
    suggestedHook: string;
    platform: string;
    format: string;
  };
  const editingOut = editing.result.output as {
    suggestedCaption: string;
    hashtags: string[];
  };
  const recruitingOut = recruiting.result.output as {
    recruitingMessageDraft: string;
    targetSchool: string;
    coachRole: string;
  };
  const schoolFitOut = schoolFit.result.output as {
    fitReason: string;
    topSchool: string;
  };
  const sponsorOut = sponsor.result.output as {
    sponsorReadinessStep: string;
    topCategory: string;
  };
  const alumniOut = alumni.result.output as {
    unlockCondition: string;
    impactSummary: string;
  };
  const parentOut = parent.result.output as { parentSummary: string };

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
    recruiting.requiresHumanReview ||
    content.requiresHumanReview ||
    editing.requiresHumanReview;

  const reviewReasons: string[] = [];
  if (recruiting.requiresHumanReview) reviewReasons.push("Recruiting message draft");
  if (content.requiresHumanReview) reviewReasons.push("Content capture plan");
  if (editing.requiresHumanReview) reviewReasons.push("Caption and post copy");

  const confidences = [
    training.result.confidenceScore,
    playStyle.result.confidenceScore,
    content.result.confidenceScore,
    recruiting.result.confidenceScore,
    sponsor.result.confidenceScore,
    parent.result.confidenceScore,
  ];
  const confidenceScore =
    confidences.reduce((a, b) => a + b, 0) / confidences.length;

  const alumniCreditsTotal = graph.brandOpportunity.alumniCredits.reduce(
    (sum, c) => sum + c.creditAmount,
    0,
  );
  const contentAssetCount = graph.content.assets.length;
  const approvedPosts = graph.content.posts.filter((p) => p.status === "approved").length;
  const alumniUnlockStatus =
    contentAssetCount >= 4 && approvedPosts >= 1
      ? "eligible"
      : contentAssetCount >= 2
        ? "in_progress"
        : "locked";

  const plan: AutopilotPlanOutput = autopilotPlanOutputSchema.parse({
    focus: focusLabels[weakest] ?? "Balanced growth",
    trainingMission: {
      whatToTrain: trainingOut.trainingMission,
      whyItMatters: trainingOut.trainingWhy,
      howToTrainIt: `${trainingOut.drills.join(" → ")} (${trainingOut.durationMinutes} min)`,
      playStyleConnection: playStyleOut.playStyleFit,
      expectedOutcome: `Improve ${graph.weaknesses[0] ?? "separation"} — performance momentum ${momentum.performance.score}/100`,
    },
    contentMission: {
      whatToCapture: contentOut.captureTask,
      cameraAngle: "Low angle, 15s vertical — slot release + first-step angle",
      hook: contentOut.suggestedHook,
      caption: editingOut.suggestedCaption,
      repurposeUses: [
        `${contentOut.platform} ${contentOut.format}`,
        "Recruiting film link",
        "Parent weekly update clip",
      ],
    },
    recruitingMission: {
      schoolFitReason: schoolFitOut.fitReason,
      messageDraft: recruitingOut.recruitingMessageDraft,
      followUpDate: addDays(5),
    },
    opportunityMission: {
      currentUnlockCondition:
        graph.topOpportunityUnlock ?? sponsorOut.sponsorReadinessStep,
      sponsorOrAlumniFit: `${sponsorOut.topCategory} sponsors · ${alumniOut.impactSummary}`,
      nextStep: sponsorOut.sponsorReadinessStep,
      alumniImpactUnlock: {
        currentCredits: alumniCreditsTotal,
        unlockCondition:
          alumniOut.unlockCondition ??
          "Complete 4 brand-safe training proof posts and 1 parent-approved athlete story clip to become eligible for an Alumni Growth Credit",
        status: alumniUnlockStatus,
        potentialUses: [
          "Content edit support",
          "Recovery credit",
          "Training credit",
          "Recruiting support",
          "Team content day",
        ],
      },
    },
    parentSummary: parentOut.parentSummary,
    generatedAt: new Date().toISOString(),
    confidenceScore,
    humanReviewRequired: needsReview,
    reviewReason: reviewReasons.length > 0 ? reviewReasons.join("; ") : undefined,
    approvalStatus: needsReview ? "needs_review" : "draft",
  });

  const [planRow] = await db
    .insert(autopilotPlans)
    .values({
      athleteId,
      planDate: startOfToday(),
      planJson: plan as unknown as Record<string, unknown>,
      confidenceScore,
      humanReviewRequired: needsReview,
      reviewReason: plan.reviewReason,
      approvalStatus: plan.approvalStatus,
    })
    .returning({ id: autopilotPlans.id });

  if (planRow?.id) {
    await createActionsFromPlan(db, athleteId, planRow.id, plan, {
      agentRunIds: {
        training: training.runId,
        content: content.runId,
        recruiting: recruiting.runId,
        opportunity: sponsor.runId,
        parent: parent.runId,
      },
      includeRecovery: weakest === "performance",
    });
  }

  return plan;
}
