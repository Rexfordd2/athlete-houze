import { and, eq, inArray, isNull } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  assessmentEventRegistrations,
  assessmentEvents,
  athletePassports,
  foundingAthletePackages,
  passportShareLinks,
  pilotCohortAthletes,
  pilotProofMetrics,
  sponsorReadinessRecords,
} from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import { PROOF_SPRINT } from "@/lib/launch/offer";
import {
  casePaymentSummary,
  isCommercialCase,
  normalizeCaseState,
  type ProofSprintCaseState,
} from "@/lib/launch-fulfillment/lifecycle";
import type { PilotProofMetricsResult, SafePilotProofMetrics } from "./types";

export interface ComputePilotProofMetricsInput {
  cohortId?: string | null;
  metricDate?: string;
}

/** Proof Sprint rows with a receipt ledger report collected minus refunded. */
function proofSprintLedgerNetCents(
  row: typeof foundingAthletePackages.$inferSelect,
): number | null {
  if (row.packageKey !== PROOF_SPRINT.packageKey) return null;
  const raw = (row.metadata as Record<string, unknown> | null)?.launchFulfillment;
  if (!raw || typeof raw !== "object") return null;
  const state = normalizeCaseState(raw as Partial<ProofSprintCaseState>, row.athleteId);
  if (!isCommercialCase(state)) return 0;
  if (state.payments.length === 0) return null;
  return casePaymentSummary(state).netCents;
}

function todayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function computePilotProofMetrics(
  db: DbClient,
  input: ComputePilotProofMetricsInput,
): Promise<PilotProofMetricsResult> {
  assertDemoMutationAllowed();

  const cohortId = input.cohortId ?? null;
  const metricDate = input.metricDate ?? todayDateString();

  let athleteIds: string[] = [];
  if (cohortId) {
    const enrollments = await db
      .select()
      .from(pilotCohortAthletes)
      .where(eq(pilotCohortAthletes.cohortId, cohortId));
    athleteIds = enrollments.map((e) => e.athleteId);
  }

  const packages =
    cohortId && athleteIds.length > 0
      ? await db
          .select()
          .from(foundingAthletePackages)
          .where(inArray(foundingAthletePackages.athleteId, athleteIds))
      : cohortId
        ? []
        : await db.select().from(foundingAthletePackages);

  // Comped and deposit-only rows are never paid athletes.
  const paidAthletesCount = new Set(
    packages.filter((p) => p.paymentStatus === "paid_offline").map((p) => p.athleteId),
  ).size;

  const interestedAthletesCount = packages.filter((p) =>
    ["offered", "interested", "reserved"].includes(p.status),
  ).length;

  let eventIds: string[] = [];
  if (cohortId) {
    const events = await db
      .select()
      .from(assessmentEvents)
      .where(eq(assessmentEvents.cohortId, cohortId));
    eventIds = events.map((e) => e.id);
  }

  const registrations =
    eventIds.length > 0
      ? await db
          .select()
          .from(assessmentEventRegistrations)
          .where(inArray(assessmentEventRegistrations.eventId, eventIds))
      : cohortId
        ? []
        : await db.select().from(assessmentEventRegistrations);

  const registeredAthletesCount = registrations.filter((r) =>
    ["registered", "attended", "completed"].includes(r.status),
  ).length;

  const passportQuery =
    cohortId && athleteIds.length > 0
      ? await db
          .select()
          .from(athletePassports)
          .where(inArray(athletePassports.athleteId, athleteIds))
      : cohortId
        ? []
        : await db.select().from(athletePassports);

  const publishedPassportsCount = passportQuery.filter(
    (p) => p.status === "published",
  ).length;

  const completedProfilesCount = passportQuery.filter(
    (p) => p.readinessScore >= 50,
  ).length;

  const completedAssessmentsCount = packages.filter(
    (p) =>
      Array.isArray(p.completedDeliverables) &&
      (p.completedDeliverables as string[]).some((d) =>
        d.toLowerCase().includes("assessment"),
      ),
  ).length;

  const passportIds = passportQuery.map((p) => p.id);
  let shareLinksCreatedCount = 0;
  if (passportIds.length > 0) {
    const links = await db
      .select()
      .from(passportShareLinks)
      .where(inArray(passportShareLinks.passportId, passportIds));
    shareLinksCreatedCount = links.length;
  }

  const sponsorRecords =
    cohortId && athleteIds.length > 0
      ? await db
          .select()
          .from(sponsorReadinessRecords)
          .where(inArray(sponsorReadinessRecords.athleteId, athleteIds))
      : cohortId
        ? []
        : await db.select().from(sponsorReadinessRecords);

  const sponsorReadyAthletesCount = sponsorRecords.filter((r) =>
    ["approved", "share_ready"].includes(r.status),
  ).length;

  const offlineRevenueCents = packages.reduce((sum, p) => {
    const ledgerNet = proofSprintLedgerNetCents(p);
    if (ledgerNet !== null) return sum + ledgerNet;
    if (p.paymentStatus === "paid_offline" && p.priceCents) {
      return sum + p.priceCents;
    }
    if (p.paymentStatus === "deposit_recorded" && p.depositAmountCents) {
      return sum + p.depositAmountCents;
    }
    return sum;
  }, 0);

  const sponsorPipelineCents = sponsorRecords.reduce((sum, r) => {
    const pipeline = (r.metadata as { pipelineCents?: number } | null)
      ?.pipelineCents;
    return sum + (pipeline ?? 0);
  }, 0);

  const snapshot: SafePilotProofMetrics = {
    metricDate,
    paidAthletesCount,
    interestedAthletesCount,
    registeredAthletesCount,
    completedProfilesCount,
    completedAssessmentsCount,
    publishedPassportsCount,
    shareLinksCreatedCount,
    sponsorReadyAthletesCount,
    offlineRevenueCents,
    sponsorPipelineCents,
  };

  const now = new Date();

  const [existingRow] = cohortId
    ? await db
        .select()
        .from(pilotProofMetrics)
        .where(
          and(
            eq(pilotProofMetrics.cohortId, cohortId),
            eq(pilotProofMetrics.metricDate, metricDate),
          ),
        )
        .limit(1)
    : await db
        .select()
        .from(pilotProofMetrics)
        .where(
          and(
            isNull(pilotProofMetrics.cohortId),
            eq(pilotProofMetrics.metricDate, metricDate),
          ),
        )
        .limit(1);

  const metricsData = {
    paidAthletesCount,
    interestedAthletesCount,
    registeredAthletesCount,
    completedProfilesCount,
    completedAssessmentsCount,
    publishedPassportsCount,
    shareLinksCreatedCount,
    sponsorReadyAthletesCount,
    offlineRevenueCents,
    sponsorPipelineCents,
    updatedAt: now,
  };

  if (existingRow) {
    await db
      .update(pilotProofMetrics)
      .set(metricsData)
      .where(eq(pilotProofMetrics.id, existingRow.id));

    return {
      metricsId: existingRow.id,
      cohortId,
      metricDate,
      created: false,
      updated: true,
      snapshot,
    };
  }

  const [row] = await db
    .insert(pilotProofMetrics)
    .values({
      cohortId,
      metricDate,
      ...metricsData,
    })
    .returning({ id: pilotProofMetrics.id });

  return {
    metricsId: row!.id,
    cohortId,
    metricDate,
    created: true,
    updated: false,
    snapshot,
  };
}
