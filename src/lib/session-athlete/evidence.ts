/**
 * Session-local evidence registry / Athlete Graph nodes.
 * Distinguishes session facts, public catalog facts, derived conclusions,
 * synthetic demo fixtures, missing evidence, and unconnected sources.
 */

import type { PublicPreviewResult } from "@/lib/recruiting-board/public-preview-match";
import type {
  SessionAuthorizedIntake,
  SessionEvidenceItem,
  SessionEvidenceRegistry,
  SessionGraphView,
  SurfaceId,
} from "./types";
import {
  gradeLabel,
  scoutingGradeFromFitScore,
  statusColorFromGrade,
  statusColorLabel,
} from "./scouting";

const ALL_SURFACES: SurfaceId[] = [
  "overview",
  "graph",
  "passport",
  "momentum",
  "autopilot",
  "recruiting_board",
  "parent_view",
];

const BOARD_AND_DERIVED: SurfaceId[] = [
  "graph",
  "passport",
  "momentum",
  "autopilot",
  "recruiting_board",
  "parent_view",
  "overview",
];

export const UNCONNECTED_INTEGRATIONS = [
  { id: "integration:vanta", label: "Vanta" },
  { id: "integration:nilroster", label: "NILRoster" },
] as const;

export function buildEvidenceRegistry(
  intake: SessionAuthorizedIntake | null,
  matching: PublicPreviewResult | null,
  calculatedAt: string,
): SessionEvidenceRegistry {
  const items: SessionEvidenceItem[] = [];

  if (!intake) {
    items.push({
      evidenceId: "session:intake:missing",
      label: "Session intake",
      value: "Information needed",
      source: "Session athlete context",
      sourceType: "missing",
      freshnessOrCalculatedAt: calculatedAt,
      confidence: "information_needed",
      consumedBy: ALL_SURFACES,
    });
  } else {
    items.push(
      {
        evidenceId: "session:intake:position",
        label: "Position",
        value: intake.position,
        source: "Session-provided athlete fact",
        sourceType: "session_intake",
        freshnessOrCalculatedAt: calculatedAt,
        confidence: "confirmed_session",
        consumedBy: ALL_SURFACES,
      },
      {
        evidenceId: "session:intake:grad-year",
        label: "Graduation year",
        value: intake.gradYear,
        source: "Session-provided athlete fact",
        sourceType: "session_intake",
        freshnessOrCalculatedAt: calculatedAt,
        confidence: "confirmed_session",
        consumedBy: ALL_SURFACES,
      },
      {
        evidenceId: "session:intake:stage",
        label: "Athlete stage",
        value: intake.currentLevel,
        source: "Session-provided athlete fact",
        sourceType: "session_intake",
        freshnessOrCalculatedAt: calculatedAt,
        confidence: "confirmed_session",
        consumedBy: ALL_SURFACES,
      },
      {
        evidenceId: "session:intake:levels",
        label: "Selected competition levels",
        value: intake.desiredLevels.join(", "),
        source: "Session-provided athlete fact",
        sourceType: "session_intake",
        freshnessOrCalculatedAt: calculatedAt,
        confidence: "confirmed_session",
        consumedBy: ALL_SURFACES,
      },
      {
        evidenceId: "session:intake:region",
        label: "State or region",
        value: intake.statesRegions.join(", "),
        source: "Session-provided athlete fact",
        sourceType: "session_intake",
        freshnessOrCalculatedAt: calculatedAt,
        confidence: "confirmed_session",
        consumedBy: ALL_SURFACES,
      },
      {
        evidenceId: "session:intake:football-type",
        label: "Football type",
        value: intake.footballType,
        source: "Session-provided athlete fact",
        sourceType: "session_intake",
        freshnessOrCalculatedAt: calculatedAt,
        confidence: "confirmed_session",
        consumedBy: ALL_SURFACES,
      },
    );
  }

  // Development proof / brand portfolio — not collected in this phase.
  items.push(
    {
      evidenceId: "session:evidence:performance-proof",
      label: "Verified performance result",
      value: "Information needed",
      source: "Not provided in session intake",
      sourceType: "missing",
      freshnessOrCalculatedAt: calculatedAt,
      confidence: "information_needed",
      consumedBy: ["passport", "momentum", "autopilot", "parent_view", "graph"],
    },
    {
      evidenceId: "session:evidence:academic-eligibility",
      label: "Academic eligibility information",
      value: "Information needed",
      source: "Not provided in session intake",
      sourceType: "missing",
      freshnessOrCalculatedAt: calculatedAt,
      confidence: "information_needed",
      consumedBy: ["passport", "momentum", "autopilot", "parent_view", "graph"],
    },
    {
      evidenceId: "session:evidence:brand-portfolio",
      label: "Brand / portfolio assets",
      value: "Information needed",
      source: "Not provided in session intake",
      sourceType: "missing",
      freshnessOrCalculatedAt: calculatedAt,
      confidence: "information_needed",
      consumedBy: ["passport", "momentum", "graph", "parent_view"],
    },
  );

  for (const integration of UNCONNECTED_INTEGRATIONS) {
    items.push({
      evidenceId: integration.id,
      label: integration.label,
      value: "Not connected",
      source: integration.label,
      sourceType: "unconnected",
      freshnessOrCalculatedAt: calculatedAt,
      confidence: "not_connected",
      consumedBy: ["graph", "passport", "momentum", "parent_view"],
    });
  }

  if (matching && matching.mode === "preview") {
    items.push({
      evidenceId: "derived:recruiting:summary",
      label: "Public matching summary",
      value: `${matching.totalMatches} scored · ${matching.targets.length} displayed`,
      source: matching.dataSourceLabel,
      sourceType: "derived",
      freshnessOrCalculatedAt: calculatedAt,
      confidence: "derived_deterministic",
      consumedBy: BOARD_AND_DERIVED,
    });

    // Cap catalog/match evidence nodes for readability — full board shows all 25.
    for (const target of matching.targets.slice(0, 8)) {
      const grade = scoutingGradeFromFitScore(target.fitScore);
      const color = statusColorFromGrade(grade);
      items.push({
        evidenceId: `catalog:program:${target.id}`,
        label: target.organizationName,
        value: `${target.divisionLabel} · ${target.locationLabel}`,
        source: target.sourceUrl,
        sourceType: "public_catalog",
        freshnessOrCalculatedAt: target.sourceCheckedAt || matching.catalogCheckedAt,
        confidence: "public_registry",
        consumedBy: ["graph", "recruiting_board", "passport", "parent_view"],
      });
      items.push({
        evidenceId: `derived:recruiting:match:${target.id}`,
        label: `Match · ${target.organizationName}`,
        value: `${target.fitTierLabel} · fit ${target.fitScore} · ${gradeLabel(grade)} · ${statusColorLabel(color)}`,
        source: "Deterministic public preview matcher",
        sourceType: "derived",
        freshnessOrCalculatedAt: calculatedAt,
        confidence: "derived_deterministic",
        consumedBy: ["graph", "recruiting_board", "passport", "momentum", "autopilot", "parent_view"],
      });
    }
  } else if (matching && matching.mode === "empty") {
    items.push({
      evidenceId: "derived:recruiting:empty",
      label: "Public matching result",
      value: matching.emptyStateMessage ?? "No matches for current filters",
      source: matching.dataSourceLabel,
      sourceType: "derived",
      freshnessOrCalculatedAt: calculatedAt,
      confidence: "derived_deterministic",
      consumedBy: BOARD_AND_DERIVED,
    });
  }

  // Clearly labeled synthetic demo fixture — readiness illustration only.
  items.push({
    evidenceId: "demo:readiness:session-completeness",
    label: "Session readiness illustration",
    value: intake
      ? "Demonstration calculation of intake completeness"
      : "Information needed",
    source: "Synthetic demonstration fixture",
    sourceType: "synthetic_demo",
    freshnessOrCalculatedAt: calculatedAt,
    confidence: "demonstration",
    consumedBy: ["momentum", "graph", "overview"],
  });

  return { items, calculatedAt };
}

export function buildGraphView(
  evidence: SessionEvidenceRegistry,
): SessionGraphView {
  const edges: SessionGraphView["edges"] = [];
  const intakeIds = evidence.items
    .filter((i) => i.sourceType === "session_intake")
    .map((i) => i.evidenceId);
  const derivedIds = evidence.items
    .filter((i) => i.sourceType === "derived")
    .map((i) => i.evidenceId);

  for (const derivedId of derivedIds) {
    for (const intakeId of intakeIds.slice(0, 3)) {
      edges.push({
        from: intakeId,
        to: derivedId,
        label: "informs",
      });
    }
  }

  return {
    nodes: evidence.items,
    edges,
    unconnectedSources: UNCONNECTED_INTEGRATIONS.map((i) => ({
      id: i.id,
      label: i.label,
      status: "Not connected" as const,
    })),
    calculatedAt: evidence.calculatedAt,
  };
}

export function resolveEvidenceIds(
  evidence: SessionEvidenceRegistry,
  ids: string[],
): SessionEvidenceItem[] {
  const map = new Map(evidence.items.map((i) => [i.evidenceId, i]));
  return ids
    .map((id) => map.get(id))
    .filter((item): item is SessionEvidenceItem => Boolean(item));
}
