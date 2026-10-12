"use client";

import { AutopilotPlanHistory } from "@/components/dashboard/AutopilotPlanHistory";
import { AutopilotPlanPanel } from "@/components/dashboard/AutopilotPlanPanel";
import { TodaysAutopilotActions } from "@/components/dashboard/TodaysAutopilotActions";
import { WeeklyReportPreview } from "@/components/dashboard/WeeklyReportPreview";
import { GeneratePlanButton } from "@/components/dashboard/GeneratePlanButton";
import { TabbedWorkspace } from "@/components/ui/WorkspaceTabs";
import { NextStepCard } from "@/components/next-step/NextStepCard";
import type { AutopilotActionRow } from "@/lib/autopilot/create-actions-from-plan";
import type { AutopilotPlanOutput } from "@/lib/autopilot/schemas";
import type { NextStepModel } from "@/lib/next-step/types";

interface PlanHistoryRow {
  id: string;
  planDate: Date;
  plan: AutopilotPlanOutput;
  approvalStatus: string;
  humanReviewRequired: boolean;
}

/**
 * Autopilot as one emphasized next step plus Today / Plan / History, rather
 * than four stacked panels of equal weight.
 *
 * The emphasized step arrives from the shared next-step model, the same value
 * Home renders. It used to be the first row of a separately loaded queue
 * sorted by the ascending `action_priority` enum, so the two surfaces could
 * name different work — and Autopilot's least urgent action at that.
 */
export function AutopilotWorkspace({
  actions,
  plan,
  planHistory,
  weeklyReport,
  canGenerate,
  canWrite,
  canReview,
  nextStep,
  nextStepAction,
  recentlyCompleted = [],
  provenanceNote,
}: {
  actions: AutopilotActionRow[];
  plan: AutopilotPlanOutput | null;
  planHistory: PlanHistoryRow[];
  weeklyReport: {
    summary?: string;
    generatedAt?: string;
    approvalStatus?: string;
    humanReviewRequired?: boolean;
  };
  canGenerate: boolean;
  /** Whether this viewer may act on the emphasized step. */
  canWrite: boolean;
  /** True only for a reviewer who is not the athlete themselves. */
  canReview: boolean;
  nextStep: NextStepModel | null;
  /** The saved row behind the step, when the step is an Autopilot action. */
  nextStepAction: AutopilotActionRow | null;
  /** Finished tasks still shown so a completion is visible after refresh. */
  recentlyCompleted?: AutopilotActionRow[];
  /**
   * Recorded provenance for the saved plan, or null when nothing was recorded.
   * Never derived from the current provider configuration, which says nothing
   * about how an older plan was produced.
   */
  provenanceNote: string | null;
}) {
  const emphasizedActionId = nextStep?.step?.autopilotActionId ?? null;
  /*
   * Today lists the rest of the queue. The emphasized action is already
   * actionable above, so repeating it here would show the same card twice.
   */
  const queuedActions = actions.filter(
    (action) => action.id !== emphasizedActionId,
  );

  return (
    <div className="space-y-6 overflow-x-hidden">
      <header className="space-y-1">
        <p className="font-hud text-[10px] uppercase tracking-[0.25em] text-gold">
          AI Autopilot
        </p>
        <h1 className="font-display text-2xl text-white sm:text-3xl">
          Your next step
        </h1>
        {provenanceNote ? (
          <p className="text-sm text-muted">{provenanceNote}</p>
        ) : null}
      </header>

      {nextStep?.loadError ? (
        <p
          className="rounded-sm border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-100"
          role="alert"
        >
          {nextStep.loadError} This is a load failure, not an empty queue —
          nothing was deleted or reset.
        </p>
      ) : null}

      {nextStep?.step ? (
        <NextStepCard
          step={nextStep.step}
          action={nextStepAction}
          canWrite={canWrite}
          canReview={canReview}
          developmentHistory={nextStep.developmentHistory}
        />
      ) : null}

      <TabbedWorkspace
        label="Autopilot views"
        idPrefix="autopilot"
        tabs={[
          { id: "today", label: "Today", badge: queuedActions.length || null },
          { id: "plan", label: "Plan" },
          { id: "history", label: "History", badge: planHistory.length || null },
        ]}
        toolbar={canGenerate ? <GeneratePlanButton label="Regenerate plan" /> : null}
      >
        {(activeId) =>
          activeId === "today" ? (
            <TodaysAutopilotActions
              actions={queuedActions}
              recentlyCompleted={recentlyCompleted}
              canReview={canReview}
            />
          ) : activeId === "plan" ? (
            <div className="space-y-4">
              <AutopilotPlanPanel plan={plan} />
              <WeeklyReportPreview
                summary={weeklyReport.summary}
                generatedAt={weeklyReport.generatedAt}
                approvalStatus={weeklyReport.approvalStatus}
                humanReviewRequired={weeklyReport.humanReviewRequired}
              />
            </div>
          ) : (
            <AutopilotPlanHistory plans={planHistory} />
          )
        }
      </TabbedWorkspace>
    </div>
  );
}
