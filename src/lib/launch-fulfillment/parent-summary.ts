import {
  deriveServiceStatus,
  isManuallyChecked,
  SERVICE_STATUS_LABEL,
  type ProofSprintCaseState,
} from "./lifecycle";
import type { FourteenDayTask } from "./plan";

export interface ParentSummaryModel {
  athleteDisplayName: string;
  lifecycleLabel: string;
  statusDetail: string;
  accessPathLabel: string;
  clock: {
    startedAt: string | null;
    dueAt: string | null;
    trigger: string;
  };
  situation: string;
  shortlistRationale: string;
  missingProof: string[];
  nextSteps: string[];
  fitmapManuallyChecked: boolean;
  generatedDraftNotice: string | null;
}

const STATUS_DETAIL: Record<string, string> = {
  intake: "Intake is still open, or the family is waiting for an operator to accept the case.",
  review: "An operator is checking evidence. Drafts are not approved yet.",
  preparation: "Checked pieces are being assembled. The package is not ready to hand off.",
  ready: "All six deliverables are approved and waiting for delivery.",
  delivered: "The package has been delivered to the family.",
};

export function buildParentSummaryModel(input: {
  athleteDisplayName: string;
  state: ProofSprintCaseState;
  shortlistNotes?: string | null;
  missingProof?: readonly string[];
  planTasks?: readonly FourteenDayTask[];
}): ParentSummaryModel {
  const status = deriveServiceStatus(input.state);
  const fitmapChecked = isManuallyChecked(input.state.approvals.fitmap);
  const name = input.athleteDisplayName.trim() || "Athlete";
  const openTasks = (input.planTasks ?? [])
    .filter((task) => !input.state.taskCompletion[task.id])
    .slice(0, 5)
    .map((task) => `Day ${task.day}: ${task.title}`);

  return {
    athleteDisplayName: name,
    lifecycleLabel: SERVICE_STATUS_LABEL[status],
    statusDetail: STATUS_DETAIL[status] ?? status,
    accessPathLabel:
      input.state.accessPath === "complimentary_team"
        ? "Complimentary first-team case"
        : "Commercial reservation",
    clock: {
      startedAt: input.state.clockStartedAt,
      dueAt: input.state.dueAt,
      trigger:
        "The 72-hour clock starts when required intake and consent are complete and an operator accepts the complimentary team case into available capacity.",
    },
    situation: fitmapChecked
      ? `${name} has a saved football Athlete Graph and a human-reviewed recruiting snapshot. This is guided beta work, not a scholarship, roster, coach-contact, NIL, performance, or income outcome.`
      : `${name} has a saved football record. FitMap results stay drafts until an authorized reviewer approves them.`,
    shortlistRationale: fitmapChecked
      ? input.shortlistNotes?.trim() ||
        "The operator-approved shortlist uses saved football preferences and existing program data. Fewer than 25 schools may appear when fewer matches are justified. Unknowns remain listed."
      : "Shortlist rationale is not labeled manually checked yet. An operator still needs to approve the FitMap.",
    missingProof: [...(input.missingProof ?? [])],
    nextSteps:
      openTasks.length > 0
        ? openTasks
        : ["Continue the 14-day proof checklist from the athlete dashboard."],
    fitmapManuallyChecked: fitmapChecked,
    generatedDraftNotice: fitmapChecked
      ? null
      : "Draft material below is not a manually checked FitMap until an authorized reviewer approves it.",
  };
}
