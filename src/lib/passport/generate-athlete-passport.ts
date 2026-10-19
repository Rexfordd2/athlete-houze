import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { athletePassports } from "@/db/schema";
import { runTypedAgent } from "@/lib/agents/run-typed-agent";
import {
  contentDirectorOutputSchema,
  schoolFitScoutOutputSchema,
  sponsorFitOutputSchema,
  playStyleIdentityOutputSchema,
  houzeGmOutputSchema,
} from "@/lib/agents/definitions";
import { buildPassportContext } from "./build-passport-context";
import { computePassportReadiness } from "./compute-passport-readiness";
import { sanitizePassportFields } from "./sanitize-passport-language";
import { assertPassportMutationAllowed } from "./passport-mutation-guard";
import { storedSportLabel } from "@/lib/athlete-houze/customer-sports";
import { passportSlugForAthlete } from "./passport-slug";
import { submitPassportForReview } from "./publish-athlete-passport";
import type { PassportActor, PassportGenerationResult } from "./types";

export interface GenerateAthletePassportInput {
  athleteId: string;
  forceRegenerate?: boolean;
  actor?: PassportActor;
}

export async function generateAthletePassport(
  db: DbClient,
  input: GenerateAthletePassportInput,
): Promise<PassportGenerationResult> {
  assertPassportMutationAllowed(input.actor);

  const ctx = await buildPassportContext(db, input.athleteId);
  const { athlete, athleteGraph, currentSchoolName, missingDataFlags } = ctx;

  /*
   * Position is the canonical `athletes.position_code` the athlete set in
   * Setup. It used to come from `athlete_profiles.archetype`, a coaching
   * descriptor like "Explosive Slot" that defaults to "Athlete" — so a passport
   * could tell a college coach the athlete's position was "Athlete" while the
   * record said QB.
   */
  const canonicalPosition = athlete.positionCode?.trim() || null;

  const [existing] = await db
    .select()
    .from(athletePassports)
    .where(eq(athletePassports.athleteId, input.athleteId))
    .limit(1);

  if (
    existing &&
    (existing.status === "published" || existing.approvalStatus === "approved") &&
    !input.forceRegenerate
  ) {
    return {
      passportId: existing.id,
      status: existing.status,
      readinessScore: existing.readinessScore,
      humanReviewRequired: existing.humanReviewRequired,
      created: false,
      updated: false,
    };
  }

  const [schoolFit, sponsorFit, contentDir, playStyle, gm] = await Promise.all([
    runTypedAgent({
      db,
      athleteId: input.athleteId,
      agentId: "school-fit-scout",
      schema: schoolFitScoutOutputSchema,
      fallback: () => ({
        topSchool: athleteGraph.topRecruitingTarget?.schoolName ?? "Target school TBD",
        fitReason: missingDataFlags.includes("no_recruiting_targets")
          ? "Recruiting targets needed to evaluate school fit"
          : "School fit based on available recruiting data",
        fitScore: athleteGraph.topRecruitingTarget?.fitScore ?? 0,
      }),
    }),
    runTypedAgent({
      db,
      athleteId: input.athleteId,
      agentId: "sponsor-fit",
      schema: sponsorFitOutputSchema,
      fallback: () => ({
        sponsorReadinessStep: missingDataFlags.includes("no_sponsor_readiness_data")
          ? "Collect sponsor readiness data before evaluation"
          : "Continue building sponsor-ready content",
        topCategory: athleteGraph.sponsorFitCategories[0] ?? "recovery",
        readinessScore: 0,
      }),
    }),
    runTypedAgent({
      db,
      athleteId: input.athleteId,
      agentId: "content-director",
      schema: contentDirectorOutputSchema,
      fallback: () => ({
        captureTask: missingDataFlags.includes("no_recent_content_asset")
          ? "Capture training content to build proof"
          : "Continue content capture aligned with brand",
        suggestedHook: `${athleteGraph.brandLane ?? "Athlete"} development story`,
        platform: "instagram",
        format: "reel",
      }),
    }),
    runTypedAgent({
      db,
      athleteId: input.athleteId,
      agentId: "play-style-identity",
      schema: playStyleIdentityOutputSchema,
      fallback: () => ({
        playStyleFit: athleteGraph.archetype ?? "Athlete archetype TBD",
        identityTags: athleteGraph.strengths.slice(0, 3),
      }),
    }),
    runTypedAgent({
      db,
      athleteId: input.athleteId,
      agentId: "houze-gm",
      schema: houzeGmOutputSchema,
      fallback: () => ({
        orchestrationSummary: "Passport draft based on current athlete graph data",
        priorityOrder: ctx.missingDataFlags.slice(0, 3),
      }),
    }),
  ]);

  const strengths =
    athleteGraph.strengths.length > 0
      ? athleteGraph.strengths
      : ["Strengths to be collected from performance assessment"];

  const developmentFocus =
    athleteGraph.weaknesses.length > 0
      ? athleteGraph.weaknesses
      : ["Development priorities to be set after assessment"];

  const rawFields = {
    // Position first, since that is the fact a coach reads a headline for.
    headline: `${athlete.displayName} — ${canonicalPosition ?? athleteGraph.archetype ?? "Athlete"} · Class of ${athlete.gradYear}`,
    bio: missingDataFlags.length > 0
      ? `${athlete.displayName} is building a verified athlete profile. Key data still needed: ${missingDataFlags.slice(0, 3).join(", ").replace(/_/g, " ")}.`
      : `${athlete.displayName} is a ${athleteGraph.archetype ?? "developing athlete"} focused on measurable growth across training, content, and recruiting readiness.`,
    athleteStory: gm.output.orchestrationSummary,
    recruitingFitSummary: missingDataFlags.includes("no_recruiting_targets")
      ? "Recruiting fit summary pending — add target schools to generate school-fit analysis."
      : `${schoolFit.output.fitReason} Top target: ${schoolFit.output.topSchool}. Fit score reflects available data, not a guaranteed offer.`,
    sponsorFitSummary: missingDataFlags.includes("no_sponsor_readiness_data")
      ? "Sponsor readiness summary pending — complete opportunity readiness data."
      : `${sponsorFit.output.sponsorReadinessStep} Category focus: ${sponsorFit.output.topCategory}. Readiness reflects profile completeness, not guaranteed NIL deals.`,
  };

  const { fields: sanitized, warnings, hadUnsafeLanguage } =
    sanitizePassportFields(rawFields);

  const readiness = computePassportReadiness(ctx);
  const humanReviewRequired =
    hadUnsafeLanguage ||
    schoolFit.humanReviewRequired ||
    sponsorFit.humanReviewRequired ||
    contentDir.humanReviewRequired ||
    missingDataFlags.length > 2;

  const proofSummary = {
    proofCardCount: ctx.proofCards.length,
    completedActions: ctx.completedActions.length,
    momentumHighlights: [
      `Performance: ${ctx.momentumScores.performance.status}`,
      `Content: ${ctx.momentumScores.content.status}`,
      `Recruiting: ${ctx.momentumScores.recruiting.status}`,
    ],
    contentCapture: contentDir.output.captureTask,
    brandIdentity: playStyle.output.identityTags,
  };

  const now = new Date();
  const passportData = {
    displayName: athlete.displayName,
    headline: sanitized.headline,
    sport: storedSportLabel(athlete.primarySport),
    primaryPosition: canonicalPosition,
    secondaryPositions: [] as string[],
    graduationYear: String(athlete.gradYear),
    /*
     * Only a supported current-school record. Target colleges belong to the
     * recruiting section and are summarized in `recruitingFitSummary`.
     */
    schoolName: currentSchoolName,
    location: null as string | null,
    bio: sanitized.bio,
    athleteStory: sanitized.athleteStory,
    strengths,
    developmentFocus,
    brandLane: athleteGraph.brandLane ?? playStyle.output.playStyleFit,
    recruitingFitSummary: sanitized.recruitingFitSummary,
    sponsorFitSummary: sanitized.sponsorFitSummary,
    proofSummary,
    readinessScore: readiness.overallScore,
    readinessBreakdown: readiness as unknown as Record<string, unknown>,
    mediaSummary: {
      latestAsset: ctx.contentAssets[0]?.title ?? null,
      assetCount: ctx.contentAssets.length,
    },
    metadata: {
      missingDataFlags,
      languageWarnings: warnings,
      generatedBy: "passport-service",
      gmPriorityOrder: gm.output.priorityOrder,
    },
    humanReviewRequired,
    status: humanReviewRequired ? ("pending_review" as const) : ("draft" as const),
    approvalStatus: humanReviewRequired ? ("needs_review" as const) : ("draft" as const),
    slug:
      existing?.slug ??
      passportSlugForAthlete(athlete.displayName, input.athleteId),
    updatedAt: now,
  };

  let passportId: string;
  let created = false;
  let updated = false;

  if (existing) {
    await db
      .update(athletePassports)
      .set(passportData)
      .where(eq(athletePassports.id, existing.id));
    passportId = existing.id;
    updated = true;
  } else {
    const [row] = await db
      .insert(athletePassports)
      .values({
        athleteId: input.athleteId,
        ...passportData,
      })
      .returning({ id: athletePassports.id });
    passportId = row!.id;
    created = true;
  }

  if (humanReviewRequired) {
    await submitPassportForReview(db, {
      passportId,
      athleteId: input.athleteId,
      reason: warnings.length > 0
        ? "Unsafe language flagged — human review required"
        : "Passport draft requires parent/operator review",
    });
  }

  return {
    passportId,
    status: passportData.status,
    readinessScore: readiness.overallScore,
    humanReviewRequired,
    created,
    updated,
    languageWarnings: warnings.length > 0 ? warnings : undefined,
  };
}
