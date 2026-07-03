import { desc, eq, inArray } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  assessmentEventRegistrations,
  assessmentEvents,
  foundingAthletePackages,
  pilotCohortAthletes,
  pilotCohorts,
  pilotProofMetrics,
  sponsorReadinessRecords,
} from "@/db/schema";
import { toSafeSponsorReadinessRecord } from "./generate-sponsor-readiness-record";
import { toSafeEventRegistration } from "./register-athlete-for-assessment-event";
import type {
  ConversionFunnel,
  InvestorProofSummary,
  MissingProofItem,
  PilotProofDashboard,
  SafeFoundingPackage,
  SafePilotProofMetrics,
} from "./types";

export interface GetPilotProofDashboardInput {
  cohortId?: string;
  cohortKey?: string;
}

function toSafeFoundingPackage(
  row: typeof foundingAthletePackages.$inferSelect,
): SafeFoundingPackage {
  return {
    id: row.id,
    athleteId: row.athleteId,
    packageKey: row.packageKey,
    packageName: row.packageName,
    status: row.status,
    paymentStatus: row.paymentStatus,
    priceCents: row.priceCents,
    depositAmountCents: row.depositAmountCents,
    deliverables: (row.deliverables as string[]) ?? [],
    completedDeliverables: (row.completedDeliverables as string[]) ?? [],
    passportId: row.passportId,
    assessmentReportId: row.assessmentReportId,
    shareLinkId: row.shareLinkId,
  };
}

function buildConversionFunnel(
  registrations: typeof assessmentEventRegistrations.$inferSelect[],
  packages: typeof foundingAthletePackages.$inferSelect[],
  sponsorRecords: typeof sponsorReadinessRecords.$inferSelect[],
): ConversionFunnel {
  return {
    interested: registrations.filter((r) => r.status === "interested").length,
    registered: registrations.filter((r) =>
      ["registered", "attended", "completed"].includes(r.status),
    ).length,
    attended: registrations.filter((r) =>
      ["attended", "completed"].includes(r.status),
    ).length,
    assessmentCompleted: registrations.filter((r) => r.status === "completed")
      .length,
    passportPublished: packages.filter((p) => p.passportId !== null).length,
    shareLinkCreated: packages.filter((p) => p.shareLinkId !== null).length,
    sponsorReady: sponsorRecords.filter((r) =>
      ["approved", "share_ready"].includes(r.status),
    ).length,
    packageActiveOrCompleted: packages.filter((p) =>
      ["active", "completed"].includes(p.status),
    ).length,
  };
}

function buildMissingProofItems(
  funnel: ConversionFunnel,
  cohort: typeof pilotCohorts.$inferSelect | null,
): MissingProofItem[] {
  const items: MissingProofItem[] = [];
  if (!cohort) {
    items.push({
      key: "no_cohort",
      label: "Create a pilot cohort to start proof tracking",
      severity: "warning",
    });
    return items;
  }
  if (funnel.registered === 0) {
    items.push({
      key: "no_registrations",
      label: "No assessment event registrations yet",
      severity: "warning",
    });
  }
  if (funnel.passportPublished === 0) {
    items.push({
      key: "no_published_passport",
      label: "No published passports linked to packages",
      severity: "info",
    });
  }
  if (funnel.shareLinkCreated === 0) {
    items.push({
      key: "no_share_links",
      label: "No share links created for opportunity profiles",
      severity: "info",
    });
  }
  if (funnel.sponsorReady === 0) {
    items.push({
      key: "no_sponsor_ready",
      label: "No sponsor-ready athletes yet — generate readiness records",
      severity: "info",
    });
  }
  return items;
}

function buildInvestorSummary(
  cohort: typeof pilotCohorts.$inferSelect | null,
  metrics: SafePilotProofMetrics | null,
  funnel: ConversionFunnel,
): InvestorProofSummary {
  const enrolled = cohort?.enrolledAthleteCount ?? 0;
  const target = cohort?.targetAthleteCount ?? 0;

  return {
    headline: cohort
      ? `${cohort.name}: ${enrolled}/${target} athletes enrolled`
      : "Pilot proof wedge not initialized",
    wedgeStage:
      funnel.sponsorReady > 0
        ? "Sponsor readiness proof"
        : funnel.passportPublished > 0
          ? "Passport + momentum proof"
          : funnel.registered > 0
            ? "Assessment event funnel"
            : "Cohort setup",
    proofHighlights: [
      `${funnel.registered} registered for assessment events`,
      `${funnel.passportPublished} passports linked to packages`,
      `${funnel.shareLinkCreated} share links created`,
      `${funnel.sponsorReady} sponsor-ready athletes`,
    ],
    revenueNote: metrics
      ? `Offline revenue manually recorded: $${(metrics.offlineRevenueCents / 100).toFixed(2)}`
      : "No offline revenue recorded yet",
    pipelineNote: metrics
      ? `Sponsor pipeline manually tracked: $${(metrics.sponsorPipelineCents / 100).toFixed(2)}`
      : "No sponsor pipeline recorded yet",
  };
}

