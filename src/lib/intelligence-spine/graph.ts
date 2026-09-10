import type { AppReportRow } from "@/db/schema";

export type GraphNodeState = {
  id: string;
  label: string;
  domain: string;
  currentState: string;
  trend: "up" | "flat" | "down" | "insufficient_data";
  evidenceCount: number;
  lastUpdatedAt: string | null;
  sourceApps: string[];
  dataCompleteness: number; // 0-1
  confidence: number | null; // null when unknown — never invent 0
  relatedGoals: string[];
  relatedRisks: string[];
  relatedOpportunities: string[];
  evidenceEventIds: string[];
};

export type AthleteGraphViewModel = {
  nodes: GraphNodeState[];
  totalEvidence: number;
  sourceApps: string[];
  lastUpdatedAt: string | null;
};

const NODE_DEFS: Array<{
  id: string;
  label: string;
  domain: string;
  eventPrefixes: string[];
  sourceApp?: string;
}> = [
  {
    id: "movement_performance",
    label: "Movement & performance",
    domain: "physical_capacity",
    eventPrefixes: ["performance."],
    sourceApp: "vanta",
  },
  {
    id: "training_consistency",
    label: "Training consistency",
    domain: "mindset_behavior",
    eventPrefixes: ["performance.training_session"],
    sourceApp: "vanta",
  },
  {
    id: "form_risk",
    label: "Form & movement quality flags",
    domain: "movement_quality",
    eventPrefixes: ["performance.form_flagged"],
    sourceApp: "vanta",
  },
  {
    id: "recruiting_signal",
    label: "Recruiting interest",
    domain: "opportunity_identity",
    eventPrefixes: ["recruiting."],
    sourceApp: "nil_roster",
  },
  {
    id: "nil_readiness",
    label: "NIL readiness & opportunities",
    domain: "opportunity_identity",
    eventPrefixes: ["nil."],
    sourceApp: "nil_roster",
  },
  {
    id: "brand_portfolio",
    label: "Brand & portfolio proof",
    domain: "opportunity_identity",
    eventPrefixes: ["portfolio.", "brand.", "athlete.profile"],
    sourceApp: "nil_roster",
  },
  {
    id: "gamespeed_practice",
    label: "GameSpeed practice rounds",
    domain: "physical_capacity",
    eventPrefixes: ["gamespeed."],
    sourceApp: "gamespeed",
  },
];

function matchesNode(report: AppReportRow, def: (typeof NODE_DEFS)[number]): boolean {
  if (def.sourceApp && report.sourceApp !== def.sourceApp) return false;
  return def.eventPrefixes.some((p) => report.eventType.startsWith(p));
}

function trendFor(reports: AppReportRow[]): GraphNodeState["trend"] {
  if (reports.length < 2) return "insufficient_data";
  const sorted = [...reports].sort(
    (a, b) => a.occurredAt.getTime() - b.occurredAt.getTime(),
  );
  const mid = Math.floor(sorted.length / 2);
  const first = sorted.slice(0, mid).length;
  const second = sorted.slice(mid).length;
  if (second > first) return "up";
  if (second < first) return "down";
  return "flat";
}

function avgConfidence(reports: AppReportRow[]): number | null {
  const scores = reports
    .map((r) => (r.confidence as { score?: number }).score)
    .filter((s): s is number => typeof s === "number");
  if (scores.length === 0) return null;
  return scores.reduce((a, b) => a + b, 0) / scores.length;
}

export function buildAthleteGraphFromReports(
  reports: AppReportRow[],
): AthleteGraphViewModel {
  const nodes: GraphNodeState[] = NODE_DEFS.map((def) => {
    const matched = reports.filter((r) => matchesNode(r, def));
    const last = matched
      .map((r) => r.occurredAt)
      .sort((a, b) => b.getTime() - a.getTime())[0];

    let currentState = "no_evidence";
    if (matched.length > 0) {
      currentState =
        def.id === "form_risk"
          ? "flags_present"
          : matched.length >= 3
            ? "active"
            : "emerging";
    }

    const relatedRisks =
      def.id === "form_risk" && matched.length > 0
        ? ["Form flag requires coach/trainer review — not a medical diagnosis"]
        : [];
    const relatedOpportunities =
      def.id === "nil_readiness" && matched.length > 0
        ? ["Review NIL opportunity with human approval before outreach"]
        : [];

    return {
      id: def.id,
      label: def.label,
      domain: def.domain,
      currentState,
      trend: trendFor(matched),
      evidenceCount: matched.length,
      lastUpdatedAt: last?.toISOString() ?? null,
      sourceApps: [...new Set(matched.map((r) => r.sourceApp))],
      dataCompleteness: Math.min(1, matched.length / 3),
      confidence: avgConfidence(matched),
      relatedGoals: [],
      relatedRisks,
      relatedOpportunities,
      evidenceEventIds: matched.map((r) => r.eventId),
    };
  });

  const lastUpdatedAt =
    reports
      .map((r) => r.occurredAt)
      .sort((a, b) => b.getTime() - a.getTime())[0]
      ?.toISOString() ?? null;

  return {
    nodes,
    totalEvidence: reports.length,
    sourceApps: [...new Set(reports.map((r) => r.sourceApp))],
    lastUpdatedAt,
  };
}
