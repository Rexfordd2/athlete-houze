import type { AppReportRow } from "@/db/schema";
import type { StakeholderRole } from "./contract";
import { ROLE_FIELD_ACCESS } from "./role-access";
import { publicSafeNilSummary } from "./nil-roster-privacy";
import { currentNilOpportunityReport } from "./nil-roster-revisions";

export type PassportField =
  | {
      key: string;
      label: string;
      value: string | number | boolean;
      sourceApp: string;
      evidenceEventId: string;
      occurredAt: string;
      restricted: false;
    }
  | {
      key: string;
      label: string;
      value: null;
      reason: "unauthorized" | "missing";
      restricted: true;
    };

export type AthletePassportView = {
  athleteId: string;
  viewerRole: StakeholderRole;
  identity: { displayHint: string; sportContext: string };
  fields: PassportField[];
  readinessIndicators: Array<{
    key: string;
    label: string;
    status: "ready" | "building" | "unknown";
    evidenceEventIds: string[];
  }>;
  verifiedEvidenceCount: number;
  generatedAt: string;
};

function fieldFromReport(
  key: string,
  label: string,
  report: AppReportRow | undefined,
  allowed: boolean,
): PassportField {
  if (!allowed) {
    return { key, label, value: null, reason: "unauthorized", restricted: true };
  }
  if (!report) {
    return { key, label, value: null, reason: "missing", restricted: true };
  }
  const payload = report.payload as { summary?: string; title?: string };
  const value = payload.summary ?? payload.title ?? report.eventType;
  return {
    key,
    label,
    value,
    sourceApp: report.sourceApp,
    evidenceEventId: report.eventId,
    occurredAt: report.occurredAt.toISOString(),
    restricted: false,
  };
}

function latestOf(
  reports: AppReportRow[],
  predicate: (r: AppReportRow) => boolean,
): AppReportRow | undefined {
  return [...reports]
    .filter(predicate)
    .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())[0];
}

function nilReadinessField(
  reports: AppReportRow[],
  allowed: boolean,
): PassportField {
  if (!allowed) {
    return {
      key: "nil_readiness",
      label: "NIL activity",
      value: null,
      reason: "unauthorized",
      restricted: true,
    };
  }
  const current =
    currentNilOpportunityReport(reports) ??
    latestOf(reports, (x) => x.eventType === "nil.readiness.updated");
  if (!current) {
    return {
      key: "nil_readiness",
      label: "NIL activity",
      value: null,
      reason: "missing",
      restricted: true,
    };
  }
  return {
    key: "nil_readiness",
    label: "NIL activity",
    value: publicSafeNilSummary(current.payload),
    sourceApp: current.sourceApp,
    evidenceEventId: current.eventId,
    occurredAt: current.occurredAt.toISOString(),
    restricted: false,
  };
}

/**
 * Permission-aware passport projection from spine reports.
 * Restricted categories (health/recovery/education/private contact/compliance/minor)
 * are never included from cross-app reports.
 */
export function buildPassportFromReports(opts: {
  athleteId: string;
  viewerRole: StakeholderRole;
  reports: AppReportRow[];
  displayName?: string;
}): AthletePassportView {
  const access = ROLE_FIELD_ACCESS[opts.viewerRole];
  const r = opts.reports;

  const fields: PassportField[] = [
    fieldFromReport(
      "performance_summary",
      "Performance proof",
      latestOf(r, (x) => x.sourceApp === "vanta"),
      access.has("performance_summary"),
    ),
    fieldFromReport(
      "achievements",
      "Achievements",
      latestOf(r, (x) => x.eventType === "recruiting.achievement.added"),
      access.has("achievements"),
    ),
    fieldFromReport(
      "recruiting_profile",
      "Recruiting profile",
      latestOf(
        r,
        (x) =>
          x.eventType === "athlete.profile.updated" ||
          x.eventType === "recruiting.interest.updated",
      ),
      access.has("recruiting_profile"),
    ),
    fieldFromReport(
      "portfolio",
      "Portfolio & highlights",
      latestOf(r, (x) => x.eventType === "portfolio.asset.added"),
      access.has("portfolio"),
    ),
    fieldFromReport(
      "brand_metrics",
      "Brand metrics",
      latestOf(r, (x) => x.eventType === "brand.metric.updated"),
      access.has("brand_metrics"),
    ),
    nilReadinessField(r, access.has("nil_readiness")),
  ];

  const readinessIndicators = [
    {
      key: "performance",
      label: "Performance evidence",
      status: (r.some((x) => x.sourceApp === "vanta")
        ? "ready"
        : "unknown") as "ready" | "building" | "unknown",
      evidenceEventIds: r
        .filter((x) => x.sourceApp === "vanta")
        .map((x) => x.eventId)
        .slice(0, 5),
    },
    {
      key: "opportunity",
      label: "Opportunity evidence",
      status: (r.some((x) => x.sourceApp === "nil_roster")
        ? "building"
        : "unknown") as "ready" | "building" | "unknown",
      evidenceEventIds: r
        .filter((x) => x.sourceApp === "nil_roster")
        .map((x) => x.eventId)
        .slice(0, 5),
    },
  ];

  return {
    athleteId: opts.athleteId,
    viewerRole: opts.viewerRole,
    identity: {
      displayHint: opts.displayName ?? "Athlete",
      sportContext: "football",
    },
    fields,
    readinessIndicators,
    verifiedEvidenceCount: r.length,
    generatedAt: new Date().toISOString(),
  };
}
