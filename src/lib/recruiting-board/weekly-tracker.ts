import { sanitizeDisplayText } from "./safety-gates";
import type { WeeklyRecruitingTracker, WeeklyTrackerDayId, WeeklyTrackerDayState } from "./types";

export const WEEKLY_TRACKER_INTRO =
  "Do one small step at a time. You send every message yourself — not through Athlete Houze.";

export const WEEKLY_TRACKER_STATUS_LABELS = {
  not_started: "Not started",
  in_progress: "In progress",
  done: "Done",
} as const;

export const WEEKLY_TRACKER_PLAN = [
  {
    id: "day1" as const,
    label: "First step",
    tasks: [
      "Check the links for your top 5 schools",
      "Skip any contact that looks unsafe or out of date",
    ],
  },
  {
    id: "day2" as const,
    label: "Build your proof",
    tasks: ["Make 3 message drafts your own", "Check your film and profile links"],
  },
  {
    id: "day3" as const,
    label: "Send manually",
    tasks: [
      "Send your first messages yourself (outside Athlete Houze)",
      "Write down who you contacted",
    ],
  },
  {
    id: "day5" as const,
    label: "Check replies",
    tasks: ["Look for replies", "Update where each school stands"],
  },
  {
    id: "day7" as const,
    label: "Plan next wave",
    tasks: ["Pick your next 5 schools", "Plan your next round of messages"],
  },
] as const;

export const WEEKLY_TRACKER_DAY_IDS = WEEKLY_TRACKER_PLAN.map((day) => day.id);

export const MAX_TRACKER_NOTES_LENGTH = 500;

export function createDefaultWeeklyTracker(now = new Date()): WeeklyRecruitingTracker {
  const days = Object.fromEntries(
    WEEKLY_TRACKER_DAY_IDS.map((id) => [id, { status: "not_started" as const, notes: "" }]),
  ) as Record<WeeklyTrackerDayId, WeeklyTrackerDayState>;

  return {
    days,
    updatedAt: now.toISOString(),
  };
}

export function normalizeWeeklyTracker(
  tracker: WeeklyRecruitingTracker | null | undefined,
): WeeklyRecruitingTracker {
  const base = createDefaultWeeklyTracker();
  if (!tracker?.days) return base;

  for (const day of WEEKLY_TRACKER_PLAN) {
    const saved = tracker.days[day.id];
    if (!saved) continue;
    base.days[day.id] = {
      status: isWeeklyTrackerStatus(saved.status) ? saved.status : "not_started",
      notes: typeof saved.notes === "string" ? saved.notes : "",
    };
  }

  if (tracker.updatedAt) {
    base.updatedAt = tracker.updatedAt;
  }

  return base;
}

export function isWeeklyTrackerStatus(value: string): value is WeeklyTrackerDayState["status"] {
  return value === "not_started" || value === "in_progress" || value === "done";
}

export function isWeeklyTrackerDayId(value: string): value is WeeklyTrackerDayId {
  return WEEKLY_TRACKER_DAY_IDS.includes(value as WeeklyTrackerDayId);
}

export function sanitizeTrackerNotes(notes: string): string {
  const trimmed = notes.trim().slice(0, MAX_TRACKER_NOTES_LENGTH);
  return sanitizeDisplayText(trimmed);
}

export function patchWeeklyTracker(
  tracker: WeeklyRecruitingTracker | null | undefined,
  dayId: WeeklyTrackerDayId,
  patch: Partial<WeeklyTrackerDayState>,
  now = new Date(),
): WeeklyRecruitingTracker {
  const normalized = normalizeWeeklyTracker(tracker);
  const current = normalized.days[dayId];

  normalized.days[dayId] = {
    status: patch.status && isWeeklyTrackerStatus(patch.status) ? patch.status : current.status,
    notes: patch.notes !== undefined ? sanitizeTrackerNotes(patch.notes) : current.notes,
  };
  normalized.updatedAt = now.toISOString();

  return normalized;
}

export function countCompletedTrackerDays(tracker: WeeklyRecruitingTracker): number {
  return WEEKLY_TRACKER_DAY_IDS.filter((id) => tracker.days[id].status === "done").length;
}