export async function getPilotProofDashboard(
  db: DbClient,
  input: GetPilotProofDashboardInput = {},
): Promise<PilotProofDashboard> {
  let cohort: typeof pilotCohorts.$inferSelect | null = null;

  if (input.cohortId) {
    const [row] = await db
      .select()
      .from(pilotCohorts)
      .where(eq(pilotCohorts.id, input.cohortId))
      .limit(1);
    cohort = row ?? null;
  } else if (input.cohortKey) {
    const [row] = await db
      .select()
      .from(pilotCohorts)
      .where(eq(pilotCohorts.cohortKey, input.cohortKey))
      .limit(1);
    cohort = row ?? null;
  } else {
    const [row] = await db
      .select()
      .from(pilotCohorts)
      .orderBy(desc(pilotCohorts.createdAt))
      .limit(1);
    cohort = row ?? null;
  }

  if (!cohort) {
    return {
      cohort: null,
      counts: {
        enrolledAthletes: 0,
        activeEvents: 0,
        foundingPackages: 0,
        sponsorReadinessRecords: 0,
      },
      assessmentEvents: [],
      registrations: [],
      foundingPackages: [],
      sponsorReadinessRecords: [],
      latestMetrics: null,
      conversionFunnel: {
        interested: 0,
        registered: 0,
        attended: 0,
        assessmentCompleted: 0,
        passportPublished: 0,
        shareLinkCreated: 0,
        sponsorReady: 0,
        packageActiveOrCompleted: 0,
      },
      missingProofItems: buildMissingProofItems(
        {
          interested: 0,
          registered: 0,
          attended: 0,
          assessmentCompleted: 0,
          passportPublished: 0,
          shareLinkCreated: 0,
          sponsorReady: 0,
          packageActiveOrCompleted: 0,
        },
        null,
      ),
      investorProofSummary: buildInvestorSummary(null, null, {
        interested: 0,
        registered: 0,
        attended: 0,
        assessmentCompleted: 0,
        passportPublished: 0,
        shareLinkCreated: 0,
        sponsorReady: 0,
        packageActiveOrCompleted: 0,
      }),
    };
  }

  const events = await db
    .select()
    .from(assessmentEvents)
    .where(eq(assessmentEvents.cohortId, cohort.id))
    .orderBy(desc(assessmentEvents.eventDate));

  const eventIds = events.map((e) => e.id);
  const registrations =
    eventIds.length > 0
      ? await db
          .select()
          .from(assessmentEventRegistrations)
          .where(inArray(assessmentEventRegistrations.eventId, eventIds))
      : [];

  const enrollments = await db
    .select()
    .from(pilotCohortAthletes)
    .where(eq(pilotCohortAthletes.cohortId, cohort.id));

  const athleteIds = enrollments.map((e) => e.athleteId);

  const packages =
    athleteIds.length > 0
      ? await db
          .select()
          .from(foundingAthletePackages)
          .where(inArray(foundingAthletePackages.athleteId, athleteIds))
      : await db
          .select()
          .from(foundingAthletePackages)
          .where(eq(foundingAthletePackages.cohortId, cohort.id));

  const sponsorRecords =
    athleteIds.length > 0
      ? await db
          .select()
          .from(sponsorReadinessRecords)
          .where(inArray(sponsorReadinessRecords.athleteId, athleteIds))
      : [];

  const [latestMetricsRow] = await db
    .select()
    .from(pilotProofMetrics)
    .where(eq(pilotProofMetrics.cohortId, cohort.id))
    .orderBy(desc(pilotProofMetrics.metricDate))
    .limit(1);

  const funnel = buildConversionFunnel(registrations, packages, sponsorRecords);

  const latestMetrics: SafePilotProofMetrics | null = latestMetricsRow
    ? {
        metricDate: latestMetricsRow.metricDate,
        paidAthletesCount: latestMetricsRow.paidAthletesCount,
        interestedAthletesCount: latestMetricsRow.interestedAthletesCount,
        registeredAthletesCount: latestMetricsRow.registeredAthletesCount,
        completedProfilesCount: latestMetricsRow.completedProfilesCount,
        completedAssessmentsCount: latestMetricsRow.completedAssessmentsCount,
        publishedPassportsCount: latestMetricsRow.publishedPassportsCount,
        shareLinksCreatedCount: latestMetricsRow.shareLinksCreatedCount,
        sponsorReadyAthletesCount: latestMetricsRow.sponsorReadyAthletesCount,
        offlineRevenueCents: latestMetricsRow.offlineRevenueCents,
        sponsorPipelineCents: latestMetricsRow.sponsorPipelineCents,
      }
    : null;

  return {
    cohort,
    counts: {
      enrolledAthletes: cohort.enrolledAthleteCount,
      activeEvents: events.filter((e) =>
        ["draft", "scheduled"].includes(e.status),
      ).length,
      foundingPackages: packages.length,
      sponsorReadinessRecords: sponsorRecords.length,
    },
    assessmentEvents: events,
    registrations: registrations.map(toSafeEventRegistration),
    foundingPackages: packages.map(toSafeFoundingPackage),
    sponsorReadinessRecords: sponsorRecords.map(toSafeSponsorReadinessRecord),
    latestMetrics,
    conversionFunnel: funnel,
    missingProofItems: buildMissingProofItems(funnel, cohort),
    investorProofSummary: buildInvestorSummary(cohort, latestMetrics, funnel),
  };
}

export async function getPilotProofSummary(
  db: DbClient,
): Promise<{ hasData: boolean; cohortName: string | null; wedgeStage: string } | null> {
  const dashboard = await getPilotProofDashboard(db, {});
  if (!dashboard.cohort) return null;
  return {
    hasData: true,
    cohortName: dashboard.cohort.name,
    wedgeStage: dashboard.investorProofSummary.wedgeStage,
  };
}
