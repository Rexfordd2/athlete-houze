import { desc, eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  customerDiscoveryInterviews,
  gtmContacts,
  gtmProofMetrics,
  outreachDrafts,
  partnerPipelineRecords,
  pilotCommitments,
} from "@/db/schema";
import { toSafeDiscoveryInterview } from "./record-customer-discovery-interview";
import { toSafeGtmContact } from "./create-gtm-contact";
import { toSafePartnerPipelineRecord } from "./upsert-partner-pipeline-record";
import { toSafePilotCommitment } from "./create-pilot-commitment";
import { toSafeOutreachDraft } from "./create-outreach-draft";
import type {
  ContactSegmentSummary,
  ConversionMilestone,
  GtmInvestorProofSummary,
  GtmProofDashboard,
  MissingProofItem,
  SafeGtmProofMetrics,
} from "./types";

export interface GetGtmProofDashboardInput {
  cohortId?: string;
}

function buildContactSummary(
  contacts: ReturnType<typeof toSafeGtmContact>[],
): ContactSegmentSummary[] {
  const segments = new Map<string, { count: number; qualified: number }>();

  for (const contact of contacts) {
    const existing = segments.get(contact.contactType) ?? {
      count: 0,
      qualified: 0,
    };
    existing.count++;
    if (["qualified", "converted"].includes(contact.status)) {
      existing.qualified++;
    }
    segments.set(contact.contactType, existing);
  }

  return Array.from(segments.entries()).map(([segment, data]) => ({
    segment: segment as ContactSegmentSummary["segment"],
    count: data.count,
    qualified: data.qualified,
  }));
}

function buildConversionMilestones(
  metrics: SafeGtmProofMetrics | null,
  interviews: ReturnType<typeof toSafeDiscoveryInterview>[],
  commitments: ReturnType<typeof toSafePilotCommitment>[],
): ConversionMilestone[] {
  const completedInterviews = interviews.filter((i) => i.status === "completed").length;
  const qualifiedContacts = metrics?.qualifiedContactsCount ?? 0;
  const foundingReservations = metrics?.foundingReservationsCount ?? 0;
  const publishedPassports = metrics?.publishedPassportsCount ?? 0;
  const sponsorLois = metrics?.sponsorLoiCount ?? 0;
  const confirmedRevenue = metrics?.confirmedRevenueCents ?? 0;

  return [
    {
      key: "discovery_interviews",
      label: "Customer discovery interviews completed",
      achieved: completedInterviews >= 3,
      count: completedInterviews,
    },
    {
      key: "qualified_contacts",
      label: "Qualified contacts in pipeline",
      achieved: qualifiedContacts >= 2,
      count: qualifiedContacts,
    },
    {
      key: "founding_reservations",
      label: "Founding athlete reservations",
      achieved: foundingReservations >= 1,
      count: foundingReservations,
    },
    {
      key: "published_passports",
      label: "Published athlete passports",
      achieved: publishedPassports >= 1,
      count: publishedPassports,
    },
    {
      key: "sponsor_loi",
      label: "Sponsor LOIs or commitments",
      achieved: sponsorLois >= 1,
      count: sponsorLois,
    },
    {
      key: "confirmed_revenue",
      label: "Confirmed revenue (evidenced only)",
      achieved: confirmedRevenue > 0,
      count: confirmedRevenue,
    },
    {
      key: "pilot_commitments",
      label: "Active pilot commitments",
      achieved: commitments.filter((c) =>
        ["verbal", "written", "loi_received", "active"].includes(c.status),
      ).length >= 1,
      count: commitments.length,
    },
  ];
}

