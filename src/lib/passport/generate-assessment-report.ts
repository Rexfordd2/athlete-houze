import { desc, eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { athleteAssessmentReports, athletePassports } from "@/db/schema";
import { buildPassportContext } from "./build-passport-context";
import { assertPassportMutationAllowed } from "./passport-mutation-guard";
import { sanitizePassportFields } from "./sanitize-passport-language";
import type { AssessmentReportResult, PassportActor } from "./types";

export interface GenerateAssessmentReportInput {
  athleteId: string;
  passportId?: string;
  actor?: PassportActor;
}

export async function generateAssessmentReport(
  db: DbClient,
  input: GenerateAssessmentReportInput,
): Promise<AssessmentReportResult> {
  assertPassportMutationAllowed(input.actor);

  const ctx = await buildPassportContext(db, input.athleteId);
  const { athleteGraph, missingDataFlags, performanceAssessments, momentumScores } =
    ctx;

  const latestAssessment = performanceAssessments[0];
  const hasMetrics = latestAssessment != null;

  const growthPriorities = athleteGraph.weaknesses.length > 0
    ? athleteGraph.weaknesses.slice(0, 3)
    : ["Complete performance assessment to set growth priorities"];

  const rawParentSummary = hasMetrics
    ? `${ctx.athlete.displayName} has a recent performance assessment on file. Current focus: ${latestAssessment.focusAreas.join(", ") || "general development"}. Training consistency and proof collection remain the priority — this report reflects available data, not guaranteed outcomes.`
    : `${ctx.athlete.displayName} needs baseline assessment data. This is a data-needed report — schedule a performance assessment to unlock detailed metrics and movement analysis.`;

  const { fields: sanitized, hadUnsafeLanguage } = sanitizePassportFields({
    summary: hasMetrics
      ? `Assessment snapshot for ${ctx.athlete.displayName}. Performance momentum: ${momentumScores.performance.status}. Top development areas identified from available records.`
      : `Baseline assessment report — data collection needed. Missing: ${missingDataFlags.slice(0, 3).join(", ").replace(/_/g, " ")}.`,
    parentSummary: rawParentSummary,
    coachNotes: hasMetrics
      ? latestAssessment.summary
      : "No assessment data on file. Coach notes pending first assessment session.",
  });

  const performanceMetrics = hasMetrics
    ? {
        assessmentType: latestAssessment.assessmentType,
        score: latestAssessment.score,
        assessedAt: latestAssessment.assessedAt,
        focusAreas: latestAssessment.focusAreas,
      }
    : { status: "data_needed", message: "No performance metrics available" };

  const movementSummary = hasMetrics
    ? {
        focusAreas: latestAssessment.focusAreas,
        summary: latestAssessment.summary,
      }
    : { status: "data_needed", message: "Movement summary pending assessment" };

  const growthPlan = {
    topPriorities: growthPriorities,
    nextActions: ctx.momentumScores.performance.nextBestAction
      ? [ctx.momentumScores.performance.nextBestAction]
      : ["Schedule performance assessment"],
    missingDataItems: missingDataFlags,
  };

  const title = hasMetrics
    ? `${ctx.athlete.displayName} — Athlete Assessment Report`
    : `${ctx.athlete.displayName} — Baseline Data Needed Report`;

  const [row] = await db
    .insert(athleteAssessmentReports)
    .values({
      athleteId: input.athleteId,
      passportId: input.passportId ?? null,
      title,
      summary: sanitized.summary,
      assessmentDate: hasMetrics
        ? new Date(latestAssessment.assessedAt).toISOString().slice(0, 10)
        : null,
      performanceMetrics,
      movementSummary,
      growthPlan,
      coachNotes: sanitized.coachNotes,
      parentSummary: sanitized.parentSummary,
      status: hasMetrics ? "pending_review" : "draft",
      approvalStatus: hadUnsafeLanguage ? "needs_review" : "draft",
      metadata: {
        missingDataFlags,
        hasMetrics,
        generatedBy: "assessment-report-service",
      },
    })
    .returning({ id: athleteAssessmentReports.id, status: athleteAssessmentReports.status });

  if (input.passportId) {
    await db
      .update(athletePassports)
      .set({ updatedAt: new Date() })
      .where(eq(athletePassports.id, input.passportId));
  }

  return {
    reportId: row!.id,
    status: row!.status,
    title,
  };
}

export async function getLatestAssessmentReport(
  db: DbClient,
  athleteId: string,
) {
  const [report] = await db
    .select()
    .from(athleteAssessmentReports)
    .where(eq(athleteAssessmentReports.athleteId, athleteId))
    .orderBy(desc(athleteAssessmentReports.createdAt))
    .limit(1);
  return report ?? null;
}
