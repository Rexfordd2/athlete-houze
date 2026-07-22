"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { NextBestActionBar } from "@/components/recruiting-board/NextBestActionBar";
import { RecruitingBoardNav } from "@/components/recruiting-board/RecruitingBoardNav";
import { GuidancePanel } from "@/components/recruiting-board/GuidancePanel";
import { SafetyBanner } from "@/components/recruiting-board/SafetyBanner";
import { TargetStatusProgressSummary } from "@/components/recruiting-board/TargetStatusProgressSummary";
import { WeeklyPlanSummary } from "@/components/recruiting-board/WeeklyPlanSummary";
import { WeeklyRecruitingTracker } from "@/components/recruiting-board/WeeklyRecruitingTracker";
import { WhatYouShouldDoNext } from "@/components/recruiting-board/WhatYouShouldDoNext";
import { WeeklyPlanActionCards } from "@/components/recruiting-board/WeeklyPlanActionCards";
import { MessageStudioPlanHints } from "@/components/recruiting-board/message-studio/MessageStudioPlanHints";
import {
  updateWeeklyTrackerDay,
  useRecruitingSession,
} from "@/components/recruiting-board/useRecruitingSession";
import { RECRUITING_GUIDANCE } from "@/lib/recruiting-board/recruiting-guidance";
import {
  recruitingTrackerDayElementId,
  scrollToRecruitingElement,
} from "@/lib/recruiting-board/next-best-action";
import {
  buildReadyToActChecklist,
  decideRecruitingNextActionFromClientPackage,
} from "@/lib/recruiting-board/decide-recruiting-next-action";
import { buildWeeklyPlanActions } from "@/lib/recruiting-board/build-weekly-plan-actions";
import { deriveAthleteRecruitingActionState } from "@/lib/recruiting-board/athlete-action-state";
import { getWeeklyTrackerPlanForDisplay } from "@/lib/recruiting-board/weekly-tracker-display";
import { GlassPanel } from "@/components/ui/GlassPanel";

