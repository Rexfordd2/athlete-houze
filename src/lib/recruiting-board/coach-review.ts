import "server-only";

import { isProduction } from "@/lib/dev/mvp-guards";
import { isDevDemoRecruitingSession } from "./dev-seed-session";
import { getAthleteBuildProgressView } from "./build-progress";
import { labelForOption, labelsForValues } from "./intake-wizard";
import {
  CURRENT_LEVEL_OPTIONS,
  DESIRED_LEVEL_OPTIONS,
  FOOTBALL_TYPE_OPTIONS,
  URGENCY_OPTIONS,
} from "./intake-schema";
import { buildProofChecklist } from "./proof-checklist";
import { getTargetWarningGuidance } from "./recruiting-guidance";
import { gatePackageForClient } from "./safety-gates";
import { selectTop5ToVerify } from "./target-board";
import { normalizeTargetStatuses } from "./target-status";
import type {
  CoachReviewPayload,
  CoachReviewWarningRow,
  CoachSessionNote,
  CoachTargetAction,
  RecruitingBoardSession,
  RecruitingIntakeInput,
  TargetWorkflowStatus,
} from "./types";

export function isCoachReviewEnabled(): boolean {
  if (
    process.env.APP_ENV === "preview" ||
    process.env.APP_ENV === "preview_readonly" ||
    process.env.APP_ENV === "demo_readonly"
  ) {
    return false;
  }
  return !isProduction() || process.env.ENABLE_COACH_REVIEW === "true";
}

export function mapCoachTargetAction(action: CoachTargetAction): TargetWorkflowStatus {
  if (action === "needs_review") return "needs_review";
  if (action === "do_not_use") return "do_not_use";
  return "new";
}

export function formatCoachIntakeSummary(intake: RecruitingIntakeInput): Record<string, string> {
  const summary: Record<string, string> = {
    Position: intake.position,
    "Grad year": intake.gradYear,
    "Current level": labelForOption(CURRENT_LEVEL_OPTIONS, intake.currentLevel),
    "Desired levels":
      labelsForValues(DESIRED_LEVEL_OPTIONS, intake.desiredLevels).join(", ") ||
      "Not listed",
    "States / regions": intake.statesRegions.join(", ") || "Not listed",
    "Football type": labelForOption(FOOTBALL_TYPE_OPTIONS, intake.footballType),
    Urgency: labelForOption(URGENCY_OPTIONS, intake.urgency),
  };

  if (intake.athleteNameOptional?.trim()) {
    summary["Name (optional)"] = intake.athleteNameOptional.trim();
  }
  if (intake.radiusMiles) {
    summary["Search radius"] = `${intake.radiusMiles} miles`;
  }
  if (intake.filmLinkOptional?.trim()) {
    summary["Film link"] = intake.filmLinkOptional.trim();
  }
  if (intake.profileLinkOptional?.trim()) {
    summary["Profile link"] = intake.profileLinkOptional.trim();
  }
  if (intake.academicGpaOptional?.trim()) {
    summary["GPA (optional)"] = intake.academicGpaOptional.trim();
  }
  if (intake.notes?.trim()) {
    summary.Notes = intake.notes.trim();
  }

  return summary;
}

export function buildCoachWarningRows(session: RecruitingBoardSession): CoachReviewWarningRow[] {
  const targets = session.package?.best25Targets ?? [];
  const statuses = normalizeTargetStatuses(
    targets,
    session.targetStatuses,
    session.verifications,
  );

  return targets
    .map((target) => {
      const guidance = getTargetWarningGuidance(target);
      const workflowStatus = statuses[target.id]?.status;
      const labels = guidance.map((item) => item.label);
      if (workflowStatus === "needs_review" || workflowStatus === "do_not_use") {
        labels.push(workflowStatus === "do_not_use" ? "Do not use" : "Needs review");
      }
      if (labels.length === 0) return null;

      return {
        targetId: target.id,
        organizationName: target.organizationName,
        targetRank: target.targetRank,
        labels: [...new Set(labels)],
        messages: guidance.map((item) => item.message),
        workflowStatus: workflowStatus ?? "new",
      };
    })
    .filter((row): row is CoachReviewWarningRow => row != null);
}

export function buildCoachReviewPayload(session: RecruitingBoardSession): CoachReviewPayload {
  const pkg = session.package;
  const best25 = pkg?.best25Targets ?? [];
  const warningRows = buildCoachWarningRows(session);
  const manualReviewCount = best25.filter((target) =>
    target.reviewFlags.includes("needs_manual_review"),
  ).length;
  const fallbackOnlyCount = best25.filter(
    (target) => target.isFallback || target.reviewFlags.includes("fallback_only"),
  ).length;

  const clientPackage = gatePackageForClient(
    session.id,
    session.status,
    session.stage,
    pkg,
    session.verifications,
    session.error,
    session.weeklyTracker,
    session.targetStatuses,
    isDevDemoRecruitingSession(session),
  );

  const buildProgress = getAthleteBuildProgressView(clientPackage);

  return {
    sessionId: session.id,
    buildStatus: {
      status: session.status,
      stage: session.stage,
      statusText: buildProgress.statusText,
      isRunning: buildProgress.isRunning,
      isFailed: buildProgress.isFailed,
      isDone: buildProgress.isDone,
      error: session.error,
    },
    intakeSummary: formatCoachIntakeSummary(session.intake),
    outputCounts: {
      best25: best25.length,
      additional: pkg?.additional75Targets.length ?? 0,
      drafts: pkg?.outreachDrafts.length ?? 0,
      missingProof: pkg?.missingProof.length ?? 0,
      manualReview: manualReviewCount,
      fallbackOnly: fallbackOnlyCount,
      warningRows: warningRows.length,
    },
    top5Targets: selectTop5ToVerify(best25).map((target) => ({
      id: target.id,
      organizationName: target.organizationName,
      targetRank: target.targetRank,
      opportunityLevel: target.opportunityLevel,
      bestContactUrl: target.bestContactUrl,
      reviewFlags: target.reviewFlags,
    })),
    proofChecklist: buildProofChecklist(pkg?.missingProof ?? []),
    warningRows,
    coachNotes: session.coachNotes ?? [],
    targets: best25.map((target) => ({
      id: target.id,
      organizationName: target.organizationName,
      targetRank: target.targetRank,
      workflowStatus: clientPackage.targetStatuses[target.id]?.status ?? "new",
      reviewFlags: target.reviewFlags,
      warningLabels: getTargetWarningGuidance(target).map((item) => item.label),
    })),
    verificationProgress: clientPackage.verificationProgress,
  };
}

export function sanitizeCoachNote(text: string): string {
  return text.trim().slice(0, 1000);
}

export function createCoachNote(text: string, now = new Date()): CoachSessionNote {
  return {
    id: `coach-note-${now.getTime()}`,
    text: sanitizeCoachNote(text),
    createdAt: now.toISOString(),
  };
}
