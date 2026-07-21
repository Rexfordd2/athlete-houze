"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { DraftCopyCard } from "@/components/recruiting-board/DraftCopyCard";
import { GuidancePanel } from "@/components/recruiting-board/GuidancePanel";
import { NextBestActionBar } from "@/components/recruiting-board/NextBestActionBar";
import { TargetStatusProgressSummary } from "@/components/recruiting-board/TargetStatusProgressSummary";
import { RecruitingBoardNav } from "@/components/recruiting-board/RecruitingBoardNav";
import { SafetyBanner } from "@/components/recruiting-board/SafetyBanner";
import { WhatYouShouldDoNext } from "@/components/recruiting-board/WhatYouShouldDoNext";
import { useRecruitingSession } from "@/components/recruiting-board/useRecruitingSession";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  findTargetByOrganizationName,
  isDraftCopyHiddenForTarget,
} from "@/lib/recruiting-board/target-status";
import { RECRUITING_GUIDANCE } from "@/lib/recruiting-board/recruiting-guidance";
import {
  findNextDraftToPersonalize,
  recruitingDraftElementId,
  scrollToRecruitingElement,
} from "@/lib/recruiting-board/next-best-action";
import {
  buildReadyToActChecklist,
  decideRecruitingNextActionFromClientPackage,
} from "@/lib/recruiting-board/decide-recruiting-next-action";
import { deriveAthleteRecruitingActionState } from "@/lib/recruiting-board/athlete-action-state";
import { buildZeroDraftEmptyStateModel } from "@/lib/recruiting-board/zero-draft-empty-state";
import { ZeroDraftEmptyState } from "@/components/recruiting-board/ZeroDraftEmptyState";

function DraftsContent() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session");
  const { data, loading, error } = useRecruitingSession(sessionId, {
    surface: "drafts",
  });

  const outreachUnlocked = data?.verificationProgress.allVerified ?? false;

  const nextDraft = useMemo(
    () =>
      data?.package
        ? findNextDraftToPersonalize({
            drafts: data.package.outreachDrafts,
            targets: data.package.best25Targets,
            targetStatuses: data.targetStatuses,
            outreachUnlocked,
          })
        : null,
    [data, outreachUnlocked],
  );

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
    return <p className="text-sm text-muted">Loading drafts...</p>;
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
          <p className="text-sm text-muted">Drafts appear after your board build finishes.</p>
        </GlassPanel>
      </div>
    );
  }

  function handlePersonalizeNextDraft() {
    if (!nextDraft) return;
    scrollToRecruitingElement(recruitingDraftElementId(nextDraft.id));
  }

  const actionState = deriveAthleteRecruitingActionState({
    package: data.package,
    draftCount: data.draftCount,
    status: data.status,
  });
  const zeroDraftModel =
    actionState.counts.draftCount === 0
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
          <h1 className="font-display text-2xl text-white">Draft Center</h1>
          <p className="mt-1 text-sm text-muted">
            Your board finished successfully. Outreach drafts appear here only when a verified
            recruiting destination is safe to use.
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
        <h1 className="font-display text-2xl text-white">Draft Center</h1>
        <p className="mt-1 text-sm text-muted">
          Personalize each draft, complete the checklist, then copy it yourself. Nothing is sent from
          Athlete Houze.
        </p>
        <p className="mt-2 text-xs text-amber-100/90" data-outreach-guarantee="no-auto-send">
          Athlete Houze never auto-sends recruiting messages. Copy one draft at a time and send it
          yourself.
        </p>
        <p className="mt-1 text-xs text-muted" data-outreach-guarantee="no-bulk">
          Work one school at a time. There is no bulk send, mail-merge, or spam tool.
        </p>
      </header>

      {showPrimaryAction && (
        <WhatYouShouldDoNext action={primaryAction} readyChecklist={readyChecklist} />
      )}

      {error ? (
        <GlassPanel>
          <p className="text-sm text-amber-200">
            Could not refresh just now ({error}). Showing your last loaded drafts.
          </p>
        </GlassPanel>
      ) : null}

      <GuidancePanel>{RECRUITING_GUIDANCE.drafts}</GuidancePanel>

      {!outreachUnlocked && (
        <GlassPanel className="border border-amber-500/30 text-sm leading-relaxed text-amber-100">
          Verify all Best 25 source links on the board before copying drafts.
        </GlassPanel>
      )}

      <TargetStatusProgressSummary progress={data.targetStatusProgress} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {data.package.outreachDrafts.map((draft) => {
          const target = findTargetByOrganizationName(
            data.package?.best25Targets ?? [],
            draft.organizationName,
          );
          const workflowStatus = target
            ? data.targetStatuses[target.id]?.status
            : undefined;
          const draftHidden =
            target && workflowStatus
              ? isDraftCopyHiddenForTarget(target, workflowStatus)
              : false;

          return (
            <DraftCopyCard
              key={draft.id}
              draft={draft}
              outreachUnlocked={outreachUnlocked}
              draftHidden={draftHidden}
              followUpDays={
                typeof draft.followUpDays === "number" ? draft.followUpDays : null
              }
            />
          );
        })}
      </div>

      <NextBestActionBar
        hint={nextDraft?.organizationName}
        actionLabel="Personalize next draft"
        onAction={handlePersonalizeNextDraft}
        hidden={!nextDraft}
      />
    </div>
  );
}

export function RecruitingDraftsPage() {
  return (
    <div className="overflow-x-hidden space-y-6">
      <SafetyBanner />
      <RecruitingBoardNav />
      <Suspense fallback={<p className="text-sm text-muted">Loading...</p>}>
        <DraftsContent />
      </Suspense>
    </div>
  );
}