function buildInvestorProofSummary(
  metrics: SafeGtmProofMetrics | null,
  milestones: ConversionMilestone[],
): GtmInvestorProofSummary {
  const proven: string[] = [];
  const notProvenYet: string[] = [];
  const missingEvidence: string[] = [];
  const nextProofActions: string[] = [];

  if (metrics) {
    if (metrics.interviewsCompletedCount > 0) {
      proven.push(
        `${metrics.interviewsCompletedCount} customer discovery interviews completed`,
      );
    } else {
      notProvenYet.push("Customer discovery interviews");
      nextProofActions.push("Complete 3+ founder-led discovery interviews");
    }

    if (metrics.qualifiedContactsCount > 0) {
      proven.push(`${metrics.qualifiedContactsCount} qualified contacts tracked`);
    } else {
      notProvenYet.push("Qualified contact pipeline");
      nextProofActions.push("Qualify at least 2 interested contacts");
    }

    if (metrics.foundingReservationsCount > 0) {
      proven.push(
        `${metrics.foundingReservationsCount} founding athlete reservations logged`,
      );
    } else {
      notProvenYet.push("Founding athlete reservations");
      nextProofActions.push("Log at least 1 founding athlete reservation");
    }

    if (metrics.publishedPassportsCount > 0) {
      proven.push(`${metrics.publishedPassportsCount} published passports`);
    } else {
      notProvenYet.push("Published athlete passports");
    }

    if (metrics.confirmedRevenueCents > 0) {
      proven.push(
        `$${(metrics.confirmedRevenueCents / 100).toFixed(2)} confirmed revenue (evidenced)`,
      );
    } else {
      notProvenYet.push("Confirmed revenue");
      missingEvidence.push("No evidenced revenue confirmations yet");
    }

    if (metrics.sponsorLoiCount > 0) {
      proven.push(`${metrics.sponsorLoiCount} sponsor LOI/commitments`);
    } else {
      notProvenYet.push("Sponsor LOIs");
      nextProofActions.push("Track sponsor interest or LOI commitment");
    }

    if (metrics.pipelineValueCents > 0) {
      proven.push(
        `$${(metrics.pipelineValueCents / 100).toFixed(2)} pipeline value (unconfirmed)`,
      );
    }
  } else {
    notProvenYet.push("GTM metrics not computed yet");
    nextProofActions.push("Run Compute GTM Metrics");
  }

  const achieved = milestones.filter((m) => m.achieved).length;
  if (achieved < 3) {
    nextProofActions.push("Achieve at least 3 conversion milestones");
  }

  return { proven, notProvenYet, missingEvidence, nextProofActions };
}

function buildMissingProofChecklist(
  metrics: SafeGtmProofMetrics | null,
  interviews: ReturnType<typeof toSafeDiscoveryInterview>[],
  partners: ReturnType<typeof toSafePartnerPipelineRecord>[],
  drafts: ReturnType<typeof toSafeOutreachDraft>[],
): MissingProofItem[] {
  const items: MissingProofItem[] = [];

  if (!metrics) {
    items.push({
      key: "no_metrics",
      label: "Compute GTM proof metrics snapshot",
      severity: "warning",
    });
  }

  const completed = interviews.filter((i) => i.status === "completed").length;
  if (completed < 3) {
    items.push({
      key: "few_interviews",
      label: `Only ${completed} completed discovery interviews (target: 3+)`,
      severity: "warning",
    });
  }

  if (partners.length === 0) {
    items.push({
      key: "no_partners",
      label: "No partner pipeline records yet",
      severity: "info",
    });
  }

  if (drafts.length === 0) {
    items.push({
      key: "no_drafts",
      label: "No outreach drafts created",
      severity: "info",
    });
  }

  if (metrics && metrics.confirmedRevenueCents === 0) {
    items.push({
      key: "no_confirmed_revenue",
      label: "No confirmed revenue with evidence",
      severity: "info",
    });
  }

  return items;
}

