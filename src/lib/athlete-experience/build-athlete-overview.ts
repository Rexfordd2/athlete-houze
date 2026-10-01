/**
 * Athlete/parent Overview model — What matters now hierarchy.
 * Pure builder; UI composes links and empty states.
 */

import type { RecruitingPrimaryAction, ReadyToActItem } from "@/lib/recruiting-board/decide-recruiting-next-action";
import {
  buildSchoolPipelineSummary,
  type SchoolPipelineSummary,
} from "@/lib/recruiting-board/pipeline-stages";
import type { TargetStatusMap, RecruitingTarget } from "@/lib/recruiting-board/types";
import { buildWeeklyPlanActions, type WeeklyPlanAction } from "@/lib/recruiting-board/build-weekly-plan-actions";
import type { WeeklyRecruitingTracker } from "@/lib/recruiting-board/types";
import type { AthleteFacingWeeklyPackage } from "@/lib/recruiting-board/types";

export type RecruitingStageLabel =
  | "Getting started"
  | "Building readiness"
  | "Ready to contact"
  | "In outreach"
  | "Following up"
  | "Needs attention";

export interface OverviewDeadline {
  id: string;
  label: string;
  dueAt: string | null;
  owner: string;
  href: string | null;
}

export interface OverviewWin {
  id: string;
  label: string;
  at: string | null;
}

export interface OverviewSupportRequest {
  id: string;
  kind: string;
  dueAt: string | null;
}

export interface OverviewJourneyChange {
  id: string;
  summary: string;
  domainLabel: string | null;
  reviewAt: string | null;
}

export interface AthleteOverviewModel {
  athleteDisplayName: string;
  recruitingStage: RecruitingStageLabel;
  whatMattersNow: string;
  whyItMatters: string;
  primaryActions: WeeklyPlanAction[];
  whoOwnsIt: string;
  whenDue: string | null;
  pipeline: SchoolPipelineSummary | null;
  readiness: {
    checklist: ReadyToActItem[];
    passportLabel: string;
    metCount: number;
    totalCount: number;
  };
  journeyChanges: OverviewJourneyChange[];
  supportRequests: OverviewSupportRequest[];
  deadlines: OverviewDeadline[];
  recentWins: OverviewWin[];
  loadError: string | null;
}

function stageFromActionKey(key: string): RecruitingStageLabel {
  switch (key) {
    case "invalid_session":
    case "incomplete_profile":
    case "board_not_built":
      return "Getting started";
    case "build_running":
    case "proof_gap":
    case "shortlist_missing":
    case "sources_need_verification":
      return "Building readiness";
    case "drafts_locked":
    case "draft_requires_personalization":
    case "first_outreach_ready":
      return "Ready to contact";
    case "continue_outreach_wave":
      return "In outreach";
    case "follow_up_due":
      return "Following up";
    case "build_failed":
    case "no_safe_targets":
    case "sessionUnavailable":
      return "Needs attention";
    default:
      return "Getting started";
  }
}

export function buildAthleteOverviewModel(input: {
  athleteDisplayName?: string | null;
  primaryAction: RecruitingPrimaryAction;
  readyChecklist: ReadyToActItem[];
  sessionId?: string | null;
  package?: AthleteFacingWeeklyPackage | null;
  weeklyTracker?: WeeklyRecruitingTracker | null;
  targets?: RecruitingTarget[];
  targetStatuses?: TargetStatusMap;
  hasProofGaps?: boolean;
  passportLabel?: string | null;
  journeyChanges?: OverviewJourneyChange[];
  supportRequests?: OverviewSupportRequest[];
  loadError?: string | null;
  now?: Date;
}): AthleteOverviewModel {
  const actions = buildWeeklyPlanActions({
    sessionId: input.sessionId ?? null,
    primaryAction: input.primaryAction,
    package: input.package,
    weeklyTracker: input.weeklyTracker,
    journeyDomainLabel: input.journeyChanges?.[0]?.domainLabel ?? null,
    journeyBarrier: null,
    now: input.now,
  });

  const primaryActions = actions.primary.slice(0, 3);
  const first = primaryActions[0];

  const targets = input.targets ?? input.package?.best25Targets ?? [];
  const statuses = input.targetStatuses ?? {};
  const pipeline =
    targets.length > 0
      ? buildSchoolPipelineSummary({
          targets,
          statuses,
          hasProofGaps: input.hasProofGaps,
        })
      : null;

  const checklist = input.readyChecklist;
  const metCount = checklist.filter((c) => c.met).length;

  const deadlines: OverviewDeadline[] = [];
  for (const a of primaryActions) {
    if (a.dueDate) {
      deadlines.push({
        id: `action-${a.id}`,
        label: a.title,
        dueAt: a.dueDate,
        owner: a.owner,
        href: a.href,
      });
    }
  }
  for (const req of input.supportRequests ?? []) {
    if (req.dueAt) {
      deadlines.push({
        id: `support-${req.id}`,
        label: `Support: ${req.kind.replace(/_/g, " ")}`,
        dueAt: req.dueAt,
        owner: "support_team",
        href: "/dashboard/support-team",
      });
    }
  }
  for (const j of input.journeyChanges ?? []) {
    if (j.reviewAt) {
      deadlines.push({
        id: `journey-${j.id}`,
        label: j.summary,
        dueAt: j.reviewAt,
        owner: "athlete",
        href: "/dashboard/journey",
      });
    }
  }

  const recentWins: OverviewWin[] = [];
  const tracker = input.weeklyTracker;
  if (tracker?.days) {
    for (const [dayId, state] of Object.entries(tracker.days)) {
      if (state.status === "done") {
        recentWins.push({
          id: `tracker-${dayId}`,
          label: `Completed weekly tracker: ${dayId}`,
          at: tracker.updatedAt,
        });
      }
    }
  }

  return {
    athleteDisplayName: input.athleteDisplayName?.trim() || "Athlete",
    recruitingStage: stageFromActionKey(input.primaryAction.actionKey),
    whatMattersNow: input.primaryAction.title,
    whyItMatters: input.primaryAction.whyItMatters,
    primaryActions,
    whoOwnsIt: first?.owner ?? "athlete",
    whenDue: first?.dueDate ?? null,
    pipeline,
    readiness: {
      checklist,
      passportLabel:
        input.passportLabel?.trim() ||
        "Passport readiness updates as you verify evidence",
      metCount,
      totalCount: checklist.length,
    },
    journeyChanges: input.journeyChanges ?? [],
    supportRequests: input.supportRequests ?? [],
    deadlines: deadlines.slice(0, 8),
    recentWins: recentWins.slice(0, 5),
    loadError: input.loadError ?? null,
  };
}
