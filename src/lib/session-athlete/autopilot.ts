/**
 * Session Autopilot — next-action planner, not an autonomous agent.
 * Never contacts coaches, sends email/SMS, saves profiles, or creates events.
 */

import type { PublicPreviewResult } from "@/lib/recruiting-board/public-preview-match";
import type {
  SessionAuthorizedIntake,
  SessionAutopilotAction,
  SessionAutopilotPlan,
  SessionEvidenceRegistry,
} from "./types";

function hasEvidence(evidence: SessionEvidenceRegistry, id: string): boolean {
  return evidence.items.some((i) => i.evidenceId === id);
}

export function buildSessionAutopilot(opts: {
  intake: SessionAuthorizedIntake | null;
  matching: PublicPreviewResult | null;
  evidence: SessionEvidenceRegistry;
  generatedAt: string;
}): SessionAutopilotPlan {
  const actions: SessionAutopilotAction[] = [];
  const notes = [
    "Autopilot proposes manual next steps only. Athlete Houze does not contact coaches, send email or SMS, save a private profile, or create calendar events in this beta.",
    "Every action requires a human to perform it. Human approval is required before any outreach draft is used.",
  ];

  if (!opts.intake) {
    actions.push({
      id: "action:complete-intake",
      action: "Complete the progressive recruiting intake",
      reason: "No authorized session athlete facts are present yet.",
      supportingEvidenceIds: ["session:intake:missing"],
      owner: "athlete",
      priority: "high",
      suggestedCadence: "now",
      status: "information_needed",
      dependencies: [],
      successCondition: "Session intake status is complete and a matching snapshot exists",
      confidence: 0.95,
      humanApprovalRequired: false,
      explanation:
        "Recommended because the Command Center cannot derive Graph, Passport, Momentum, or Board rankings without intake.",
    });

    return {
      actions,
      generatedAt: opts.generatedAt,
      notes,
      performsExternalAction: false,
    };
  }

  if (hasEvidence(opts.evidence, "session:evidence:academic-eligibility")) {
    const item = opts.evidence.items.find(
      (i) => i.evidenceId === "session:evidence:academic-eligibility",
    );
    if (item?.confidence === "information_needed") {
      actions.push({
        id: "action:verify-academics",
        action: "Verify the athlete’s academic eligibility information",
        reason: "Academic eligibility is labeled Information needed in this session.",
        supportingEvidenceIds: ["session:evidence:academic-eligibility"],
        owner: "parent",
        priority: "high",
        suggestedCadence: "this week",
        status: "proposed",
        dependencies: [],
        successCondition:
          "Family confirms eligibility pathways outside Athlete Houze (session remains unsaved)",
        confidence: 0.85,
        humanApprovalRequired: true,
        explanation:
          "Recommended because college pathways depend on academics, and this session has no academic evidence.",
      });
    }
  }

  if (hasEvidence(opts.evidence, "session:evidence:performance-proof")) {
    const item = opts.evidence.items.find(
      (i) => i.evidenceId === "session:evidence:performance-proof",
    );
    if (item?.confidence === "information_needed") {
      actions.push({
        id: "action:collect-performance",
        action: "Collect one current verified performance result",
        reason: "No verified performance proof is present in the session evidence registry.",
        supportingEvidenceIds: ["session:evidence:performance-proof"],
        owner: "athlete",
        priority: "high",
        suggestedCadence: "this week",
        status: "proposed",
        dependencies: [],
        successCondition: "Athlete has one verified measurable result documented outside this session",
        confidence: 0.8,
        humanApprovalRequired: false,
        explanation:
          "Recommended because Momentum and Passport mark performance proof as Information needed. Vanta is not connected.",
      });
    }
  }

  if (opts.matching?.mode === "preview" && opts.matching.targets.length > 0) {
    actions.push({
      id: "action:review-top-fits",
      action: "Review the top five school-fit explanations",
      reason: "Public matching produced ranked programs with fit notes and cautions.",
      supportingEvidenceIds: [
        "derived:recruiting:summary",
        ...opts.matching.targets.slice(0, 5).map((t) => `derived:recruiting:match:${t.id}`),
      ],
      owner: "athlete",
      priority: "high",
      suggestedCadence: "today",
      status: "proposed",
      dependencies: ["action:complete-intake"],
      successCondition: "Athlete and parent understand why each of the top five schools appears",
      confidence: 0.9,
      humanApprovalRequired: false,
      explanation:
        "Recommended because the Recruiting Board has scored matches ready for human review — not because any coach is interested.",
    });

    actions.push({
      id: "action:confirm-geography",
      action: "Confirm the preferred geographic radius",
      reason: "Current matches use selected states/regions; radius preference may refine later phases.",
      supportingEvidenceIds: ["session:intake:region"],
      owner: "parent",
      priority: "medium",
      suggestedCadence: "this week",
      status: "proposed",
      dependencies: [],
      successCondition: "Family agrees the selected states/regions still reflect travel willingness",
      confidence: 0.75,
      humanApprovalRequired: true,
      explanation:
        "Recommended because geography is a session filter that strongly changes rankings when revised.",
    });

    actions.push({
      id: "action:prepare-outreach-draft",
      action: "Prepare a coach outreach draft for manual review",
      reason: "Board cards include manual next actions; automated outreach remains disabled.",
      supportingEvidenceIds: [
        `derived:recruiting:match:${opts.matching.targets[0].id}`,
        `catalog:program:${opts.matching.targets[0].id}`,
      ],
      owner: "athlete",
      priority: "medium",
      suggestedCadence: "this week",
      status: "proposed",
      dependencies: ["action:review-top-fits"],
      successCondition:
        "A human-written draft exists for one school and has been reviewed by a parent or coach — not sent by Athlete Houze",
      confidence: 0.7,
      humanApprovalRequired: true,
      explanation:
        "Recommended as a manual drafting step only. Athlete Houze will not email or text coaches.",
    });
  }

  if (opts.matching?.mode === "empty") {
    actions.push({
      id: "action:revise-filters",
      action: "Revise competition levels or geographic filters",
      reason: opts.matching.emptyStateMessage ?? "No programs survived current filters.",
      supportingEvidenceIds: ["derived:recruiting:empty", "session:intake:levels", "session:intake:region"],
      owner: "athlete",
      priority: "high",
      suggestedCadence: "now",
      status: "proposed",
      dependencies: [],
      successCondition: "Matching mode returns preview with at least one displayed program",
      confidence: 0.9,
      humanApprovalRequired: false,
      explanation:
        opts.matching.emptyRecoveryAction ??
        "Recommended because restrictive filters produced an empty public match set.",
    });
  }

  // Unconnected integrations must never be treated as completed evidence.
  actions.push({
    id: "action:do-not-assume-integrations",
    action: "Treat Vanta and NILRoster as not connected",
    reason: "Those products are not linked to this session evidence registry.",
    supportingEvidenceIds: ["integration:vanta", "integration:nilroster"],
    owner: "operator",
    priority: "low",
    suggestedCadence: "ongoing",
    status: "blocked",
    dependencies: [],
    successCondition: "Surfaces continue to show Not connected until a real authorized pathway exists",
    confidence: 1,
    humanApprovalRequired: false,
    explanation:
      "Recommended to prevent false confidence from unconnected integrations.",
  });

  return {
    actions,
    generatedAt: opts.generatedAt,
    notes,
    performsExternalAction: false,
  };
}
