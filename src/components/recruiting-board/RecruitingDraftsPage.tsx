"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { GuidancePanel } from "@/components/recruiting-board/GuidancePanel";
import { TargetStatusProgressSummary } from "@/components/recruiting-board/TargetStatusProgressSummary";
import { RecruitingBoardNav } from "@/components/recruiting-board/RecruitingBoardNav";
import { SafetyBanner } from "@/components/recruiting-board/SafetyBanner";
import { WhatYouShouldDoNext } from "@/components/recruiting-board/WhatYouShouldDoNext";
import { MessageStudio } from "@/components/recruiting-board/message-studio/MessageStudio";
import { useRecruitingSession } from "@/components/recruiting-board/useRecruitingSession";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { RECRUITING_GUIDANCE } from "@/lib/recruiting-board/recruiting-guidance";
import {
  buildReadyToActChecklist,
  decideRecruitingNextActionFromClientPackage,
} from "@/lib/recruiting-board/decide-recruiting-next-action";
import { deriveAthleteRecruitingActionState } from "@/lib/recruiting-board/athlete-action-state";
import {
  buildZeroDraftEmptyStateModel,
  ZERO_DRAFT_HEADLINE,
} from "@/lib/recruiting-board/zero-draft-empty-state";
import { ZeroDraftEmptyState } from "@/components/recruiting-board/ZeroDraftEmptyState";
import {
  canCreateMessageWorkspace,
  resolveActionablePath,
} from "@/lib/recruiting-board/message-studio/actionable-path";

function DraftsContent({
  initialTargetId,
}: {
  initialTargetId?: string | null;
}) {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session");
  const targetId = initialTargetId ?? searchParams.get("target");
  const { data, loading, error } = useRecruitingSession(sessionId, {
    surface: "drafts",
  });

  const outreachUnlocked = data?.verificationProgress.allVerified ?? false;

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

  const showPrimaryAction = Boolean(!sessionId || data || error);

  const hasActionableCreatePath = useMemo(() => {
    if (!data?.package) return false;
    return data.package.best25Targets.some((target) => {
      const path = resolveActionablePath(target);
      const doNotUse = data.targetStatuses?.[target.id]?.status === "do_not_use";
      return canCreateMessageWorkspace({
        actionable: path.actionable,
        hasEngineDraft: false,
        doNotUse,
      }).allowed;
    });
  }, [data]);

  if (!sessionId) {
    return (
      <div className="space-y-6">
        {showPrimaryAction && (
          <WhatYouShouldDoNext action={primaryAction} readyChecklist={readyChecklist} />
        )}
        <GlassPanel>
          <p className="text-sm text-muted">
            Build a board first on the{" "}
            <Link href="/dashboard/recruiting-board" className="text-gold underline">
              start page
            </Link>
            .
          </p>
        </GlassPanel>
      </div>
    );
  }

  if (loading && !data) {
    return <p className="text-sm text-muted">Loading Message Studio…</p>;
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
          <p className="text-sm text-muted">
            Messages appear here after your board build finishes.
          </p>
        </GlassPanel>
      </div>
    );
  }

  const actionState = deriveAthleteRecruitingActionState({
    package: data.package,
    draftCount: data.draftCount,
    status: data.status,
  });
  const engineDraftCount = actionState.counts.draftCount;
  const zeroDraftModel =
    engineDraftCount === 0 && !hasActionableCreatePath
      ? buildZeroDraftEmptyStateModel({
          state: actionState.state,
          counts: actionState.counts,
          bestTargets: data.package.best25Targets,
        })
      : null;

  if (zeroDraftModel) {
    return (
      <div className="space-y-6">
        <header>
          <h1 className="font-display text-2xl text-white">Recruiting Message Studio</h1>
          <p className="mt-1 text-sm text-muted">
            Your board finished successfully. Messages appear here when a verified recruiting
            destination is safe to use.
          </p>
          <p className="mt-2 text-xs text-amber-100/90" data-outreach-guarantee="no-auto-send">
            Athlete Houze never auto-sends recruiting messages.
          </p>
        </header>

        {showPrimaryAction && (
          <WhatYouShouldDoNext action={primaryAction} readyChecklist={readyChecklist} />
        )}

        {error ? (
          <GlassPanel>
            <p className="text-sm text-amber-200">
              Could not refresh just now ({error}). Showing your last loaded status.
            </p>
          </GlassPanel>
        ) : null}

        <TargetStatusProgressSummary progress={data.targetStatusProgress} />
        <ZeroDraftEmptyState sessionId={sessionId} model={zeroDraftModel} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl text-white">Recruiting Message Studio</h1>
        <p className="mt-1 text-sm text-muted">
          Write one school message at a time. Check the list, then copy it yourself. Nothing is
          sent from Athlete Houze.
        </p>
        <p className="mt-2 text-xs text-amber-100/90" data-outreach-guarantee="no-auto-send">
          Athlete Houze never auto-sends recruiting messages. Copy one message at a time and send
          it yourself.
        </p>
        <p className="mt-1 text-xs text-muted" data-outreach-guarantee="no-bulk">
          Work one school at a time. There is no bulk send, mail-merge, or spam tool.
        </p>
        {engineDraftCount === 0 ? (
          <p className="mt-2 text-sm text-white/90" data-testid="outreach-empty-export">
            {ZERO_DRAFT_HEADLINE}
          </p>
        ) : null}
      </header>

      {showPrimaryAction && (
        <WhatYouShouldDoNext action={primaryAction} readyChecklist={readyChecklist} />
      )}

      {error ? (
        <GlassPanel>
          <p className="text-sm text-amber-200">
            Could not refresh just now ({error}). Showing your last loaded board.
          </p>
        </GlassPanel>
      ) : null}

      <GuidancePanel>{RECRUITING_GUIDANCE.drafts}</GuidancePanel>

      {!outreachUnlocked && (
        <GlassPanel className="border border-amber-500/30 text-sm leading-relaxed text-amber-100">
          Verify all Best 25 source links on the board before copying messages.
        </GlassPanel>
      )}

      <TargetStatusProgressSummary progress={data.targetStatusProgress} />

      <MessageStudio sessionId={sessionId} initialTargetId={targetId} />
    </div>
  );
}

export function RecruitingDraftsPage({
  initialTargetId = null,
}: {
  initialTargetId?: string | null;
}) {
  return (
    <div className="overflow-x-hidden space-y-6">
      <SafetyBanner />
      <RecruitingBoardNav />
      <Suspense fallback={<p className="text-sm text-muted">Loading...</p>}>
        <DraftsContent initialTargetId={initialTargetId} />
      </Suspense>
    </div>
  );
}