export async function getGtmProofDashboard(
  db: DbClient,
  input: GetGtmProofDashboardInput = {},
): Promise<GtmProofDashboard> {
  const contactRows = await db.select().from(gtmContacts);
  const interviewRows = await db.select().from(customerDiscoveryInterviews);
  const partnerRows = await db.select().from(partnerPipelineRecords);
  const commitmentRows = await db.select().from(pilotCommitments);
  const draftRows = await db.select().from(outreachDrafts);

  const filteredCommitments = input.cohortId
    ? commitmentRows.filter(
        (c) => c.cohortId === input.cohortId || c.cohortId === null,
      )
    : commitmentRows;

  let latestMetricsRow: typeof gtmProofMetrics.$inferSelect | undefined;

  if (input.cohortId) {
    [latestMetricsRow] = await db
      .select()
      .from(gtmProofMetrics)
      .where(eq(gtmProofMetrics.cohortId, input.cohortId))
      .orderBy(desc(gtmProofMetrics.metricDate))
      .limit(1);
  } else {
    [latestMetricsRow] = await db
      .select()
      .from(gtmProofMetrics)
      .orderBy(desc(gtmProofMetrics.metricDate))
      .limit(1);
  }

  const latestMetrics: SafeGtmProofMetrics | null = latestMetricsRow
    ? {
        metricKey: latestMetricsRow.metricKey,
        metricDate: latestMetricsRow.metricDate,
        interviewsCompletedCount: latestMetricsRow.interviewsCompletedCount,
        parentInterviewsCount: latestMetricsRow.parentInterviewsCount,
        athleteInterviewsCount: latestMetricsRow.athleteInterviewsCount,
        coachInterviewsCount: latestMetricsRow.coachInterviewsCount,
        sponsorInterviewsCount: latestMetricsRow.sponsorInterviewsCount,
        qualifiedContactsCount: latestMetricsRow.qualifiedContactsCount,
        foundingReservationsCount: latestMetricsRow.foundingReservationsCount,
        activePackagesCount: latestMetricsRow.activePackagesCount,
        completedPassportsCount: latestMetricsRow.completedPassportsCount,
        publishedPassportsCount: latestMetricsRow.publishedPassportsCount,
        pilotCommitmentsCount: latestMetricsRow.pilotCommitmentsCount,
        sponsorPipelineCount: latestMetricsRow.sponsorPipelineCount,
        sponsorLoiCount: latestMetricsRow.sponsorLoiCount,
        confirmedRevenueCents: latestMetricsRow.confirmedRevenueCents,
        pipelineValueCents: latestMetricsRow.pipelineValueCents,
      }
    : null;

  const contacts = contactRows.map(toSafeGtmContact);
  const interviews = interviewRows.map(toSafeDiscoveryInterview);
  const partners = partnerRows.map(toSafePartnerPipelineRecord);
  const commitments = filteredCommitments.map(toSafePilotCommitment);
  const drafts = draftRows.map(toSafeOutreachDraft);

  const conversionMilestones = buildConversionMilestones(
    latestMetrics,
    interviews,
    commitments,
  );

  return {
    latestMetrics,
    contacts,
    contactSummary: buildContactSummary(contacts),
    discoveryInterviews: interviews,
    partnerPipeline: partners,
    pilotCommitments: commitments,
    outreachDrafts: drafts,
    conversionMilestones,
    investorProofSummary: buildInvestorProofSummary(latestMetrics, conversionMilestones),
    missingProofChecklist: buildMissingProofChecklist(
      latestMetrics,
      interviews,
      partners,
      drafts,
    ),
  };
}

export async function getGtmProofSummary(
  db: DbClient,
): Promise<{ hasData: boolean; interviewsCount: number; pipelineStage: string } | null> {
  const dashboard = await getGtmProofDashboard(db, {});
  const hasContacts = dashboard.contactSummary.length > 0;
  const hasMetrics = dashboard.latestMetrics !== null;

  if (!hasContacts && !hasMetrics && dashboard.discoveryInterviews.length === 0) {
    return null;
  }

  const completed = dashboard.discoveryInterviews.filter(
    (i) => i.status === "completed",
  ).length;

  const pipelineStage =
    dashboard.latestMetrics && dashboard.latestMetrics.sponsorLoiCount > 0
      ? "Sponsor pipeline"
      : dashboard.latestMetrics && dashboard.latestMetrics.foundingReservationsCount > 0
        ? "Founding athlete wedge"
        : completed > 0
          ? "Customer discovery"
          : "GTM setup";

  return {
    hasData: true,
    interviewsCount: completed,
    pipelineStage,
  };
}
