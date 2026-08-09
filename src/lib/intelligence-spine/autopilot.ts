import type { AppReportRow } from "@/db/schema";
import type { SpineMomentumResult } from "./momentum";
import type { AthleteGraphViewModel } from "./graph";

export type AutopilotAction = {
  id: string;
  action: string;
  reason: string;
  linkedEvidenceEventIds: string[];
  owner: "athlete" | "parent" | "coach" | "trainer" | "operator" | "recruiter";
  priority: "high" | "medium" | "low";
  recommendedCadence: string;
  status: "proposed";
  dependencies: string[];
  successCondition: string;
  confidence: number;
  humanApprovalRequired: boolean;
};

export type AutopilotPlanView = {
  actions: AutopilotAction[];
  generatedAt: string;
  notes: string[];
};

function actionId(prefix: string, eventIds: string[]): string {
  return `${prefix}:${eventIds.slice(0, 2).join("+") || "none"}`;
}

/**
 * Deterministic Autopilot Plan from gaps / opportunities.
 * Never auto-sends outreach, accepts deals, or changes training without approval.
 */
export function buildAutopilotFromIntelligence(opts: {
  reports: AppReportRow[];
  momentum: SpineMomentumResult;
  graph: AthleteGraphViewModel;
}): AutopilotPlanView {
  const actions: AutopilotAction[] = [];
  const notes: string[] = [
    "All high-impact actions require human approval. Athlete Houze does not auto-send outreach or accept deals.",
  ];

  const perf = opts.momentum.dimensions.performance;
  if (perf.status === "insufficient_data") {
    actions.push({
      id: actionId("capture-vanta", []),
      action:
        "Capture a Vanta performance assessment once Vanta is Connected (currently may be Not connected)",
      reason:
        "Performance dimension lacks verified evidence — recommendation is rule-based and cites missing proof only",
      linkedEvidenceEventIds: [],
      owner: "athlete",
      priority: "high",
      recommendedCadence: "this week",
      status: "proposed",
      dependencies: [],
      successCondition: "At least one linked Vanta performance report arrives",
      confidence: 0.9,
      humanApprovalRequired: true,
    });
  }

  const opp = opts.momentum.dimensions.opportunity;
  if (opp.status === "insufficient_data") {
    actions.push({
      id: actionId("update-nil", []),
      action:
        "Update NILRoster recruiting interest or readiness once NILRoster is Connected",
      reason:
        "Opportunity dimension lacks verified evidence — do not treat this as a live NILRoster connection",
      linkedEvidenceEventIds: [],
      owner: "athlete",
      priority: "high",
      recommendedCadence: "this week",
      status: "proposed",
      dependencies: [],
      successCondition: "At least one linked NILRoster opportunity report arrives",
      confidence: 0.9,
      humanApprovalRequired: true,
    });
  }

  const formNode = opts.graph.nodes.find((n) => n.id === "form_risk");
  if (formNode && formNode.evidenceCount > 0) {
    actions.push({
      id: actionId("review-form", formNode.evidenceEventIds),
      action: "Review form flag with coach or trainer",
      reason: "Vanta reported a form flag — review movement quality (non-clinical)",
      linkedEvidenceEventIds: formNode.evidenceEventIds,
      owner: "coach",
      priority: "high",
      recommendedCadence: "within 48 hours",
      status: "proposed",
      dependencies: [],
      successCondition: "Coach/trainer acknowledges review in support notes",
      confidence: 0.75,
      humanApprovalRequired: true,
    });
  }

  if (perf.status === "scored" && opp.status === "scored") {
    actions.push({
      id: actionId("align-stakeholders", [
        ...perf.evidenceEventIds.slice(0, 1),
        ...opp.evidenceEventIds.slice(0, 1),
      ]),
      action: "Align parent/coach on this week's proof and recruiting next step",
      reason: "Both performance and opportunity evidence are present",
      linkedEvidenceEventIds: [
        ...perf.evidenceEventIds.slice(0, 2),
        ...opp.evidenceEventIds.slice(0, 2),
      ],
      owner: "parent",
      priority: "medium",
      recommendedCadence: "weekly",
      status: "proposed",
      dependencies: [],
      successCondition: "Support team check-in recorded",
      confidence: 0.7,
      humanApprovalRequired: true,
    });
  }

  const nilOpp = opts.reports.filter((r) =>
    r.eventType.startsWith("nil.opportunity"),
  );
  if (nilOpp.length > 0) {
    actions.push({
      id: actionId("review-nil-opp", nilOpp.map((r) => r.eventId)),
      action: "Human-review NIL opportunity before any outreach or acceptance",
      reason: "Opportunity updates must not auto-convert into deals",
      linkedEvidenceEventIds: nilOpp.map((r) => r.eventId),
      owner: "operator",
      priority: "high",
      recommendedCadence: "before any response",
      status: "proposed",
      dependencies: [],
      successCondition: "Operator marks opportunity reviewed",
      confidence: 0.95,
      humanApprovalRequired: true,
    });
  }

  if (actions.length === 0) {
    actions.push({
      id: "maintain-evidence",
      action: "Keep weekly Vanta and NIL Roster sync active",
      reason: "No urgent gaps detected from current evidence",
      linkedEvidenceEventIds: opts.reports.slice(0, 3).map((r) => r.eventId),
      owner: "athlete",
      priority: "low",
      recommendedCadence: "weekly",
      status: "proposed",
      dependencies: [],
      successCondition: "Both sources report within 14 days",
      confidence: 0.6,
      humanApprovalRequired: false,
    });
  }

  return {
    actions,
    generatedAt: new Date().toISOString(),
    notes,
  };
}