function PlanContent() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session");
  const { data, loading, error, refresh } = useRecruitingSession(sessionId, {
    surface: "plan",
  });
  const [markingDone, setMarkingDone] = useState(false);

  const primaryAction = useMemo(
    () =>
      decideRecruitingNextActionFromClientPackage(sessionId, data, {
        sessionUnavailable: Boolean(sessionId && error && !data),
      }),
    [sessionId, data, error],
  );

  const readyChecklist = useMemo(
    () =>
      buildReadyToActChecklist({
        sessionId,
        status: data?.status,
        package: data?.package ?? null,
        verifications: data?.verifications ?? [],
        verificationProgress: data?.verificationProgress ?? null,
        targetStatuses: data?.targetStatuses ?? null,
        targetStatusProgress: data?.targetStatusProgress ?? null,
      }),
    [sessionId, data],
  );

  const weeklyActions = useMemo(
    () =>
      buildWeeklyPlanActions({
        sessionId,
        primaryAction,
        package: data?.package ?? null,
        weeklyTracker: data?.weeklyTracker ?? null,
        draftCount: data?.draftCount,
      }),
    [sessionId, primaryAction, data],
  );

  const displayPlan = useMemo(() => {
    if (!data?.package) return null;
    const action = deriveAthleteRecruitingActionState({
      package: data.package,
      draftCount: data.draftCount,
      status: data.status,
    });
    return getWeeklyTrackerPlanForDisplay(action.state);
  }, [data]);

  const nextDisplayDay =
    displayPlan && data?.weeklyTracker
      ? displayPlan.find(
          (day) => data.weeklyTracker.days[day.id]?.status !== "done",
        ) ?? null
      : null;

  const showPrimaryAction = Boolean(!sessionId || data || error);

  if (!sessionId) {
    return (
      <div className="space-y-6">
        {showPrimaryAction && (
          <WhatYouShouldDoNext action={primaryAction} readyChecklist={readyChecklist} />
        )}
        <GlassPanel>
          <p className="text-sm text-muted">
            Build a board on the{" "}
            <Link href="/dashboard/recruiting-board" className="text-gold underline">
              start page
            </Link>{" "}
            to see your plan for the week.
          </p>
        </GlassPanel>
      </div>
    );
  }

  if (loading && !data) {
    return <p className="text-sm text-muted">Loading your plan...</p>;
  }

  if (error && !data) {
    return (
      <div className="space-y-6">
        {showPrimaryAction && (
          <WhatYouShouldDoNext action={primaryAction} readyChecklist={readyChecklist} />
        )}
        <GlassPanel className="space-y-2">
          <p className="text-sm text-red-300">{error}</p>
          <p className="text-sm text-muted">
            Return to the{" "}
            <Link href="/dashboard/recruiting-board" className="text-gold underline">
              setup page
            </Link>{" "}
            to resume or rebuild.
          </p>
        </GlassPanel>
      </div>
    );
  }

  if (!data?.package) {
    return (
      <div className="space-y-6">
        {showPrimaryAction && (
          <WhatYouShouldDoNext action={primaryAction} readyChecklist={readyChecklist} />
        )}
        {error ? (
          <GlassPanel>
            <p className="text-sm text-amber-200">
              Could not refresh just now ({error}). Showing the last loaded status.
            </p>
          </GlassPanel>
        ) : null}
        <GlassPanel>
          <p className="text-sm text-muted">Your plan for the week shows up when your board is done building.</p>
        </GlassPanel>
      </div>
    );
  }

  async function handleMarkNextTaskDone() {
    if (!sessionId || !nextDisplayDay) return;
    setMarkingDone(true);
    try {
      await updateWeeklyTrackerDay(sessionId, nextDisplayDay.id, { status: "done" });
      scrollToRecruitingElement(recruitingTrackerDayElementId(nextDisplayDay.id));
      refresh();
    } finally {
      setMarkingDone(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl text-white">Weekly Plan</h1>
        <p className="mt-1 text-sm text-muted">
          Here is your plan for the week. Do one small step at a time.
        </p>
      </header>
      {showPrimaryAction && (
        <WhatYouShouldDoNext action={primaryAction} readyChecklist={readyChecklist} />
      )}
      {error ? (
        <GlassPanel>
          <p className="text-sm text-amber-200">
            Could not refresh just now ({error}). Showing your last loaded plan.
          </p>
        </GlassPanel>
      ) : null}
      <WeeklyPlanActionCards
        primary={weeklyActions.primary}
        secondary={weeklyActions.secondary}
      />
      <MessageStudioPlanHints sessionId={sessionId} />
      <GuidancePanel>{RECRUITING_GUIDANCE.plan}</GuidancePanel>
      <TargetStatusProgressSummary progress={data.targetStatusProgress} />
      <WeeklyPlanSummary
        pkg={data.package}
        draftCount={data.draftCount}
        setupHref={`/dashboard/recruiting-board?session=${encodeURIComponent(sessionId)}`}
      />
      {displayPlan ? (
        <WeeklyRecruitingTracker
          sessionId={sessionId}
          tracker={data.weeklyTracker}
          displayPlan={displayPlan}
          onUpdated={() => void refresh()}
        />
      ) : null}

      <NextBestActionBar
        hint={
          nextDisplayDay
            ? `${nextDisplayDay.label}: ${nextDisplayDay.tasks[0]}`
            : undefined
        }
        actionLabel="Mark next task done"
        onAction={() => void handleMarkNextTaskDone()}
        disabled={markingDone}
        hidden={!nextDisplayDay}
      />
    </div>
  );
}

export function RecruitingPlanPage() {
  return (
    <div className="overflow-x-hidden space-y-6">
      <SafetyBanner />
      <RecruitingBoardNav />
      <Suspense fallback={<p className="text-sm text-muted">Loading...</p>}>
        <PlanContent />
      </Suspense>
    </div>
  );
}
