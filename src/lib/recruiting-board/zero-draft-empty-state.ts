/**
 * Athlete/parent copy and next-action rows for zero-draft Message Studio.
 */
import { isSafeHttpUrl } from "./safety-gates";
import {
  classifyTargetPath,
  type AthleteActionStateCounts,
  type AthleteRecruitingActionState,
} from "./athlete-action-state";
import { formatTargetLevel } from "./target-board";
import type { RecruitingTarget } from "./types";

export const ZERO_DRAFT_HEADLINE =
  "Your recruiting board is ready. No outreach draft was exported because no verified recruiting contact was eligible.";

export type ZeroDraftBodyKey = Exclude<
  AthleteRecruitingActionState,
  "drafts_available"
>;

export const ZERO_DRAFT_BODY: Record<ZeroDraftBodyKey, string> = {
  questionnaire_available:
    "Some schools use an official recruiting questionnaire instead of a direct coach contact. Complete those forms from your board before preparing follow-up messages.",
  staff_directory_available:
    "We found official football staff directories for some of your recommended schools, but we did not find a verified direct recruiting destination that was safe to place into a draft. We will not guess a coach, email address, or contact role.",
  official_program_paths_only:
    "Your recommended schools are valid, but their direct football recruiting paths still need verification. Use the official school links on your board while Athlete Houze continues contact enrichment.",
  contact_enrichment_pending:
    "Your school matches are complete. Direct recruiting contacts are still being verified, so no drafts were created yet.",
  completed_empty:
    "No safe recruiting destinations were available for this build. Review your profile and school preferences before starting another search.",
};

export type ZeroDraftSafeActionLabel =
  | "Complete official recruiting questionnaire"
  | "Review official football staff directory"
  | "Review official football program"
  | "Contact athletics administration for the correct recruiting path"
  | "Await verified recruiting contact";

export type ZeroDraftTargetAction = {
  organizationName: string;
  levelLabel: string;
  stateLabel: string;
  actionLabel: ZeroDraftSafeActionLabel;
  destinationUrl: string | null;
};

export type ZeroDraftEmptyStateModel = {
  headline: string;
  body: string;
  counts: AthleteActionStateCounts;
  safetyLines: string[];
  targetActions: ZeroDraftTargetAction[];
  showQuestionnaireCta: boolean;
  showStaffDirectoryCta: boolean;
};

function stateLabelForTarget(target: RecruitingTarget): string {
  const fromFit = (target.fitReason || "").match(/\b([A-Z]{2})\b/);
  if (fromFit?.[1]) return fromFit[1];
  return "—";
}

function actionLabelForClass(
  cls: ReturnType<typeof classifyTargetPath>,
): ZeroDraftSafeActionLabel {
  switch (cls) {
    case "questionnaire":
      return "Complete official recruiting questionnaire";
    case "staff_directory":
      return "Review official football staff directory";
    case "official_program":
      return "Review official football program";
    case "enrichment_pending":
      return "Await verified recruiting contact";
    default:
      return "Contact athletics administration for the correct recruiting path";
  }
}

export function buildZeroDraftTargetActions(
  targets: RecruitingTarget[],
  limit = 5,
): ZeroDraftTargetAction[] {
  const scored = targets.map((target, index) => {
    const cls = classifyTargetPath(target);
    const url = (target.bestContactUrl || "").trim();
    const safeUrl = url && isSafeHttpUrl(url) ? url : null;
    const priority =
      cls === "questionnaire"
        ? 0
        : cls === "staff_directory"
          ? 1
          : cls === "official_program"
            ? 2
            : 3;
    return { target, cls, safeUrl, priority, index };
  });
  scored.sort((a, b) => a.priority - b.priority || a.index - b.index);

  return scored.slice(0, limit).map(({ target, cls, safeUrl }) => ({
    organizationName: target.organizationName,
    levelLabel: formatTargetLevel(target.opportunityLevel || ""),
    stateLabel: stateLabelForTarget(target),
    actionLabel: actionLabelForClass(cls),
    destinationUrl:
      cls === "enrichment_pending" || cls === "unknown" ? null : safeUrl,
  }));
}

export function buildZeroDraftEmptyStateModel(input: {
  state: AthleteRecruitingActionState;
  counts: AthleteActionStateCounts;
  bestTargets: RecruitingTarget[];
}): ZeroDraftEmptyStateModel | null {
  if (input.state === "drafts_available") return null;
  const bodyKey = input.state as ZeroDraftBodyKey;
  return {
    headline: ZERO_DRAFT_HEADLINE,
    body: ZERO_DRAFT_BODY[bodyKey],
    counts: input.counts,
    safetyLines: [
      "Athlete Houze did not invent a coach, email address, phone number, or contact role.",
      "No recruiting message was sent. A draft is created only after a verified recruiting contact is eligible, and drafts stay copy-only.",
    ],
    targetActions: buildZeroDraftTargetActions(input.bestTargets, 5),
    showQuestionnaireCta: input.counts.questionnaireCount > 0,
    showStaffDirectoryCta: input.counts.staffDirectoryCount > 0,
  };
}
