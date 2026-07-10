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
import { WhatDoIDoNext } from "@/components/recruiting-board/WhatDoIDoNext";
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
import { getNextRecruitingActionFromClientPackage } from "@/lib/recruiting-board/next-recruiting-action";

function DraftsContent() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session");
  const { data, loading, error } = useRecruitingSession(sessionId);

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

  const nextAction = useMemo(
    () => getNextRecruitingActionFromClientPackage(sessionId, data, "drafts"),
    [sessionId, data],
  );

  const showNextAction = Boolean(!sessionId || data);

  if (!sessionId) {
    return (
      <div className="space-y-6">
        {showNextAction && <WhatDoIDoNext recommendation={nextAction} />}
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

  if (error) {
    return <p className="text-sm text-red-300">{error}</p>;
  }

  if (!data?.package) {
    return (
      <div className="space-y-6">
        {showNextAction && <WhatDoIDoNext recommendation={nextAction} />}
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

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl text-white">Draft Center</h1>
        <p className="mt-1 text-sm text-muted">
          Personalize each draft, complete the checklist, then copy it yourself. Nothing is sent from
          Athlete Houze.
        </p>
      </header>

      {showNextAction && <WhatDoIDoNext recommendation={nextAction} />}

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
