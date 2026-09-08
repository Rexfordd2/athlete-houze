"use client";

import { useState } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  buildWhyMayFit,
  formatTargetLevel,
  getTargetVerificationBadge,
  targetHasWarningBadge,
  VERIFICATION_BADGE_LABELS,
  type TargetVerificationBadge,
} from "@/lib/recruiting-board/target-board";
import type { RecruitingTarget } from "@/lib/recruiting-board/types";
import { cn } from "@/lib/cn";
import { verifyTargetSource } from "./useRecruitingSession";

interface TopVerifyTargetCardProps {
  target: RecruitingTarget;
  displayRank: number;
  sessionId: string;
  verified: boolean;
  sourceOpened: boolean;
  onSourceOpened: () => void;
  onVerified: () => void;
}

const VERIFICATION_BADGE_STYLES: Record<TargetVerificationBadge, string> = {
  unverified: "border-white/15 bg-white/5 text-muted",
  source_opened: "border-sky-500/30 bg-sky-500/10 text-sky-100",
  verified: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
  needs_review: "border-amber-500/30 bg-amber-500/10 text-amber-100",
  do_not_use: "border-red-500/30 bg-red-500/10 text-red-100",
};

export function TopVerifyTargetCard({
  target,
  displayRank,
  sessionId,
  verified,
  sourceOpened,
  onSourceOpened,
  onVerified,
}: TopVerifyTargetCardProps) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const verificationBadge = getTargetVerificationBadge(target, verified, sourceOpened);
  const showWarningBadge = targetHasWarningBadge(target);
  const fitReason = buildWhyMayFit(target);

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

  return (
    <GlassPanel className="flex h-full flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <p className="font-hud text-xs uppercase tracking-wider text-gold">#{displayRank}</p>
          <h3 className="break-words font-display text-base text-white">{target.organizationName}</h3>
          <p className="text-xs text-muted">{formatTargetLevel(target.opportunityLevel)}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {showWarningBadge && (
            <span className="rounded-sm border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-amber-100">
              Warning
            </span>
          )}
          <span
            className={cn(
              "rounded-sm border px-2 py-0.5 text-[10px] uppercase tracking-wider",
              VERIFICATION_BADGE_STYLES[verificationBadge],
            )}
          >
            {VERIFICATION_BADGE_LABELS[verificationBadge]}
          </span>
        </div>
      </div>

      <p className="line-clamp-2 text-sm leading-relaxed text-white/85">{fitReason}</p>

      <div className="mt-auto space-y-2 border-t border-white/10 pt-3">
        <a
          href={target.bestContactUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onSourceOpened}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-sm border border-white/15 bg-white/5 px-3 py-2.5 text-center text-sm font-medium text-gold hover:bg-white/10"
        >
          Open source
        </a>

        <label className="flex min-h-11 items-start gap-2 text-xs text-muted">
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

        {error && <p className="text-xs text-red-300">{error}</p>}
      </div>
    </GlassPanel>
  );
}
