import { and, eq, isNull } from "drizzle-orm";
import type { DbClient, DbExecutor } from "@/db/client";
import { athletePassports, passportProofCards } from "@/db/schema";
import {
  parseApprovedShareScope,
  shareScopeIsStale,
} from "./approved-share-scope";
import {
  buildApprovedFitMapPassportEvidence,
  type ApprovedFitMapFactInput,
} from "@/lib/fitmap/experience/passport-evidence";
import type { FitMapDecisionRecord } from "@/lib/fitmap/decisions";
import type { FitMapEvaluationSnapshot } from "@/lib/fitmap/engine/types";
import { buildPassportContext } from "./build-passport-context";
import { assertPassportMutationAllowed } from "./passport-mutation-guard";
import { sanitizePassportLanguage } from "./sanitize-passport-language";
import type { PassportActor, ProofCardGenerationResult } from "./types";

export interface CreatePassportProofCardsInput {
  athleteId: string;
  passportId?: string;
  actor?: PassportActor;
  fitMapEvidence?: {
    facts?: ApprovedFitMapFactInput[] | null;
    snapshots?: FitMapEvaluationSnapshot[] | null;
    decisions?: FitMapDecisionRecord[] | null;
  };
}

interface ProofCardDraft {
  proofKey: string;
  proofType: "performance" | "training" | "content" | "recruiting" | "opportunity" | "recovery" | "review" | "alumni_impact";
  sourceType: string | null;
  sourceId: string | null;
  title: string;
  summary: string;
  metricLabel: string | null;
  metricValue: string | null;
}

