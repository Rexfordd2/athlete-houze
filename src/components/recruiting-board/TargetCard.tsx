"use client";

import { useState } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { getTargetWarningGuidance } from "@/lib/recruiting-board/recruiting-guidance";
import {
  buildWhyMayFit,
  formatTargetLevel,
  formatTargetRegion,
  getTargetFitBadge,
  getTargetVerificationBadge,
  isDoNotRecommendTarget,
  VERIFICATION_BADGE_LABELS,
  type TargetVerificationBadge,
} from "@/lib/recruiting-board/target-board";
import {
  getSelectableTargetStatuses,
  isDraftCopyHiddenForTarget,
  TARGET_STATUS_LABELS,
} from "@/lib/recruiting-board/target-status";
import type { RecruitingTarget, TargetWorkflowStatus } from "@/lib/recruiting-board/types";
import { cn } from "@/lib/cn";
import { recruitingBoardTargetElementId } from "@/lib/recruiting-board/next-best-action";
import { updateTargetWorkflowStatus, verifyTargetSource } from "./useRecruitingSession";

interface TargetCardProps {
  target: RecruitingTarget;
  sessionId: string;
  verified: boolean;
  sourceOpened: boolean;
  workflowStatus: TargetWorkflowStatus;
  onSourceOpened: () => void;
  onVerified: () => void;
  onStatusUpdated: () => void;
}

const FIT_BADGE_STYLES = {
  good: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
  warn: "border-amber-500/30 bg-amber-500/10 text-amber-100",
  neutral: "border-white/15 bg-white/5 text-white/80",
} as const;

const VERIFICATION_BADGE_STYLES: Record<TargetVerificationBadge, string> = {
  unverified: "border-white/15 bg-white/5 text-muted",
  source_opened: "border-sky-500/30 bg-sky-500/10 text-sky-100",
  verified: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
  needs_review: "border-amber-500/30 bg-amber-500/10 text-amber-100",
  do_not_use: "border-red-500/30 bg-red-500/10 text-red-100",
};

