/**
 * Structured weekly plan actions for athlete/parent UX.
 * Max three primary + optional secondary. Deterministic — no AI.
 */

import { deriveAthleteRecruitingActionState } from "./athlete-action-state";
import type { RecruitingPrimaryAction } from "./decide-recruiting-next-action";
import { getWeeklyTrackerPlanForDisplay } from "./weekly-tracker-display";
import type {
  AthleteFacingWeeklyPackage,
  WeeklyRecruitingTracker,
  WeeklyTrackerDayId,
} from "./types";
import type { MessageWeeklyPlanHints } from "./message-studio/weekly-plan-mapping";

export const MAX_WEEKLY_PRIMARY_ACTIONS = 3;

export type WeeklyPlanActionOwner =
  | "athlete"
  | "parent"
  | "coach"
  | "trainer"
  | "support_team";

export type WeeklyPlanActionPriority = "primary" | "secondary";

export interface WeeklyPlanAction {
  id: string;
  priority: WeeklyPlanActionPriority;
  title: string;
  owner: WeeklyPlanActionOwner;
  reason: string;
  /** Organization name or Journey domain label */
  linkedSchoolOrJourneyDomain: string | null;
  dueDate: string | null;
  evidenceRequired: string;
  completed: boolean;
  barrier: string | null;
  href: string | null;
}

export interface WeeklyPlanActionsResult {
  primary: WeeklyPlanAction[];
  secondary: WeeklyPlanAction[];
}

function trackerDayDone(
  tracker: WeeklyRecruitingTracker | null | undefined,
  dayId: WeeklyTrackerDayId,
): boolean {
  return tracker?.days?.[dayId]?.status === "done";
}

function isoInDays(from: Date, days: number): string {
  const d = new Date(from);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Build weekly plan action cards from primary next-action + tracker + package.
 */
export function buildWeeklyPlanActions(input: {
  sessionId: string | null;
  primaryAction: RecruitingPrimaryAction;
  package?: AthleteFacingWeeklyPackage | null;
  weeklyTracker?: WeeklyRecruitingTracker | null;
  /** Prefer output_counts draftCount when draft bodies are deferred on cold paint. */
  draftCount?: number | null;
  journeyDomainLabel?: string | null;
  journeyBarrier?: string | null;
  /** Optional Message Studio hints — preferred when a message status is known. */
  messageHints?: MessageWeeklyPlanHints | null;
  now?: Date;
}): WeeklyPlanActionsResult {
  const now = input.now ?? new Date();
  const sessionQ = input.sessionId
    ? `?session=${encodeURIComponent(input.sessionId)}`
    : "";
  const pkg = input.package ?? null;
  const topSchool = pkg?.best25Targets?.[0]?.organizationName ?? null;
  const proofGap = pkg?.missingProof?.find((p) => p.priority === "high");
  const actionState = deriveAthleteRecruitingActionState({
    package: pkg,
    draftCount: input.draftCount ?? pkg?.outreachDrafts.length ?? 0,
  });
  const displayPlan = getWeeklyTrackerPlanForDisplay(actionState.state);

  const candidates: WeeklyPlanAction[] = [];

  if (input.messageHints && input.messageHints.actions.length > 0) {
    const hrefBase = input.messageHints.hrefSuffix.startsWith("/")
      ? input.messageHints.hrefSuffix
      : `/dashboard/recruiting-board/drafts`;
    candidates.push({
      id: `message-studio-${input.messageHints.state}`,
      priority: "primary",
      title: input.messageHints.actions[0]!,
      owner: "athlete",
      reason: input.messageHints.actions.slice(1).join(" · ") ||
        "Continue in Recruiting Message Studio.",
      linkedSchoolOrJourneyDomain: topSchool,
      dueDate: isoInDays(now, 2),
      evidenceRequired: "Saved message progress or logged outcome in Message Studio",
      completed: false,
      barrier: null,
      href: input.sessionId
        ? `${hrefBase}${sessionQ}`
        : hrefBase,
    });
  }

  candidates.push({
    id: `primary-${input.primaryAction.actionKey}`,
    priority: "primary",
    title: input.primaryAction.title,
    owner: "athlete",
    reason: input.primaryAction.whyItMatters,
    linkedSchoolOrJourneyDomain:
      topSchool ?? input.journeyDomainLabel ?? null,
    dueDate: isoInDays(now, 2),
    evidenceRequired:
      proofGap?.proofItem ??
      "Confirm the next step with a checked source or completed tracker day",
    completed: false,
    barrier: input.primaryAction.blocking
      ? "Blocking — finish this before deeper outreach"
      : input.journeyBarrier ?? null,
    href: input.primaryAction.destinationRoute,
  });

  for (const day of displayPlan) {
    const done = trackerDayDone(input.weeklyTracker, day.id);
    if (done) continue;
    const dayOffset =
      day.id === "day1"
        ? 1
        : day.id === "day2"
          ? 2
          : day.id === "day3"
            ? 3
            : day.id === "day5"
              ? 5
              : 7;
    candidates.push({
      id: `tracker-${day.id}`,
      priority: "primary",
      title: day.label,
      owner: "athlete",
      reason: day.tasks.join(" · "),
      linkedSchoolOrJourneyDomain: topSchool,
      dueDate: isoInDays(now, dayOffset),
      evidenceRequired: day.tasks[0] ?? "Complete this tracker day",
      completed: false,
      barrier: null,
      href: input.sessionId
        ? `/dashboard/recruiting-board/plan${sessionQ}#tracker-${day.id}`
        : `/dashboard/recruiting-board/plan`,
    });
  }

  if (proofGap) {
    candidates.push({
      id: "proof-gap",
      priority: "secondary",
      title: `Add proof: ${proofGap.proofItem}`,
      owner: "athlete",
      reason: "Missing proof slows Safe Reach Out.",
      linkedSchoolOrJourneyDomain: input.journeyDomainLabel ?? "Recruiting Board",
      dueDate: isoInDays(now, 5),
      evidenceRequired: proofGap.proofItem,
      completed: false,
      barrier: null,
      href: input.sessionId
        ? `/dashboard/recruiting-board${sessionQ}`
        : "/dashboard/recruiting-board",
    });
  }

  if (input.journeyDomainLabel) {
    candidates.push({
      id: "journey-review",
      priority: "secondary",
      title: `Review Journey: ${input.journeyDomainLabel}`,
      owner: "parent",
      reason: "Journey changes can reshape this week's priorities.",
      linkedSchoolOrJourneyDomain: input.journeyDomainLabel,
      dueDate: isoInDays(now, 7),
      evidenceRequired: "Note what changed and whether support is needed",
      completed: false,
      barrier: input.journeyBarrier ?? null,
      href: "/dashboard/journey",
    });
  }

  // Dedupe by id; take first MAX primary, rest secondary (cap secondary at 3)
  const seen = new Set<string>();
  const primary: WeeklyPlanAction[] = [];
  const secondary: WeeklyPlanAction[] = [];

  for (const action of candidates) {
    if (seen.has(action.id)) continue;
    seen.add(action.id);
    if (primary.length < MAX_WEEKLY_PRIMARY_ACTIONS && action.priority === "primary") {
      primary.push({ ...action, priority: "primary" });
    } else if (secondary.length < 3) {
      secondary.push({ ...action, priority: "secondary" });
    }
  }

  // If primary under-filled, promote from remaining tracker/candidates already in secondary
  while (primary.length < MAX_WEEKLY_PRIMARY_ACTIONS && secondary.length > 0) {
    const next = secondary.shift()!;
    primary.push({ ...next, priority: "primary" });
  }

  return { primary, secondary };
}
