/**
 * Cross-source Intelligence.
 *
 * SOURCE DATA → signals → Athlete Graph → relationships BETWEEN sources →
 * insights → priorities → next best actions.
 *
 * Deterministic and evidence-cited. Never manufactures measurements,
 * medical claims, or recruiting outcomes.
 */

import type { AppReportRow } from "@/db/schema";
import type { AthleteGraphViewModel } from "./graph";
import type { SpineMomentumResult } from "./momentum";
import {
  isCurrentEvidence,
  isMissingOrStale,
  type FreshnessState,
} from "@/lib/integrations/freshness";
import {
  extractSignalsFromReports,
  trendForNumericSignal,
  type AthleteSignal,
  type MetricTrend,
} from "@/lib/integrations/signals";
import type { IntegrationInventoryItem } from "@/lib/integrations/inventory";

export type EvidenceRef = {
  eventId: string;
  source: string;
  signalType: string;
  timestamp: string;
  summary: string;
};

export type IntelligenceLayer =
  | "current_state"
  | "what_changed"
  | "cross_system"
  | "opportunity"
  | "risk"
  | "priority";

export type IntelligenceInsight = {
  id: string;
  layer: IntelligenceLayer;
  title: string;
  body: string;
  evidence: EvidenceRef[];
  confidence: number;
  freshness: FreshnessState;
  sources: string[];
};

export type NextBestAction = {
  id: string;
  action: string;
  why: string;
  evidence: EvidenceRef[];
  sources: string[];
  expectedPurpose: string;
  confidence: number;
  whoShouldAct: "athlete" | "parent" | "coach" | "trainer" | "operator";
  targetDate: string | null;
  humanApprovalRequired: boolean;
  autopilotCategory: "training" | "recruiting" | "opportunity" | "parent" | "recovery" | "admin";
};

export type IntelligenceAnalysis = {
  currentState: IntelligenceInsight[];
  whatChanged: IntelligenceInsight[];
  crossSystemInsights: IntelligenceInsight[];
  opportunities: IntelligenceInsight[];
  risks: IntelligenceInsight[];
  priorities: IntelligenceInsight[];
  nextBestActions: NextBestAction[];
  generatedAt: string;
  evidenceVersion: string;
  dataAdequacy: "sufficient" | "partial" | "insufficient" | "stale";
};

export type RecruitingContext = {
  targetCount: number;
  valuedTraits: string[];
};

function evidenceFromTrend(trend: MetricTrend, label: string): EvidenceRef[] {
  return trend.evidenceEventIds.slice(0, 6).map((eventId) => ({
    eventId,
    source: trend.source,
    signalType: trend.signalType,
    timestamp: trend.latestAt ?? "",
    summary: label,
  }));
}

function evidenceFromSignals(
  signals: AthleteSignal[],
  label: string,
): EvidenceRef[] {
  return signals.slice(0, 6).map((signal) => ({
    eventId: signal.eventId,
    source: signal.source,
    signalType: signal.signalType,
    timestamp: signal.timestamp,
    summary: label,
  }));
}

function findTrend(
  signals: AthleteSignal[],
  candidates: string[],
  now?: Date,
): MetricTrend | null {
  for (const signalType of candidates) {
    const trend = trendForNumericSignal(signals, signalType, now);
    if (trend.sampleCount > 0) return trend;
  }
  return null;
}

function dataAdequacy(opts: {
  signals: AthleteSignal[];
  integrations: IntegrationInventoryItem[];
}): IntelligenceAnalysis["dataAdequacy"] {
  const current = opts.signals.filter((s) => isCurrentEvidence(s.freshness));
  const ingest = opts.integrations.filter(
    (item) =>
      item.source === "vanta" ||
      item.source === "gamespeed" ||
      item.source === "nil_roster",
  );
  const connected = ingest.filter((item) => item.currentStatus === "Connected");
  if (opts.signals.length === 0) return "insufficient";
  if (current.length === 0) return "stale";
  if (connected.length < 2) return "partial";
  return "sufficient";
}

/**
 * Rule-based synthesis. Each insight lists the event ids that produced it.
 * Missing/stale sources produce gap language, never a fabricated metric.
 */