export function TargetCard({
  target,
  sessionId,
  verified,
  sourceOpened,
  workflowStatus,
  onSourceOpened,
  onVerified,
  onStatusUpdated,
}: TargetCardProps) {
  const [confirming, setConfirming] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const fitBadge = getTargetFitBadge(target);
  const verificationBadge = getTargetVerificationBadge(target, verified, sourceOpened);
  const doNotRecommend = isDoNotRecommendTarget(target);
  const actionsHidden = isDraftCopyHiddenForTarget(target, workflowStatus);
  const warningGuidance = getTargetWarningGuidance(target);

  async function handleConfirm() {
    setConfirming(true);
    setError(null);
    try {
      await verifyTargetSource(sessionId, target.id, target.bestContactUrl);
      onVerified();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save verification.");
    } finally {
      setConfirming(false);
    }
  }

  async function handleStatusChange(nextStatus: TargetWorkflowStatus) {
    setStatusSaving(true);
    setStatusError(null);
    try {
      await updateTargetWorkflowStatus(sessionId, target.id, nextStatus);
      onStatusUpdated();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : "Could not save status.");
    } finally {
      setStatusSaving(false);
    }
  }

  const statusOptions = getSelectableTargetStatuses(verified);

  return (
    <GlassPanel
      id={recruitingBoardTargetElementId(target.id)}
      className={cn(
        "flex h-full scroll-mt-24 flex-col gap-4",
        doNotRecommend && "border-red-500/20",
      )}
    >
      <section className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="font-hud text-xs uppercase tracking-wider text-gold">
              #{target.targetRank}
            </p>
            <h3 className="break-words font-display text-lg text-white">{target.organizationName}</h3>
          </div>
          <span
            className={cn(
              "shrink-0 rounded-sm border px-2 py-1 text-[10px] font-medium uppercase tracking-wider",
              FIT_BADGE_STYLES[fitBadge.tone],
            )}
          >
            {fitBadge.label}
          </span>
        </div>

        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted">Level</dt>
            <dd className="text-white">{formatTargetLevel(target.opportunityLevel)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Location / region</dt>
            <dd className="text-white">{formatTargetRegion(target)}</dd>
          </div>
        </dl>
      </section>

      <section className="space-y-2 rounded-sm border border-white/10 bg-black/20 p-3">
        <h4 className="text-xs font-medium uppercase tracking-wider text-gold">
          Why this may fit
        </h4>
        <p className="text-sm leading-relaxed text-white/90">{buildWhyMayFit(target)}</p>
      </section>

      {warningGuidance.length > 0 && (
        <section className="space-y-2 rounded-sm border border-amber-500/25 bg-amber-500/5 p-3">
          <h4 className="text-xs font-medium uppercase tracking-wider text-amber-200">
            Heads up
          </h4>
          <div className="space-y-2 text-sm leading-relaxed text-amber-100/90">
            {warningGuidance.map((item) => (
              <div key={`${item.label}-${item.message}`}>
                <p className="font-medium text-amber-100">{item.label}</p>
                <p>{item.message}</p>
                {item.detail && <p className="text-xs text-amber-100/80">{item.detail}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-2 rounded-sm border border-white/10 bg-black/20 p-3">
        <label
          htmlFor={`target-status-${target.id}`}
          className="text-xs font-medium uppercase tracking-wider text-gold"
        >
          Your status
        </label>
        <select
          id={`target-status-${target.id}`}
          value={workflowStatus}
          disabled={statusSaving}
          onChange={(event) =>
            void handleStatusChange(event.target.value as TargetWorkflowStatus)
          }
          className="min-h-11 w-full rounded-sm border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-gold/40"
        >
          {statusOptions.map((option) => (
            <option
              key={option.value}
              value={option.value}
              disabled={option.disabled}
              className="bg-black text-white"
            >
              {option.label}
            </option>
          ))}
        </select>
        <p className="text-xs text-muted">
          {TARGET_STATUS_LABELS[workflowStatus]} — update this yourself as you work each target.
        </p>
        {workflowStatus === "contacted_manually" && (
          <p className="text-xs text-amber-100">
            Log outreach you sent outside Athlete Houze. This app does not send messages for you.
          </p>
        )}
        {statusError && <p className="text-xs text-red-300">{statusError}</p>}
      </section>

      <section className="mt-auto space-y-3 border-t border-white/10 pt-4">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-medium uppercase tracking-wider text-muted">
            Source verification
          </h4>
          <span
            className={cn(
              "rounded-sm border px-2 py-1 text-[10px] uppercase tracking-wider",
              VERIFICATION_BADGE_STYLES[verificationBadge],
            )}
          >
            {VERIFICATION_BADGE_LABELS[verificationBadge]}
          </span>
        </div>

        <a
          href={target.bestContactUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onSourceOpened}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-sm border border-white/15 bg-white/5 px-3 py-2.5 text-center text-sm font-medium text-gold hover:bg-white/10"
        >
          Open source
        </a>

        {!actionsHidden ? (
          <label className="flex min-h-11 items-start gap-3 text-sm text-muted">
            <input
              type="checkbox"
              checked={verified}
              disabled={verified || confirming || verificationBadge === "do_not_use"}
              onChange={() => {
                if (!verified) void handleConfirm();
              }}
              className="mt-0.5 h-11 w-11 shrink-0 accent-gold"
            />
            <span>I confirmed this source is current</span>
          </label>
        ) : (
          <p className="text-xs text-red-200">
            This target is marked do not use. Draft copy is hidden until you change the status after
            a fresh review.
          </p>
        )}

        {verificationBadge === "do_not_use" && !actionsHidden && (
          <p className="text-xs text-red-200">
            This contact is marked do not use. Verify with a coach before taking action.
          </p>
        )}

        {error && <p className="text-xs text-red-300">{error}</p>}
      </section>
    </GlassPanel>
  );
}
