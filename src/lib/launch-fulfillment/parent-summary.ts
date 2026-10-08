import {
  deriveLifecycle,
  isManuallyChecked,
  type ProofSprintCaseState,
} from "./lifecycle";
import type { FourteenDayTask } from "./plan";

export interface ParentSummaryModel {
  athleteDisplayName: string;
  lifecycleLabel: string;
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

const LIFECYCLE_LABEL: Record<string, string> = {
  intake_incomplete: "Intake incomplete",
  awaiting_acceptance: "Awaiting operator acceptance",
  in_review: "In review",
  ready: "Ready",
  delivered: "Delivered",
};

export function buildParentSummaryModel(input: {
  athleteDisplayName: string;
  state: ProofSprintCaseState;
  shortlistNotes?: string | null;
  missingProof?: readonly string[];
  planTasks?: readonly FourteenDayTask[];
}): ParentSummaryModel {
  const lifecycle = deriveLifecycle(input.state);
  const fitmapChecked = isManuallyChecked(input.state.approvals.fitmap);
  const name = input.athleteDisplayName.trim() || "Athlete";
  const openTasks = (input.planTasks ?? [])
    .filter((task) => !input.state.taskCompletion[task.id])
    .slice(0, 5)
    .map((task) => `Day ${task.day}: ${task.title}`);

  return {
    athleteDisplayName: name,
    lifecycleLabel: LIFECYCLE_LABEL[lifecycle] ?? lifecycle,
    accessPathLabel:
      input.state.accessPath === "complimentary_team"
        ? "Complimentary first-team case"
        : "Commercial reservation",
    clock: {
      startedAt: input.state.clockStartedAt,
      dueAt: input.state.dueAt,
      trigger:
        input.state.accessPath === "complimentary_team"
          ? "For approved complimentary cases, the 72-hour clock starts after complete intake, consent and operator acceptance."
          : "For paid cases, the 72-hour clock starts after verified in-person payment, complete intake, current consent and operator acceptance.",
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
