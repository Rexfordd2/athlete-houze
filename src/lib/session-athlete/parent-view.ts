/**
 * Parent View — calm plain-language explanation of the same session evidence.
 */

import type { PublicPreviewResult } from "@/lib/recruiting-board/public-preview-match";
import type {
  SessionAuthorizedIntake,
  SessionAutopilotPlan,
  SessionEvidenceRegistry,
  SessionParentView,
} from "./types";
import {
  gradeLabel,
  scoutingGradeFromFitScore,
  statusColorFromGrade,
  statusColorLabel,
} from "./scouting";

export const PARENT_SESSION_NOTICE =
  "Your athlete’s answers are being used for this browser session only.";

export const PARENT_NOT_SCHOLARSHIP =
  "This is not a scholarship prediction or statement of recruiter interest.";

export const PARENT_PRIVATE_SAVING =
  "Private profile saving is unavailable during this beta.";

export function buildSessionParentView(opts: {
  intake: SessionAuthorizedIntake | null;
  matching: PublicPreviewResult | null;
  evidence: SessionEvidenceRegistry;
  autopilot: SessionAutopilotPlan;
  calculatedAt: string;
}): SessionParentView {
  const { intake, matching, evidence, autopilot, calculatedAt } = opts;

  const whatAthleteEntered = intake
    ? [
        `Position: ${intake.position}`,
        `Graduation year: ${intake.gradYear}`,
        `Current stage: ${intake.currentLevel}`,
        `Competition levels of interest: ${intake.desiredLevels.join(", ")}`,
        `States or regions: ${intake.statesRegions.join(", ")}`,
        `Football type: ${intake.footballType}`,
      ]
    : ["Information needed — the athlete has not completed session intake yet."];

  const whatAthleteHouzeKnows = [
    ...whatAthleteEntered.filter((line) => !line.startsWith("Information needed")),
    matching
      ? `Public college catalog match: ${matching.totalMatches} scored programs, ${matching.targets.length} shown.`
      : "Public matching has not run yet.",
    "Vanta: Not connected.",
    "NILRoster: Not connected.",
  ];

  const derivedConclusions: string[] = [];
  if (matching?.mode === "preview" && matching.targets[0]) {
    const top = matching.targets[0];
    const grade = scoutingGradeFromFitScore(top.fitScore);
    const color = statusColorFromGrade(grade);
    derivedConclusions.push(
      `Top public fit right now: ${top.organizationName} (${top.fitTierLabel}, ${gradeLabel(grade)}, ${statusColorLabel(color)} status).`,
      "Fit scores come from the athlete’s filters plus public program registry facts — not from coaches.",
    );
  } else if (matching?.mode === "empty") {
    derivedConclusions.push(
      matching.emptyStateMessage ??
        "Current filters did not produce public program matches.",
    );
  } else {
    derivedConclusions.push("Information needed — complete intake to derive school-fit conclusions.");
  }

  const whySchoolsAppear =
    matching?.mode === "preview"
      ? matching.targets.slice(0, 5).map((t) => {
          return `${t.organizationName}: ${t.whyItMayFit}`;
        })
      : ["Information needed"];

  const informationStillMissing = evidence.items
    .filter(
      (i) =>
        i.confidence === "information_needed" || i.confidence === "not_connected",
    )
    .map((i) =>
      i.confidence === "not_connected"
        ? `${i.label}: Not connected`
        : `${i.label}: Information needed`,
    );

  const whatToDoNext = autopilot.actions
    .filter((a) => a.status === "proposed")
    .slice(0, 5)
    .map((a) => `${a.action} (${a.owner})`);

  return {
    whatAthleteEntered,
    whatAthleteHouzeKnows,
    derivedConclusions,
    whySchoolsAppear,
    informationStillMissing: informationStillMissing.length
      ? informationStillMissing
      : ["Information needed"],
    whatToDoNext: whatToDoNext.length
      ? whatToDoNext
      : ["Complete session intake to unlock next steps."],
    whatIsNotBeingSaved: [
      "Session answers are not written to a database, cookie, or browser storage.",
      "Refreshing or closing this tab clears the session.",
      PARENT_PRIVATE_SAVING,
    ],
    whatIsNotGuaranteed: [
      PARENT_NOT_SCHOLARSHIP,
      "Athlete Houze does not guarantee scholarships, roster spots, coach replies, or NIL deals.",
      "Automated outreach is disabled.",
      "Unconnected products (Vanta, NILRoster) are not evidence in this session.",
    ],
    sessionNotice: PARENT_SESSION_NOTICE,
    notScholarshipPrediction: PARENT_NOT_SCHOLARSHIP,
    privateSavingUnavailable: PARENT_PRIVATE_SAVING,
    calculatedAt,
  };
}
