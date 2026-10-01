import { and, eq } from "drizzle-orm";
import { autopilotPlans } from "@/db/schema";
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
import {
  createActionsFromPlan,
  syncActionsFromPlan,
} from "./create-actions-from-plan";
import { applyFitMapAutopilotOverlay } from "@/lib/fitmap/experience/autopilot";
import {
  autopilotPlanOutputSchema,
  type AutopilotPlanOutput,
} from "./schemas";
import {
  honestHowToTrain,
  identityPhrase,
  knownArchetype,
  knownPosition,
  planningTrainingMission,
  recordedSessionsThisWeek,
} from "./honest-plan";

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

async function persistPlanActions(
  db: DbClient,
  athleteId: string,
  planId: string,
  plan: AutopilotPlanOutput,
  options?: {
    agentRunIds?: Partial<Record<string, string>>;
    includeRecovery?: boolean;
    trainingHumanReviewRequired?: boolean;
  },
): Promise<void> {
  await syncActionsFromPlan(db, athleteId, planId, plan, options);
}

async function buildPlanFromGraph(
  db: DbClient,
  athleteId: string,
): Promise<{
  plan: AutopilotPlanOutput;
  agentRunIds: Partial<Record<string, string>>;
  weakest: string;
  trainingHumanReviewRequired: boolean;
}> {
  const graph = await buildAthleteContext(db, athleteId);
  const momentum = computeMomentumScores(graph);
  const alumniEligibility = checkAlumniImpactEligibility(graph);
  const sessionsThisWeek = recordedSessionsThisWeek(graph);
  const position = knownPosition(graph);
  const archetype = knownArchetype(graph);
  const planning = planningTrainingMission(graph);

  await createGraphSnapshot(db, athleteId);

  await runAgent({ db, athleteId, agentId: "houze-gm" });
  await runAgent({ db, athleteId, agentId: "performance-diagnosis" });

  const training = await runTypedAgent({
    db,
    athleteId,
    agentId: "training-prescription",
    schema: trainingPrescriptionOutputSchema,
    fallback: () =>
      trainingPrescriptionOutputSchema.parse({
        trainingMission: planning.whatToTrain,
        trainingWhy: planning.whyItMatters,
        durationMinutes: 0,
        drills: [
          "List available time and equipment",
          "Note any pain or injury questions for a coach",
        ],
      }),
  });
  const playStyle = await runTypedAgent({
    db,
    athleteId,
    agentId: "play-style-identity",
    schema: playStyleIdentityOutputSchema,
    fallback: () => ({
      playStyleFit: archetype
        ? `Saved identity: ${archetype}`
        : "Play-style fit is unknown until it is saved on your profile.",
      identityTags: [archetype, position].filter(
        (value): value is string => Boolean(value),
      ),
    }),
  });
  const content = await runTypedAgent({
    db,
    athleteId,
    agentId: "content-director",
    schema: contentDirectorOutputSchema,
    fallback: () => ({
      captureTask: "Organize one existing clip or still — a public upload is not required",
      suggestedHook: graph.brandLane?.trim() || "Saved work, not hype",
      platform: "unknown",
      format: "any",
    }),
  });
  const editing = await runTypedAgent({
    db,
    athleteId,
    agentId: "editing-agent",
    schema: editingAgentOutputSchema,
    fallback: () => ({
      suggestedCaption: `${graph.displayName} — training note`,
      hashtags: position ? [position] : [],
    }),
  });
  const recruiting = await runTypedAgent({
    db,
    athleteId,
    agentId: "recruiting-outreach",
    schema: recruitingOutreachOutputSchema,
    fallback: () => ({
      recruitingMessageDraft: graph.topRecruitingTarget
        ? `Coach — I'm ${identityPhrase(graph)}. I would like to share saved film and ask about the next recruiting step. This is a draft, not a send.`
        : `Prepare a research note for one program on Recruiting FitMap. Do not send email or SMS from Autopilot.`,
      targetSchool: graph.topRecruitingTarget?.schoolName ?? "Unknown school",
      coachRole: graph.topRecruitingTarget?.coachRole ?? "Unknown role",
    }),
  });
  const schoolFit = await runTypedAgent({
    db,
    athleteId,
    agentId: "school-fit-scout",
    schema: schoolFitScoutOutputSchema,
    fallback: () => ({
      topSchool: graph.topRecruitingTarget?.schoolName ?? "Unknown school",
      fitReason: graph.topRecruitingTarget
        ? "Saved school-fit notes from your board"
        : "No school-fit reason is saved yet. Use FitMap to research one pathway.",
      fitScore: graph.topRecruitingTarget?.fitScore ?? 0,
    }),
  });
  const sponsor = await runTypedAgent({
    db,
    athleteId,
    agentId: "sponsor-fit",
    schema: sponsorFitOutputSchema,
    fallback: () => ({
      topCategory: graph.sponsorFitCategories[0] ?? "unknown",
      sponsorReadinessStep:
        graph.topOpportunityUnlock ??
        "No sponsor unlock is saved yet. Organize one proof item first.",
      readinessScore: 0,
    }),
  });
  const alumni = await runTypedAgent({
    db,
    athleteId,
    agentId: "alumni-impact",
    schema: alumniImpactOutputSchema,
    fallback: () => ({
      impactSummary:
        alumniEligibility.status === "eligible" ||
        alumniEligibility.status === "unlocked"
          ? alumniEligibility.unlockCondition
          : "No alumni benefit is confirmed from saved records.",
      unlockCondition: alumniEligibility.unlockCondition,
    }),
  });
  const parent = await runTypedAgent({
    db,
    athleteId,
    agentId: "parent-confidence",
    schema: parentConfidenceOutputSchema,
    fallback: () => ({
      parentSummary:
        sessionsThisWeek > 0
          ? `${graph.displayName} has ${sessionsThisWeek} saved training record${sessionsThisWeek === 1 ? "" : "s"} in the last 7 days.`
          : `${graph.displayName}: no training activity recorded yet this week.`,
      safetyNote:
        "Pain, injury, and load questions stay unknown until a coach or trainer records them. This is not a medical clearance.",
      talkingPoints: graph.goals.slice(0, 2),
    }),
  });

  const weakest = Object.entries(momentum).sort(
    ([, a], [, b]) => a.score - b.score,
  )[0]![0];

  const focusLabels: Record<string, string> = {
    performance: "Performance",
    content: "Content capture",
    audience: "Audience growth",
    recruiting: "Recruiting research",
    opportunity: "Opportunity unlock",
  };

  const trainingNeedsReview =
    training.humanReviewRequired || training.parseFailed;
  const sparseProfile = !position && graph.weaknesses.length === 0;

  const reviewReasons: string[] = [];
  if (trainingNeedsReview || sparseProfile) {
    reviewReasons.push("Training");
  }
  if (recruiting.humanReviewRequired) reviewReasons.push("Recruiting message draft");
  if (content.humanReviewRequired) reviewReasons.push("Content capture plan");
  if (editing.humanReviewRequired) reviewReasons.push("Caption and post copy");
  if (training.parseFailed) {
    reviewReasons.push("Training prescription validation fallback");
  }

  const needsReview =
    trainingNeedsReview ||
    recruiting.humanReviewRequired ||
    content.humanReviewRequired ||
    editing.humanReviewRequired ||
    training.parseFailed ||
    recruiting.parseFailed ||
    sparseProfile;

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

  const athleteFacingTraining = trainingNeedsReview || sparseProfile
    ? planning
    : {
        whatToTrain: training.output.trainingMission,
        whyItMatters: training.output.trainingWhy,
        howToTrainIt: honestHowToTrain({
          drills: training.output.drills,
          durationMinutes: training.output.durationMinutes,
          needsReview: trainingNeedsReview,
        }),
        playStyleConnection: playStyle.output.playStyleFit,
        expectedOutcome: graph.weaknesses[0]
          ? `Practice logged against saved focus: ${graph.weaknesses[0]}. Duration stays unknown unless you report it.`
          : "Training step logged from saved notes. Duration stays unknown unless you report it.",
      };

  const alumniSummary =
    alumniEligibility.status === "eligible" ||
    alumniEligibility.status === "unlocked"
      ? alumni.output.impactSummary
      : "No alumni benefit is confirmed from saved records.";

  const sponsorCategory = graph.sponsorFitCategories[0]
    ? `${sponsor.output.topCategory} category (saved)`
    : "Sponsor category unknown";

  return {
    plan: applyFitMapAutopilotOverlay(
      autopilotPlanOutputSchema.parse({
        focus: focusLabels[weakest] ?? "Balanced growth",
        trainingMission: athleteFacingTraining,
        contentMission: {
          whatToCapture: content.output.captureTask,
          cameraAngle: "Use a saved angle if you already have one; a public upload is not required",
          hook: content.output.suggestedHook,
          caption: editing.output.suggestedCaption,
          repurposeUses: [
            content.output.platform === "unknown"
              ? "Saved clip for your own record"
              : `${content.output.platform} ${content.output.format}`,
            "Recruiting film link when one exists",
            "Parent weekly update clip when one exists",
          ],
        },
        recruitingMission: {
          schoolFitReason:
            schoolFit.output.fitScore > 0
              ? schoolFit.output.fitReason
              : "Research suggestion only — not an offer, judgment of worth, or predicted chance of playing.",
          messageDraft: recruiting.output.recruitingMessageDraft,
          followUpDate: addDays(5),
        },
        opportunityMission: {
          currentUnlockCondition:
            graph.topOpportunityUnlock ?? sponsor.output.sponsorReadinessStep,
          sponsorOrAlumniFit: `${sponsorCategory} · ${alumniSummary}`,
          nextStep: sponsor.output.sponsorReadinessStep,
          alumniImpactUnlock: {
            currentCredits: alumniEligibility.currentCredits,
            unlockCondition:
              alumni.output.unlockCondition ?? alumniEligibility.unlockCondition,
            status: alumniEligibility.status,
            potentialUses:
              alumniEligibility.status === "eligible" ||
              alumniEligibility.status === "unlocked"
                ? [
                    "Content edit support",
                    "Recovery credit",
                    "Training credit",
                    "Recruiting support",
                    "Team content day",
                  ]
                : ["None confirmed from saved records"],
          },
        },
        parentSummary: parent.output.parentSummary,
        generatedAt: new Date().toISOString(),
        confidenceScore,
        humanReviewRequired: needsReview,
        reviewReason: reviewReasons.length > 0 ? reviewReasons.join("; ") : undefined,
        approvalStatus: needsReview ? "needs_review" : "draft",
        trainingHumanReviewRequired: trainingNeedsReview || sparseProfile,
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
    trainingHumanReviewRequired: trainingNeedsReview || sparseProfile,
  };
}

/**
 * Get-or-create today's Autopilot Plan per athlete.
 *
 * Refreshing or generating again must not delete completed or submitted
 * work. A finished day stays finished.
 */
export async function generateAutopilotPlan(
  db: DbClient,
  athleteId: string,
  options?: GeneratePlanOptions,
): Promise<AutopilotPlanOutput> {
  const existing = await loadExistingPlanForToday(db, athleteId);
  const forceRegenerate = Boolean(options?.forceRegenerate);

  if (existing && !forceRegenerate) {
    await createActionsFromPlan(
      db,
      athleteId,
      existing.id,
      existing.plan,
      {
        includeRecovery: existing.plan.focus.toLowerCase().includes("performance"),
        trainingHumanReviewRequired: existing.plan.trainingHumanReviewRequired,
      },
    );
    return existing.plan;
  }

  const built = await buildPlanFromGraph(db, athleteId);
  const { plan, agentRunIds, weakest, trainingHumanReviewRequired } = built;

  const needsReview = plan.humanReviewRequired;
  const confidenceScore = plan.confidenceScore;
  const persistOptions = {
    agentRunIds,
    includeRecovery: weakest === "performance",
    trainingHumanReviewRequired,
  };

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

    await persistPlanActions(db, athleteId, existing.id, plan, persistOptions);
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
    await persistPlanActions(db, athleteId, planId, plan, persistOptions);
  }

  return plan;
}