export async function createPassportProofCards(
  db: DbClient,
  input: CreatePassportProofCardsInput,
): Promise<ProofCardGenerationResult> {
  assertPassportMutationAllowed(input.actor);

  const ctx = await buildPassportContext(db, input.athleteId);
  const drafts: ProofCardDraft[] = [];

  drafts.push({
    proofKey: "performance-momentum-current",
    proofType: "performance",
    sourceType: "momentum_score",
    sourceId: null,
    title: "Performance momentum tracked",
    summary: `Current performance momentum is ${ctx.momentumScores.performance.status} (${ctx.momentumScores.performance.score}/100). ${ctx.momentumScores.performance.explanation}`,
    metricLabel: "Momentum delta",
    metricValue: String(ctx.scoreDeltas.performance ?? 0),
  });

  drafts.push({
    proofKey: "recruiting-readiness-current",
    proofType: "recruiting",
    sourceType: "momentum_score",
    sourceId: null,
    title: "Recruiting readiness profile",
    summary: ctx.recruitingTargets.length > 0
      ? `Recruiting momentum is ${ctx.momentumScores.recruiting.status} with ${ctx.recruitingTargets.length} target schools on file.`
      : "Recruiting targets needed to strengthen recruiting readiness proof.",
    metricLabel: "Target schools",
    metricValue: String(ctx.recruitingTargets.length),
  });

  drafts.push({
    proofKey: "sponsor-readiness-current",
    proofType: "opportunity",
    sourceType: "momentum_score",
    sourceId: null,
    title: "Sponsor-readiness profile drafted",
    summary: ctx.sponsorReadiness.length > 0
      ? `Opportunity momentum is ${ctx.momentumScores.opportunity.status}. Sponsor categories evaluated: ${ctx.sponsorReadiness.length}.`
      : "Sponsor readiness data needed to complete opportunity proof.",
    metricLabel: "Readiness score",
    metricValue: String(ctx.momentumScores.opportunity.score),
  });

  if (ctx.contentAssets.length > 0) {
    const latest = ctx.contentAssets[0]!;
    drafts.push({
      proofKey: "content-proof-latest",
      proofType: "content",
      sourceType: "content_asset",
      sourceId: latest.id,
      title: "Content proof on file",
      summary: `Latest content asset: ${latest.title ?? latest.assetType}. Content momentum: ${ctx.momentumScores.content.status}.`,
      metricLabel: "Content momentum",
      metricValue: String(ctx.momentumScores.content.score),
    });
  }

  for (const action of ctx.completedActions.slice(0, 10)) {
    drafts.push({
      proofKey: `training-action-completed-${action.id}`,
      proofType: "training",
      sourceType: "autopilot_action",
      sourceId: action.id,
      title: "Training action completed",
      summary: `${action.title} — ${action.whyItMatters}`,
      metricLabel: "Category",
      metricValue: action.category,
    });
  }

  if (ctx.recentWeeklyReview) {
    const weekStart = ctx.recentWeeklyReview.weekStart;
    drafts.push({
      proofKey: `weekly-review-win-${weekStart}`,
      proofType: "review",
      sourceType: "weekly_autopilot_review",
      sourceId: ctx.recentWeeklyReview.id,
      title: "Athlete has current weekly review",
      summary: ctx.recentWeeklyReview.headline,
      metricLabel: "Wins",
      metricValue: String(
        (ctx.recentWeeklyReview.wins as string[] | undefined)?.length ?? 0,
      ),
    });
  }

  if (ctx.alumniImpactStatus.status === "eligible") {
    drafts.push({
      proofKey: `alumni-impact-${ctx.alumniImpactStatus.unlockKey}`,
      proofType: "alumni_impact",
      sourceType: "alumni_impact",
      sourceId: ctx.alumniImpactStatus.unlockKey,
      title: "Alumni impact unlock available",
      summary: ctx.alumniImpactStatus.unlockCondition,
      metricLabel: "Credits",
      metricValue: String(ctx.alumniImpactStatus.currentCredits),
    });
  }

  for (const evidence of buildApprovedFitMapPassportEvidence(input.fitMapEvidence ?? {})) {
    drafts.push({
      proofKey: evidence.proofKey,
      proofType: evidence.proofType,
      sourceType: evidence.sourceType,
      sourceId: evidence.sourceId,
      title: evidence.title,
      summary: evidence.summary,
      metricLabel: evidence.metricLabel,
      metricValue: evidence.metricValue,
    });
  }

  for (const assessment of ctx.performanceAssessments.slice(0, 1)) {
    drafts.push({
      proofKey: `performance-assessment-${assessment.id}`,
      proofType: "performance",
      sourceType: "performance_assessment",
      sourceId: assessment.id,
      title: "Performance assessment recorded",
      summary: assessment.summary ?? "Performance assessment on file.",
      metricLabel: "Assessed",
      metricValue: new Date(assessment.assessedAt).toLocaleDateString(),
    });
  }

  const proofCardIds: string[] = [];
  let created = 0;
  let existing = 0;

  for (const draft of drafts) {
    const { text: safeSummary, hadUnsafeLanguage } = sanitizePassportLanguage(
      draft.summary,
    );
    const { text: safeTitle } = sanitizePassportLanguage(draft.title);

    const [row] = await db
      .insert(passportProofCards)
      .values({
        athleteId: input.athleteId,
        passportId: input.passportId ?? null,
        proofKey: draft.proofKey,
        proofType: draft.proofType,
        sourceType: draft.sourceType,
        sourceId: draft.sourceId,
        title: safeTitle,
        summary: safeSummary,
        metricLabel: draft.metricLabel,
        metricValue: draft.metricValue,
        visibility: "internal",
        approvalStatus: hadUnsafeLanguage ? "needs_review" : "draft",
        metadata: { generatedBy: "passport-proof-service" },
      })
      .onConflictDoNothing({
        target: [passportProofCards.athleteId, passportProofCards.proofKey],
      })
      .returning({ id: passportProofCards.id });

    if (row) {
      created++;
      proofCardIds.push(row.id);
    } else {
      existing++;
      const [existingRow] = await db
        .select({ id: passportProofCards.id })
        .from(passportProofCards)
        .where(
          and(
            eq(passportProofCards.athleteId, input.athleteId),
            eq(passportProofCards.proofKey, draft.proofKey),
          ),
        )
        .limit(1);
      if (existingRow) proofCardIds.push(existingRow.id);
    }
  }

  if (input.passportId) {
    await linkProofCardsToPassport(db, input.passportId, input.athleteId);
    await markApprovedShareScopeStaleIfNeeded(db, input.passportId, input.athleteId);
  }

  return { created, existing, proofCardIds };
}

async function linkProofCardsToPassport(
  db: DbExecutor,
  passportId: string,
  athleteId: string,
) {
  await db
    .update(passportProofCards)
    .set({ passportId, updatedAt: new Date() })
    .where(
      and(
        eq(passportProofCards.athleteId, athleteId),
        isNull(passportProofCards.passportId),
      ),
    );
}

async function markApprovedShareScopeStaleIfNeeded(
  db: DbExecutor,
  passportId: string,
  athleteId: string,
) {
  const [passport] = await db
    .select()
    .from(athletePassports)
    .where(eq(athletePassports.id, passportId))
    .limit(1);
  if (!passport || passport.approvalStatus !== "approved") return;

  const scope = parseApprovedShareScope(passport.metadata);
  if (!scope) return;

  const linkedCards = await db
    .select()
    .from(passportProofCards)
    .where(eq(passportProofCards.passportId, passportId));

  if (!shareScopeIsStale(linkedCards, { athleteId, passportId }, scope)) return;

  await db
    .update(athletePassports)
    .set({
      metadata: {
        ...(passport.metadata ?? {}),
        approvedShareScope: scope,
        reviewScopeStale: true,
      },
      updatedAt: new Date(),
    })
    .where(eq(athletePassports.id, passportId));
}
