import { and, eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { sponsorReadinessRecords } from "@/db/schema";
import { sponsorFitOutputSchema } from "@/lib/agents/definitions";
import { runTypedAgent } from "@/lib/agents/run-typed-agent";
import { getAthleteGraph } from "@/lib/athlete-graph/get-athlete-graph";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import { getAthletePassport } from "@/lib/passport/get-athlete-passport";
import { sanitizePassportLanguage } from "@/lib/passport/sanitize-passport-language";
import {
  DEFAULT_READINESS_KEY,
  type SponsorReadinessResult,
} from "./types";

export interface GenerateSponsorReadinessRecordInput {
  athleteId: string;
  passportId?: string;
  readinessKey?: string;
}

export async function generateSponsorReadinessRecord(
  db: DbClient,
  input: GenerateSponsorReadinessRecordInput,
): Promise<SponsorReadinessResult> {
  assertDemoMutationAllowed();

  const readinessKey = input.readinessKey ?? DEFAULT_READINESS_KEY;
  const graph = await getAthleteGraph(db, input.athleteId);
  const passportBundle = await getAthletePassport(db, input.athleteId);
  const passport = passportBundle.passport;
  const passportId = input.passportId ?? passport?.id ?? null;

  const sponsorFit = await runTypedAgent({
    db,
    athleteId: input.athleteId,
    agentId: "sponsor-fit",
    schema: sponsorFitOutputSchema,
    fallback: () => ({
      sponsorReadinessStep:
        graph.context.brandOpportunity.opportunityScores.length > 0
          ? "Continue building sponsor-ready proof from opportunity scores"
          : "Collect sponsor readiness data before evaluation",
      topCategory: graph.context.sponsorFitCategories[0] ?? "recovery",
      readinessScore: graph.momentum.opportunity.score,
    }),
  });

  const categories = graph.context.sponsorFitCategories.length > 0
    ? graph.context.sponsorFitCategories
    : graph.context.brandOpportunity.opportunityScores.map(
        (s) => s.categoryName ?? s.categorySlug,
      );

  const rawSummary = passport?.sponsorFitSummary
    ?? `${sponsorFit.output.sponsorReadinessStep} Category focus: ${sponsorFit.output.topCategory}. Readiness reflects profile completeness, not guaranteed NIL deals.`;

  const { text: brandSafeSummary } = sanitizePassportLanguage(rawSummary);

  const recommendedCampaignTypes: string[] = [];
  if (categories.includes("recovery") || categories.some((c) => c.includes("recovery"))) {
    recommendedCampaignTypes.push("recovery content series");
  }
  if (graph.momentum.content.score >= 50) {
    recommendedCampaignTypes.push("social proof content");
  }
  if (passport?.status === "published") {
    recommendedCampaignTypes.push("passport share campaign");
  }
  if (recommendedCampaignTypes.length === 0) {
    recommendedCampaignTypes.push("brand-safe intro content");
  }

  const deliverableReadiness: Record<string, string> = {
    passport: passport?.status ?? "missing",
    proofCards: passportBundle.proofCards.length > 0 ? "available" : "missing",
    assessmentReport: passportBundle.assessmentReport ? "available" : "missing",
    shareLink: passportBundle.shareLinks.length > 0 ? "available" : "missing",
    weeklyReview: graph.context.reports.weeklyReports.length > 0
      ? "available"
      : "missing",
  };

  const riskFlags: string[] = [];
  const missingItems: string[] = [];

  if (!passport) missingItems.push("athlete passport");
  if (passport?.status !== "published") missingItems.push("published passport");
  if (passportBundle.proofCards.length === 0) missingItems.push("momentum proof cards");
  if (!passportBundle.assessmentReport) missingItems.push("assessment report");
  if (passportBundle.shareLinks.length === 0) missingItems.push("share link");
  if (graph.context.brandOpportunity.opportunityScores.length === 0) {
    riskFlags.push("no_sponsor_readiness_data");
    missingItems.push("sponsor category scores");
  }
  if (graph.momentum.opportunity.score < 40) {
    riskFlags.push("low_opportunity_momentum");
  }

  const status =
    missingItems.length > 2 || riskFlags.length > 0 ? "needs_review" : "draft";

  const recordData = {
    passportId,
    status: status as "draft" | "needs_review",
    sponsorCategories: categories,
    brandSafeSummary,
    recommendedCampaignTypes,
    deliverableReadiness: { ...deliverableReadiness, missingItems },
    riskFlags,
    approvalStatus: "draft" as const,
    metadata: {
      momentumOpportunityScore: graph.momentum.opportunity.score,
      sponsorFitAgentRunId: sponsorFit.runId,
      generatedBy: "pilot-proof-service",
    },
    updatedAt: new Date(),
  };

  const [existing] = await db
    .select()
    .from(sponsorReadinessRecords)
    .where(
      and(
        eq(sponsorReadinessRecords.athleteId, input.athleteId),
        eq(sponsorReadinessRecords.readinessKey, readinessKey),
      ),
    )
    .limit(1);

  if (existing) {
    await db
      .update(sponsorReadinessRecords)
      .set(recordData)
      .where(eq(sponsorReadinessRecords.id, existing.id));

    return {
      recordId: existing.id,
      athleteId: input.athleteId,
      readinessKey,
      status: recordData.status,
      created: false,
      updated: true,
    };
  }

  const [row] = await db
    .insert(sponsorReadinessRecords)
    .values({
      athleteId: input.athleteId,
      readinessKey,
      ...recordData,
    })
    .returning({ id: sponsorReadinessRecords.id });

  return {
    recordId: row!.id,
    athleteId: input.athleteId,
    readinessKey,
    status: recordData.status,
    created: true,
    updated: false,
  };
}

export function toSafeSponsorReadinessRecord(
  row: typeof sponsorReadinessRecords.$inferSelect,
): {
  id: string;
  athleteId: string;
  passportId: string | null;
  readinessKey: string;
  status: typeof row.status;
  sponsorCategories: string[];
  brandSafeSummary: string | null;
  recommendedCampaignTypes: string[];
  deliverableReadiness: Record<string, unknown>;
  riskFlags: string[];
  missingItems: string[];
  approvalStatus: string;
} {
  const deliverable = row.deliverableReadiness as Record<string, unknown>;
  const missingItems = Array.isArray(deliverable.missingItems)
    ? (deliverable.missingItems as string[])
    : [];

  return {
    id: row.id,
    athleteId: row.athleteId,
    passportId: row.passportId,
    readinessKey: row.readinessKey,
    status: row.status,
    sponsorCategories: (row.sponsorCategories as string[]) ?? [],
    brandSafeSummary: row.brandSafeSummary,
    recommendedCampaignTypes: (row.recommendedCampaignTypes as string[]) ?? [],
    deliverableReadiness: deliverable,
    riskFlags: (row.riskFlags as string[]) ?? [],
    missingItems,
    approvalStatus: row.approvalStatus,
  };
}
