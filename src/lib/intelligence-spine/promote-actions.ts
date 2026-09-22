import type { AutopilotAction, AutopilotPlanView } from "./autopilot";
import type { IntelligenceAnalysis, NextBestAction } from "./cross-source";

function nbaToAction(nba: NextBestAction): AutopilotAction {
  return {
    id: `intel:${nba.id}`,
    action: nba.action,
    reason: nba.why,
    linkedEvidenceEventIds: nba.evidence.map((item) => item.eventId),
    owner: nba.whoShouldAct,
    priority: nba.confidence >= 0.8 ? "high" : nba.confidence >= 0.6 ? "medium" : "low",
    recommendedCadence: nba.targetDate ? `by ${nba.targetDate}` : "this week",
    status: "proposed",
    dependencies: [],
    successCondition: nba.expectedPurpose,
    confidence: nba.confidence,
    humanApprovalRequired: nba.humanApprovalRequired,
  };
}

/**
 * Intelligence decides what matters. Autopilot decides what is proposed next.
 * Insights become draft Autopilot tasks — never silent external communications.
 */
export function mergeIntelligenceIntoAutopilot(opts: {
  analysis: IntelligenceAnalysis;
  fallback: AutopilotPlanView;
}): AutopilotPlanView {
  const fromIntel = opts.analysis.nextBestActions.map(nbaToAction);
  const fallbackIds = new Set(fromIntel.map((a) => a.action));
  const extras = opts.fallback.actions.filter(
    (action) => !fallbackIds.has(action.action),
  );
  return {
    actions: [...fromIntel, ...extras].slice(0, 8),
    generatedAt: opts.analysis.generatedAt,
    notes: [
      ...opts.fallback.notes,
      "Intelligence next actions are proposed only. High-impact items stay human-approved and copy/draft-only.",
    ],
  };
}

export function intelligenceActionDraft(nba: NextBestAction): {
  category: NextBestAction["autopilotCategory"];
  title: string;
  description: string;
  whyItMatters: string;
  humanReviewRequired: boolean;
  evidenceEventIds: string[];
} {
  return {
    category: nba.autopilotCategory,
    title: nba.action,
    description: nba.expectedPurpose,
    whyItMatters: nba.why,
    humanReviewRequired: nba.humanApprovalRequired,
    evidenceEventIds: nba.evidence.map((item) => item.eventId),
  };
}
