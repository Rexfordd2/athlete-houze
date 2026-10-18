/**
 * Session Passport — what is known, derived, and incomplete.
 * Clearly labeled session preview — not a saved athlete profile.
 */

import type { PublicPreviewResult } from "@/lib/recruiting-board/public-preview-match";
import type {
  SessionAuthorizedIntake,
  SessionAutopilotPlan,
  SessionEvidenceRegistry,
  SessionMomentumView,
  SessionPassportView,
} from "./types";
import {
  gradeLabel,
  scoutingGradeFromFitScore,
  statusColorFromGrade,
  statusColorLabel,
} from "./scouting";

export const SESSION_PASSPORT_ONLY_LABEL =
  "Session preview — not a saved athlete profile.";

export function buildSessionPassport(opts: {
  intake: SessionAuthorizedIntake | null;
  matching: PublicPreviewResult | null;
  evidence: SessionEvidenceRegistry;
  momentum: SessionMomentumView;
  autopilot: SessionAutopilotPlan;
  calculatedAt: string;
}): SessionPassportView {
  const { intake, matching, evidence, momentum, autopilot, calculatedAt } = opts;

  const top = matching?.targets[0] ?? null;
  const grade = top ? scoutingGradeFromFitScore(top.fitScore) : null;
  const statusColor = grade ? statusColorFromGrade(grade) : null;

  const missingLabels = evidence.items
    .filter((i) => i.confidence === "information_needed")
    .map((i) => i.label);

  const unconnected = evidence.items
    .filter((i) => i.confidence === "not_connected")
    .map((i) => i.label);

  return {
    sessionOnlyLabel: SESSION_PASSPORT_ONLY_LABEL,
    scoutingGradeSummary: {
      grade,
      statusColor,
      meaning: top
        ? `Top displayed program (${top.organizationName}): ${gradeLabel(grade!)} · ${statusColorLabel(statusColor!)} status from public fit score ${top.fitScore}. Not a talent ranking or offer signal.`
        : "Information needed — complete intake to see a scouting grade from public fit.",
    },
    sections: [
      {
        id: "athlete_snapshot",
        title: "Athlete snapshot",
        status: intake ? "ready" : "information_needed",
        summary: intake
          ? `${intake.position} · Class of ${intake.gradYear} · ${intake.currentLevel}`
          : "Information needed",
        bullets: intake
          ? [
              `Position: ${intake.position}`,
              `Graduation year: ${intake.gradYear}`,
              `Stage: ${intake.currentLevel}`,
              `Football type: ${intake.footballType}`,
            ]
          : ["Information needed"],
      },
      {
        id: "recruiting_preferences",
        title: "Recruiting preferences",
        status: intake ? "ready" : "information_needed",
        summary: intake
          ? `${intake.desiredLevels.join(", ")} · ${intake.statesRegions.join(", ")}`
          : "Information needed",
        bullets: intake
          ? [
              `Competition levels: ${intake.desiredLevels.join(", ")}`,
              `States / regions: ${intake.statesRegions.join(", ")}`,
            ]
          : ["Information needed"],
      },
      {
        id: "opportunity_summary",
        title: "Opportunity summary",
        status: matching
          ? matching.mode === "preview"
            ? "ready"
            : "incomplete"
          : "information_needed",
        summary: matching
          ? matching.mode === "preview"
            ? `${matching.totalMatches} scored public matches · ${matching.targets.length} displayed`
            : matching.emptyStateMessage ?? "No matches"
          : "Information needed",
        bullets: matching?.mode === "preview"
          ? matching.targets.slice(0, 5).map((t) => {
              const g = scoutingGradeFromFitScore(t.fitScore);
              const c = statusColorFromGrade(g);
              return `${t.organizationName} — ${t.fitTierLabel} · ${gradeLabel(g)} · ${statusColorLabel(c)}`;
            })
          : ["Information needed"],
      },
      {
        id: "evidence_completeness",
        title: "Evidence completeness",
        status: missingLabels.length ? "incomplete" : intake ? "ready" : "information_needed",
        summary:
          momentum.dimensions.find((d) => d.id === "evidence_completeness")
            ?.plainLanguageMeaning ?? "Information needed",
        bullets: [
          ...missingLabels.map((label) => `${label}: Information needed`),
          ...unconnected.map((label) => `${label}: Not connected`),
          ...(missingLabels.length || unconnected.length
            ? []
            : ["Authorized session facts are present"]),
        ],
      },
      {
        id: "development_proof",
        title: "Development proof status",
        status: "information_needed",
        summary: "Information needed",
        bullets: [
          "Verified performance result: Information needed",
          "Vanta: Not connected",
        ],
      },
      {
        id: "brand_portfolio",
        title: "Brand / portfolio status",
        status: "not_connected",
        summary: "Not connected",
        bullets: [
          "Brand / portfolio assets: Information needed",
          "NILRoster: Not connected",
          "No permanent personal-brand domain is promised in this session preview.",
        ],
      },
      {
        id: "recommended_next_steps",
        title: "Recommended next steps",
        status: autopilot.actions.length ? "ready" : "information_needed",
        summary: autopilot.notes[0] ?? "Information needed",
        bullets: autopilot.actions.slice(0, 5).map((a) => a.action),
      },
    ],
    calculatedAt,
  };
}
