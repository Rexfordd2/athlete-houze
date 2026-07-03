import { eq, inArray } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  athletePassports,
  customerDiscoveryInterviews,
  foundingAthletePackages,
  gtmContacts,
  gtmProofMetrics,
  partnerPipelineRecords,
  pilotCommitments,
  pilotCohortAthletes,
} from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import { buildMetricKey } from "./normalize-contact-key";
import type { GtmProofMetricsResult, SafeGtmProofMetrics } from "./types";

export interface ComputeGtmProofMetricsInput {
  cohortId?: string | null;
  metricDate?: string;
}

function todayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function computeGtmProofMetrics(
  db: DbClient,
  input: ComputeGtmProofMetricsInput,
): Promise<GtmProofMetricsResult> {
  assertDemoMutationAllowed();

  const cohortId = input.cohortId ?? null;
  const metricDate = input.metricDate ?? todayDateString();
  const metricKey = buildMetricKey(cohortId, metricDate);

  let athleteIds: string[] = [];
  if (cohortId) {
    const enrollments = await db
      .select()
      .from(pilotCohortAthletes)
      .where(eq(pilotCohortAthletes.cohortId, cohortId));
    athleteIds = enrollments.map((e) => e.athleteId);
  }

  const allInterviews = await db.select().from(customerDiscoveryInterviews);
  const interviews = cohortId
    ? allInterviews
    : allInterviews;

  const completedInterviews = interviews.filter((i) => i.status === "completed");
  const interviewsCompletedCount = completedInterviews.length;
  const parentInterviewsCount = completedInterviews.filter(
    (i) => i.segment === "parent",
  ).length;
  const athleteInterviewsCount = completedInterviews.filter(
    (i) => i.segment === "athlete",
  ).length;
  const coachInterviewsCount = completedInterviews.filter(
    (i) => i.segment === "coach",
  ).length;
  const sponsorInterviewsCount = completedInterviews.filter(
    (i) => i.segment === "sponsor",
  ).length;

  const contacts = await db.select().from(gtmContacts);
  const qualifiedContactsCount = contacts.filter((c) =>
    ["qualified", "converted"].includes(c.status),
  ).length;

  const allCommitments = await db.select().from(pilotCommitments);
  const commitments = cohortId
    ? allCommitments.filter((c) => c.cohortId === cohortId || c.cohortId === null)
    : allCommitments;

  const foundingReservationsCount = commitments.filter(
    (c) =>
      c.commitmentType === "founding_athlete_reservation" &&
      !["cancelled", "archived"].includes(c.status),
  ).length;

  const packages =
    cohortId && athleteIds.length > 0
      ? await db
          .select()
          .from(foundingAthletePackages)
          .where(inArray(foundingAthletePackages.athleteId, athleteIds))
      : cohortId
        ? []
        : await db.select().from(foundingAthletePackages);

  const activePackagesCount = packages.filter((p) =>
    ["active", "reserved"].includes(p.status),
  ).length;

  const passports =
    cohortId && athleteIds.length > 0
      ? await db
          .select()
          .from(athletePassports)
          .where(inArray(athletePassports.athleteId, athleteIds))
      : cohortId
        ? []
        : await db.select().from(athletePassports);

  const completedPassportsCount = passports.filter(
    (p) => p.readinessScore >= 50,
  ).length;
  const publishedPassportsCount = passports.filter(
    (p) => p.status === "published",
  ).length;

  const pilotCommitmentsCount = commitments.filter(
    (c) => !["cancelled", "archived"].includes(c.status),
  ).length;

  const partners = await db.select().from(partnerPipelineRecords);
  const sponsorPipelineCount = partners.filter(
    (p) => p.partnerType === "sponsor" && !["declined", "archived"].includes(p.stage),
  ).length;

  const sponsorLoiCount = commitments.filter(
    (c) =>
      c.commitmentType === "sponsor_loi" &&
      ["loi_received", "active", "completed"].includes(c.status),
  ).length;

  const confirmedRevenueCents = commitments.reduce((sum, c) => {
    if (c.isRevenueConfirmed && c.amountCents) {
      return sum + c.amountCents;
    }
    return sum;
  }, 0);

  const partnerPipelineValue = partners.reduce((sum, p) => {
    if (p.estimatedValueCents && !["declined", "archived"].includes(p.stage)) {
      const prob = p.probability ?? 100;
      return sum + Math.round((p.estimatedValueCents * prob) / 100);
    }
    return sum;
  }, 0);

  const unconfirmedCommitmentValue = commitments.reduce((sum, c) => {
    if (!c.isRevenueConfirmed && c.amountCents && !["cancelled", "archived"].includes(c.status)) {
      return sum + c.amountCents;
    }
    return sum;
  }, 0);

  const pipelineValueCents = partnerPipelineValue + unconfirmedCommitmentValue;

  const snapshot: SafeGtmProofMetrics = {
    metricKey,
    metricDate,
    interviewsCompletedCount,
    parentInterviewsCount,
    athleteInterviewsCount,
    coachInterviewsCount,
    sponsorInterviewsCount,
    qualifiedContactsCount,
    foundingReservationsCount,
    activePackagesCount,
    completedPassportsCount,
    publishedPassportsCount,
    pilotCommitmentsCount,
    sponsorPipelineCount,
    sponsorLoiCount,
    confirmedRevenueCents,
    pipelineValueCents,
  };

  const now = new Date();

  const [existingRow] = await db
    .select()
    .from(gtmProofMetrics)
    .where(eq(gtmProofMetrics.metricKey, metricKey))
    .limit(1);

  const metricsData = {
    metricDate,
    cohortId,
    interviewsCompletedCount,
    parentInterviewsCount,
    athleteInterviewsCount,
    coachInterviewsCount,
    sponsorInterviewsCount,
    qualifiedContactsCount,
    foundingReservationsCount,
    activePackagesCount,
    completedPassportsCount,
    publishedPassportsCount,
    pilotCommitmentsCount,
    sponsorPipelineCount,
    sponsorLoiCount,
    confirmedRevenueCents,
    pipelineValueCents,
    updatedAt: now,
  };

  if (existingRow) {
    await db
      .update(gtmProofMetrics)
      .set(metricsData)
      .where(eq(gtmProofMetrics.id, existingRow.id));

    return {
      metricsId: existingRow.id,
      metricKey,
      metricDate,
      cohortId,
      created: false,
      updated: true,
      snapshot,
    };
  }

  const [row] = await db
    .insert(gtmProofMetrics)
    .values({
      metricKey,
      ...metricsData,
    })
    .returning({ id: gtmProofMetrics.id });

  return {
    metricsId: row!.id,
    metricKey,
    metricDate,
    cohortId,
    created: true,
    updated: false,
    snapshot,
  };
}