export function analyzeCrossSource(opts: {
  reports: AppReportRow[];
  graph: AthleteGraphViewModel;
  momentum: SpineMomentumResult;
  integrations: IntegrationInventoryItem[];
  evidenceVersion: string;
  signals?: AthleteSignal[];
  recruiting?: RecruitingContext;
  now?: Date;
}): IntelligenceAnalysis {
  const now = opts.now ?? new Date();
  const signals = opts.signals ?? extractSignalsFromReports(opts.reports, now);
  const currentState: IntelligenceInsight[] = [];
  const whatChanged: IntelligenceInsight[] = [];
  const crossSystemInsights: IntelligenceInsight[] = [];
  const opportunities: IntelligenceInsight[] = [];
  const risks: IntelligenceInsight[] = [];
  const priorities: IntelligenceInsight[] = [];
  const nextBestActions: NextBestAction[] = [];

  const vantaTrend = findTrend(
    signals,
    [
      "vanta.peakVelocity",
      "vanta.overallScore",
      "vanta.acceleration",
    ],
    now,
  );
  const gamespeedTrend = findTrend(
    signals,
    ["gamespeed.score", "gamespeed.accuracy"],
    now,
  );
  const nilSignals = signals.filter((s) => s.source === "nil_roster");
  const vantaSignals = signals.filter((s) => s.source === "vanta");
  const recruitingSignals = signals.filter((s) => s.category === "recruiting");
  const formFlags = opts.reports.filter((r) =>
    r.eventType.startsWith("performance.form_flagged"),
  );

  const vantaConn = opts.integrations.find((i) => i.source === "vanta");
  const gamespeedConn = opts.integrations.find((i) => i.source === "gamespeed");
  const nilConn = opts.integrations.find((i) => i.source === "nil_roster");

  currentState.push({
    id: "current-sources",
    layer: "current_state",
    title: "What Athlete Houze currently knows",
    body:
      signals.length === 0
        ? "No linked source signals are on file for this athlete yet. Graph, Momentum, and recommendations stay empty until verified evidence arrives."
        : `Athlete Houze holds ${signals.length} normalized signal${signals.length === 1 ? "" : "s"} from ${[...new Set(signals.map((s) => s.source))].join(", ")}. Each conclusion below cites those records.`,
    evidence: evidenceFromSignals(signals.slice(0, 8), "linked signal"),
    confidence: signals.length > 0 ? 0.9 : 0.4,
    freshness: signals.some((s) => s.freshness === "current")
      ? "current"
      : signals.length > 0
        ? "stale"
        : "no_data",
    sources: [...new Set(signals.map((s) => s.source))],
  });

  for (const item of opts.integrations.filter(
    (i) => i.source === "vanta" || i.source === "gamespeed" || i.source === "nil_roster",
  )) {
    if (item.currentStatus !== "Connected" || item.reportCount === 0) {
      currentState.push({
        id: `gap-${item.source}`,
        layer: "current_state",
        title: `${item.product} is not current evidence`,
        body: `${item.product} is ${item.currentStatus}. ${item.reason} A missing source is not a low score.`,
        evidence: [],
        confidence: 0.95,
        freshness: item.lifecycle === "stale" ? "stale" : "no_data",
        sources: [item.source],
      });
    }
  }

  if (gamespeedTrend && gamespeedTrend.sampleCount > 0) {
    const staleNote = isMissingOrStale(gamespeedTrend.freshness)
      ? " These GameSpeed values are not recent enough to treat as current evidence."
      : "";
    const change =
      gamespeedTrend.direction === "insufficient_data"
        ? "Not enough GameSpeed rounds are on file to describe a trend."
        : `App-recorded GameSpeed practice scores are ${gamespeedTrend.direction} across ${gamespeedTrend.sampleCount} rounds (latest ${gamespeedTrend.latest}). This is practice evidence, not independently verified football performance.`;
    whatChanged.push({
      id: "changed-gamespeed",
      layer: "what_changed",
      title: "Cognitive / GameSpeed",
      body: change + staleNote,
      evidence: evidenceFromTrend(gamespeedTrend, "GameSpeed practice score"),
      confidence: isCurrentEvidence(gamespeedTrend.freshness) ? 0.75 : 0.4,
      freshness: gamespeedTrend.freshness,
      sources: ["gamespeed"],
    });
  }

  if (vantaTrend && vantaTrend.sampleCount > 0) {
    const staleNote = isMissingOrStale(vantaTrend.freshness)
      ? " These Vanta values are not recent enough to treat as current evidence."
      : "";
    const change =
      vantaTrend.direction === "insufficient_data"
        ? "Not enough Vanta measurements are on file to describe a physical trend."
        : `Recorded Vanta ${vantaTrend.signalType.replace("vanta.", "")} is ${vantaTrend.direction} across ${vantaTrend.sampleCount} measurements (latest ${vantaTrend.latest}).`;
    whatChanged.push({
      id: "changed-vanta",
      layer: "what_changed",
      title: "Movement / performance",
      body: change + staleNote,
      evidence: evidenceFromTrend(vantaTrend, "Vanta measurement"),
      confidence: isCurrentEvidence(vantaTrend.freshness) ? 0.75 : 0.4,
      freshness: vantaTrend.freshness,
      sources: ["vanta"],
    });
  }

  if (nilSignals.length > 0) {
    whatChanged.push({
      id: "changed-nil",
      layer: "what_changed",
      title: "Identity / NIL Roster",
      body: `${nilSignals.length} NIL Roster signal${nilSignals.length === 1 ? "" : "s"} are linked. Opportunity activity is not athletic merit or guaranteed earnings.`,
      evidence: evidenceFromSignals(nilSignals, "NIL Roster signal"),
      confidence: 0.7,
      freshness: nilSignals.some((s) => s.freshness === "current")
        ? "current"
        : "stale",
      sources: ["nil_roster"],
    });
  }

  const gamespeedCurrent =
    gamespeedTrend &&
    isCurrentEvidence(gamespeedTrend.freshness) &&
    gamespeedTrend.direction === "up";
  const vantaFlatOrDown =
    vantaTrend &&
    isCurrentEvidence(vantaTrend.freshness) &&
    (vantaTrend.direction === "flat" || vantaTrend.direction === "down");
  const recruitingPresent =
    recruitingSignals.length > 0 ||
    (opts.recruiting?.targetCount ?? 0) > 0 ||
    opts.graph.nodes.some(
      (n) => n.id === "recruiting_signal" && n.evidenceCount > 0,
    );

  if (gamespeedCurrent && vantaFlatOrDown) {
    const valued = (opts.recruiting?.valuedTraits ?? []).filter((t) =>
      /explos|first.?step|acceler/i.test(t),
    );
    const recruitingClause = recruitingPresent
      ? valued.length > 0
        ? ` Recruiting targets on file list ${valued.join(", ")} among recorded traits, so the development priority is translating improved processing into first-step physical execution.`
        : " Recruiting-interest evidence is also on file, so the development priority is translating improved processing into first-step physical execution — not a prediction of recruiting outcomes."
      : " No recruiting-interest evidence is cited for this conclusion beyond the two performance sources.";
    const evidence = [
      ...evidenceFromTrend(gamespeedTrend!, "GameSpeed improving"),
      ...evidenceFromTrend(vantaTrend!, "Vanta physical signal flat or down"),
      ...evidenceFromSignals(recruitingSignals, "Recruiting interest"),
    ];
    const recruitingSources = [
      ...new Set(recruitingSignals.map((signal) => signal.source)),
    ];
    crossSystemInsights.push({
      id: "cross-processing-vs-first-step",
      layer: "cross_system",
      title: "Processing is improving while physical first-step evidence is not",
      body: `App-recorded cognitive practice scores are improving while recorded acceleration/velocity evidence has ${vantaTrend!.direction === "down" ? "declined" : "flattened"} in the same window.${recruitingClause} This is a rule-based synthesis of those sources. It is not a medical opinion and not a recruiting-outcome forecast.`,
      evidence,
      confidence: recruitingPresent ? 0.72 : 0.64,
      freshness: "current",
      sources: ["gamespeed", "vanta", ...recruitingSources],
    });
    priorities.push({
      id: "priority-first-step",
      layer: "priority",
      title: "Translate processing gains into first-step work",
      body: "Highest-confidence cross-source gap: cognitive practice is moving while recorded explosiveness is not. Review with coach/trainer before changing training load.",
      evidence,
      confidence: 0.7,
      freshness: "current",
      sources: ["gamespeed", "vanta"],
    });
    nextBestActions.push({
      id: "nba-first-step",
      action:
        "Review a first-step / acceleration block with coach or trainer that stays within existing programming — do not auto-prescribe load",
      why: "GameSpeed practice scores improved while recorded Vanta velocity did not, so the next human-reviewed development focus is translating processing into physical execution.",
      evidence,
      sources: ["gamespeed", "vanta"],
      expectedPurpose:
        "Align cognitive practice with a coached first-step emphasis. Not a medical or recruiting outcome.",
      confidence: 0.7,
      whoShouldAct: "coach",
      targetDate: null,
      humanApprovalRequired: true,
      autopilotCategory: "training",
    });
  }

  if (formFlags.length > 0) {
    const evidence = formFlags.slice(0, 6).map((r) => ({
      eventId: r.eventId,
      source: r.sourceApp,
      signalType: r.eventType,
      timestamp: r.occurredAt.toISOString(),
      summary: "Vanta form flag (non-clinical)",
    }));
    risks.push({
      id: "risk-form-flag",
      layer: "risk",
      title: "Movement-quality flag needs human review",
      body: "Vanta reported a form flag. This is a coaching review item — not a diagnosis, injury prediction, or medical claim.",
      evidence,
      confidence: 0.8,
      freshness: freshnessFromReports(formFlags),
      sources: ["vanta"],
    });
    nextBestActions.push({
      id: "nba-form-review",
      action: "Review the form flag with coach or trainer",
      why: "A Vanta form-flag event is on file and must not be ignored or treated as a clinical finding.",
      evidence,
      sources: ["vanta"],
      expectedPurpose: "Human movement-quality review.",
      confidence: 0.8,
      whoShouldAct: "coach",
      targetDate: null,
      humanApprovalRequired: true,
      autopilotCategory: "training",
    });
  }

  const nilOpps = opts.reports.filter((r) =>
    r.eventType.startsWith("nil.opportunity"),
  );
  if (nilOpps.length > 0) {
    const evidence = nilOpps.slice(0, 6).map((r) => ({
      eventId: r.eventId,
      source: r.sourceApp,
      signalType: r.eventType,
      timestamp: r.occurredAt.toISOString(),
      summary: "NIL opportunity update",
    }));
    opportunities.push({
      id: "opp-nil",
      layer: "opportunity",
      title: "NIL opportunity on file pending human review",
      body: "NIL Roster delivered an opportunity update. It is not a deal, not earnings, and must not auto-convert into outreach.",
      evidence,
      confidence: 0.85,
      freshness: freshnessFromReports(nilOpps),
      sources: ["nil_roster"],
    });
    nextBestActions.push({
      id: "nba-nil-review",
      action: "Human-review the NIL opportunity before any response",
      why: "Opportunity updates require operator/family approval. Athlete Houze does not send outreach or accept deals.",
      evidence,
      sources: ["nil_roster"],
      expectedPurpose: "Keep NIL activity copy-only and human-gated.",
      confidence: 0.95,
      whoShouldAct: "operator",
      targetDate: null,
      humanApprovalRequired: true,
      autopilotCategory: "opportunity",
    });
  }

  if (vantaConn && vantaConn.reportCount === 0) {
    risks.push({
      id: "risk-vanta-missing",
      layer: "risk",
      title: "No recent Vanta evidence",
      body: "Performance Intelligence cannot describe physical trends until a linked Vanta report exists. This is missing data, not a poor metric.",
      evidence: [],
      confidence: 0.9,
      freshness: "no_data",
      sources: ["vanta"],
    });
    nextBestActions.push({
      id: "nba-connect-vanta",
      action: "Connect or capture a Vanta assessment for this athlete",
      why: "The performance dimension has no linked evidence.",
      evidence: [],
      sources: ["vanta"],
      expectedPurpose: "Give Intelligence a physical source to reason from.",
      confidence: 0.9,
      whoShouldAct: "athlete",
      targetDate: null,
      humanApprovalRequired: true,
      autopilotCategory: "training",
    });
  }

  if (gamespeedConn && gamespeedConn.reportCount === 0) {
    risks.push({
      id: "risk-gamespeed-missing",
      layer: "risk",
      title: "No GameSpeed practice evidence",
      body: "Cognitive / GameSpeed is empty. Opening GameSpeed is not a data integration until a completed-round report is linked.",
      evidence: [],
      confidence: 0.9,
      freshness: "no_data",
      sources: ["gamespeed"],
    });
  }

  if (nilConn && nilConn.currentStatus !== "Connected") {
    risks.push({
      id: "risk-nil-disconnected",
      layer: "risk",
      title: "NIL Roster is not Connected",
      body: nilConn.reason,
      evidence: [],
      confidence: 0.9,
      freshness: "no_data",
      sources: ["nil_roster"],
    });
  }

  if (
    opts.momentum.overall.status === "scored" &&
    vantaSignals.length > 0 &&
    nilSignals.length > 0
  ) {
    nextBestActions.push({
      id: "nba-align-family",
      action: "Align parent and coach on this week's proof and recruiting next step",
      why: "Both performance and opportunity evidence are present, so the family check-in has something real to review.",
      evidence: [
        ...evidenceFromSignals(vantaSignals.slice(0, 2), "Performance evidence"),
        ...evidenceFromSignals(nilSignals.slice(0, 2), "Opportunity evidence"),
      ],
      sources: ["vanta", "nil_roster"],
      expectedPurpose: "Shared weekly review. Not automated outreach.",
      confidence: 0.65,
      whoShouldAct: "parent",
      targetDate: null,
      humanApprovalRequired: true,
      autopilotCategory: "parent",
    });
  }

  if (nextBestActions.length === 0) {
    nextBestActions.push({
      id: "nba-maintain",
      action: "Keep connected sources reporting inside the 14-day freshness window",
      why:
        signals.length === 0
          ? "No linked signals exist yet, so the next action is evidence capture rather than a performance judgment."
          : "No urgent cross-source gap fired from current evidence.",
      evidence: evidenceFromSignals(signals.slice(0, 3), "Current evidence"),
      sources: [...new Set(signals.map((s) => s.source))],
      expectedPurpose: "Preserve a current Athlete Graph.",
      confidence: 0.55,
      whoShouldAct: "athlete",
      targetDate: null,
      humanApprovalRequired: false,
      autopilotCategory: "admin",
    });
  }

  const ranked = [...priorities].sort((a, b) => b.confidence - a.confidence);

  return {
    currentState,
    whatChanged,
    crossSystemInsights,
    opportunities,
    risks,
    priorities: ranked,
    nextBestActions,
    generatedAt: now.toISOString(),
    evidenceVersion: opts.evidenceVersion,
    dataAdequacy: dataAdequacy({ signals, integrations: opts.integrations }),
  };
}

