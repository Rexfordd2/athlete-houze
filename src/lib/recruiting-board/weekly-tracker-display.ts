/**
 * Display-only Weekly Plan tracker copy adapted to athlete action state.
 * Preserves day ids (DB step_key). Does not mutate persisted task rows.
 */
import type { AthleteRecruitingActionState } from "./athlete-action-state";
import { WEEKLY_TRACKER_PLAN } from "./weekly-tracker";
import type { WeeklyTrackerDayId } from "./types";

export type WeeklyTrackerDisplayDay = {
  id: WeeklyTrackerDayId;
  label: string;
  tasks: string[];
};

const DRAFT_ORIENTED = WEEKLY_TRACKER_PLAN.map((day) => ({
  id: day.id,
  label: day.label,
  tasks: [...day.tasks],
}));

function planFor(
  days: Array<{ id: WeeklyTrackerDayId; label: string; tasks: string[] }>,
): WeeklyTrackerDisplayDay[] {
  return days.map((d) => ({ id: d.id, label: d.label, tasks: [...d.tasks] }));
}

const QUESTIONNAIRE_PLAN = planFor([
  {
    id: "day1",
    label: "Review schools",
    tasks: [
      "Open your Best targets on the recruiting board",
      "Confirm each school matches your goals and level",
    ],
  },
  {
    id: "day2",
    label: "Prepare your materials",
    tasks: [
      "Gather GPA, film, and public profile links",
      "Write a short note about your position and graduation year",
    ],
  },
  {
    id: "day3",
    label: "Complete questionnaires",
    tasks: [
      "Complete the official football questionnaire for one school at a time",
      "Use only the official form links on your board",
    ],
  },
  {
    id: "day5",
    label: "Record submissions",
    tasks: [
      "Write down which questionnaires you completed",
      "Note any confirmation or next steps the school lists",
    ],
  },
  {
    id: "day7",
    label: "Plan follow-up",
    tasks: [
      "Schedule a polite follow-up only after the school’s stated timeline",
      "Return to Message Studio later if verified paths become available",
    ],
  },
]);

const STAFF_DIRECTORY_PLAN = planFor([
  {
    id: "day1",
    label: "Review staff directories",
    tasks: [
      "Open the official football staff directory for your top schools",
      "Confirm the page belongs to the correct institution",
    ],
  },
  {
    id: "day2",
    label: "Identify listed roles",
    tasks: [
      "Note publicly listed football roles relevant to your position",
      "Do not guess a coach name or invent an email address",
    ],
  },
  {
    id: "day3",
    label: "Verify before contacting",
    tasks: [
      "Verify the destination on the official athletics site",
      "Prepare film and profile links before any manual outreach",
    ],
  },
  {
    id: "day5",
    label: "Prepare materials",
    tasks: [
      "Check your film and public profile links",
      "Mark schools that are ready for careful manual review",
    ],
  },
  {
    id: "day7",
    label: "Follow up carefully",
    tasks: [
      "Record which directories you reviewed",
      "Return when a verified recruiting destination or draft is available",
    ],
  },
]);

const OFFICIAL_PATHS_PLAN = planFor([
  {
    id: "day1",
    label: "Review football pages",
    tasks: [
      "Open the official football program page for your top schools",
      "Confirm the program matches your competitive level",
    ],
  },
  {
    id: "day2",
    label: "Gather requirements",
    tasks: [
      "Note any listed recruiting requirements or questionnaires",
      "Save official links only — skip unverified contacts",
    ],
  },
  {
    id: "day3",
    label: "Locate official paths",
    tasks: [
      "Look for an official questionnaire or staff directory on the school site",
      "Do not invent a coach email or phone number",
    ],
  },
  {
    id: "day5",
    label: "Mark for research",
    tasks: [
      "Flag schools that still need a verified recruiting path",
      "Strengthen film and profile materials while enrichment continues",
    ],
  },
  {
    id: "day7",
    label: "Check back",
    tasks: [
      "Return to your board to review updated official links",
      "Start outreach only after a verified destination or draft appears",
    ],
  },
]);

const ENRICHMENT_PENDING_PLAN = planFor([
  {
    id: "day1",
    label: "Review Best targets",
    tasks: [
      "Confirm your Best targets look like the right competitive level",
      "Open official school links already listed on your board",
    ],
  },
  {
    id: "day2",
    label: "Strengthen materials",
    tasks: [
      "Improve film and public profile completeness",
      "Confirm graduation year and position details",
    ],
  },
  {
    id: "day3",
    label: "Confirm preferences",
    tasks: [
      "Review geography and school preferences",
      "Note schools you want to research further",
    ],
  },
  {
    id: "day5",
    label: "Research officially",
    tasks: [
      "Use official football program pages only",
      "Do not contact invented or unverified destinations",
    ],
  },
  {
    id: "day7",
    label: "Return later",
    tasks: [
      "Check Message Studio when verified recruiting paths are available",
      "Keep working one school at a time",
    ],
  },
]);

const COMPLETED_EMPTY_PLAN = planFor([
  {
    id: "day1",
    label: "Review intake",
    tasks: [
      "Review the competitive levels and geography you selected",
      "Confirm graduation year and current level",
    ],
  },
  {
    id: "day2",
    label: "Adjust preferences",
    tasks: [
      "Consider expanding geography when appropriate",
      "Confirm the desired competitive level is accurate",
    ],
  },
  {
    id: "day3",
    label: "Improve materials",
    tasks: [
      "Add film or public profile links if you have them",
      "Keep private contact details out of notes",
    ],
  },
  {
    id: "day5",
    label: "Plan next search",
    tasks: [
      "Decide what to change before another build",
      "Do not start outreach without verified schools",
    ],
  },
  {
    id: "day7",
    label: "Start carefully",
    tasks: [
      "Start a new build only after correcting the profile",
      "Return to the football intake when you are ready",
    ],
  },
]);

/**
 * Return display tracker days for the current athlete action state.
 * Day ids stay stable for persisted status rows.
 */
export function getWeeklyTrackerPlanForDisplay(
  state: AthleteRecruitingActionState,
): WeeklyTrackerDisplayDay[] {
  switch (state) {
    case "drafts_available":
      return DRAFT_ORIENTED.map((d) => ({ ...d, tasks: [...d.tasks] }));
    case "questionnaire_available":
      return QUESTIONNAIRE_PLAN;
    case "staff_directory_available":
      return STAFF_DIRECTORY_PLAN;
    case "official_program_paths_only":
      return OFFICIAL_PATHS_PLAN;
    case "contact_enrichment_pending":
      return ENRICHMENT_PENDING_PLAN;
    case "completed_empty":
      return COMPLETED_EMPTY_PLAN;
  }
}

export function weeklyPlanDisplayHasDraftInstructions(
  state: AthleteRecruitingActionState,
): boolean {
  if (state !== "drafts_available") return false;
  const text = getWeeklyTrackerPlanForDisplay(state)
    .flatMap((d) => d.tasks)
    .join(" ")
    .toLowerCase();
  return /draft|send your first messages|send the message/.test(text);
}
