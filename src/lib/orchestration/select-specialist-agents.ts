import type { AgentId } from "@/lib/agents/types";
import type { OrchestrationContext, SpecialistAgentSelection } from "./types";

const SPECIALIST_CATALOG: Record<
  AgentId,
  { expectedOutput: string; defaultPriority: number }
> = {
  "houze-gm": {
    expectedOutput: "Orchestration summary and priority order",
    defaultPriority: 0,
  },
  "performance-diagnosis": {
    expectedOutput: "Performance gap diagnosis",
    defaultPriority: 1,
  },
  "training-prescription": {
    expectedOutput: "Training mission prescription",
    defaultPriority: 2,
  },
  "play-style-identity": {
    expectedOutput: "Play-style identity alignment",
    defaultPriority: 5,
  },
  "school-fit-scout": {
    expectedOutput: "School fit evaluation",
    defaultPriority: 3,
  },
  "recruiting-outreach": {
    expectedOutput: "Coach outreach draft",
    defaultPriority: 4,
  },
  "content-director": {
    expectedOutput: "Content capture direction",
    defaultPriority: 3,
  },
  "editing-agent": {
    expectedOutput: "Caption and copy polish",
    defaultPriority: 6,
  },
  "growth-agent": {
    expectedOutput: "Audience growth action",
    defaultPriority: 4,
  },
  "sponsor-fit": {
    expectedOutput: "Sponsor readiness step",
    defaultPriority: 3,
  },
  "nil-deal-operator": {
    expectedOutput: "Campaign deliverable guidance",
    defaultPriority: 4,
  },
  "alumni-impact": {
    expectedOutput: "Alumni unlock conditions",
    defaultPriority: 5,
  },
  "parent-confidence": {
    expectedOutput: "Parent-facing summary",
    defaultPriority: 2,
  },
};

function isLowMomentum(status: string): boolean {
  return status === "weak" || status === "building";
}

function hasRecentTrainingCompletion(ctx: OrchestrationContext): boolean {
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  return ctx.completedActions.some(
    (a) =>
      a.category === "training" &&
      a.completedAt &&
      a.completedAt.getTime() >= weekAgo,
  );
}

function hasRecoveryFlags(ctx: OrchestrationContext): boolean {
  return (
    ctx.missingDataFlags.includes("no_recent_recovery_log") ||
    ctx.momentumScores.performance.status === "weak"
  );
}

function addSelection(
  selections: Map<AgentId, SpecialistAgentSelection>,
  agentId: AgentId,
  reason: string,
  priority?: number,
) {
  if (agentId === "houze-gm") return;
  const catalog = SPECIALIST_CATALOG[agentId];
  const existing = selections.get(agentId);
  if (existing) {
    existing.reason = `${existing.reason}; ${reason}`;
    return;
  }
  selections.set(agentId, {
    agentId,
    reason,
    priority: priority ?? catalog.defaultPriority,
    expectedOutput: catalog.expectedOutput,
  });
}

export function selectSpecialistAgents(
  ctx: OrchestrationContext,
  options?: { forceFullRun?: boolean },
): SpecialistAgentSelection[] {
  const selections = new Map<AgentId, SpecialistAgentSelection>();
  const { momentumScores, missingDataFlags, athleteGraph, reviewQueue } = ctx;
  const forceFullRun = options?.forceFullRun ?? false;

  if (
    isLowMomentum(momentumScores.performance.status) ||
    !hasRecentTrainingCompletion(ctx) ||
    missingDataFlags.includes("no_recent_performance_assessment")
  ) {
    addSelection(
      selections,
      "performance-diagnosis",
      "Performance momentum is low or no recent training completion",
    );
    addSelection(
      selections,
      "training-prescription",
      "Training prescription needed to rebuild performance momentum",
    );
  }

  if (hasRecoveryFlags(ctx)) {
    addSelection(
      selections,
      "training-prescription",
      "Recovery or availability flags present — prescribe recovery-aware training",
      1,
    );
  }

  if (
    isLowMomentum(momentumScores.content.status) ||
    missingDataFlags.includes("no_recent_content_asset")
  ) {
    addSelection(
      selections,
      "content-director",
      "Content momentum is low or no recent content asset",
    );
    addSelection(
      selections,
      "growth-agent",
      "Growth agent needed to rebuild content/audience momentum",
    );
  }

  if (
    isLowMomentum(momentumScores.recruiting.status) ||
    missingDataFlags.includes("no_recruiting_targets")
  ) {
    addSelection(
      selections,
      "school-fit-scout",
      "Recruiting momentum is low or no target schools on file",
    );
    addSelection(
      selections,
      "recruiting-outreach",
      "Recruiting outreach needed to maintain coach touchpoints",
    );
  }

  const sponsorReady =
    athleteGraph.brandOpportunity.opportunityScores.some(
      (s) => s.readinessScore >= 60,
    ) ?? false;

  if (
    isLowMomentum(momentumScores.opportunity.status) ||
    sponsorReady ||
    missingDataFlags.includes("no_sponsor_readiness_data")
  ) {
    addSelection(
      selections,
      "sponsor-fit",
      sponsorReady
        ? "Athlete is sponsor-ready — evaluate next unlock step"
        : "Opportunity momentum is low or sponsor readiness data missing",
    );
    addSelection(
      selections,
      "nil-deal-operator",
      "NIL campaign readiness assessment",
    );
    addSelection(
      selections,
      "alumni-impact",
      "Alumni impact unlock evaluation",
    );
  }

  if (reviewQueue.length > 0 || ctx.riskFlags.length > 0) {
    addSelection(
      selections,
      "parent-confidence",
      "Review queue has pending items or risk flags exist",
      1,
    );
  }

  let specialists = [...selections.values()].sort(
    (a, b) => a.priority - b.priority,
  );

  if (!forceFullRun && specialists.length > 6) {
    specialists = specialists.slice(0, 6);
  }

  if (forceFullRun) {
    const fullRunAgents: AgentId[] = [
      "performance-diagnosis",
      "training-prescription",
      "content-director",
      "growth-agent",
      "school-fit-scout",
      "recruiting-outreach",
      "sponsor-fit",
      "parent-confidence",
    ];
    for (const agentId of fullRunAgents) {
      addSelection(selections, agentId, "Full orchestration run requested");
    }
    specialists = [...selections.values()].sort((a, b) => a.priority - b.priority);
  }

  const houzeGm: SpecialistAgentSelection = {
    agentId: "houze-gm",
    reason: "Always included as orchestrator",
    priority: 0,
    expectedOutput: SPECIALIST_CATALOG["houze-gm"].expectedOutput,
  };

  return [houzeGm, ...specialists];
}