function freshnessFromReports(reports: AppReportRow[]): FreshnessState {
  if (reports.length === 0) return "no_data";
  const latest = reports
    .map((r) => r.occurredAt.getTime())
    .sort((a, b) => b - a)[0];
  const age = Date.now() - latest;
  return age > 14 * 24 * 60 * 60 * 1000 ? "stale" : "current";
}

export function filterAnalysisForEvidence(
  analysis: IntelligenceAnalysis,
  allowedEventIds: Set<string>,
): IntelligenceAnalysis {
  const keep = (evidence: EvidenceRef[]) =>
    evidence.filter((item) => allowedEventIds.has(item.eventId));
  const filterInsights = (items: IntelligenceInsight[]) =>
    items
      .map((item) => ({ ...item, evidence: keep(item.evidence) }))
      .filter(
        (item) =>
          item.evidence.length > 0 ||
          item.freshness === "no_data" ||
          item.freshness === "stale" ||
          item.freshness === "partial",
      );
  return {
    ...analysis,
    currentState: filterInsights(analysis.currentState),
    whatChanged: filterInsights(analysis.whatChanged),
    crossSystemInsights: filterInsights(analysis.crossSystemInsights),
    opportunities: filterInsights(analysis.opportunities),
    risks: filterInsights(analysis.risks),
    priorities: filterInsights(analysis.priorities),
    nextBestActions: analysis.nextBestActions.map((item) => ({
      ...item,
      evidence: keep(item.evidence),
    })),
  };
}
