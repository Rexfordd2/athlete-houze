"use client";

import { GlowButton } from "@/components/ui/GlowButton";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { MODULE_LABELS } from "@/lib/progressive-profile/catalog";
import {
  effortLabel,
  requirementLabel,
} from "@/lib/progressive-profile/visibility-copy";
import type { EnrichmentRequestView } from "@/lib/progressive-profile/types";
import { cn } from "@/lib/cn";

interface ProgressiveProfileCardProps {
  request: EnrichmentRequestView;
  onContinue?: () => void;
  onDismiss?: () => void;
  onSkipSeason?: () => void;
  className?: string;
}

export function ProgressiveProfileCard({
  request,
  onContinue,
  onDismiss,
  onSkipSeason,
  className,
}: ProgressiveProfileCardProps) {
  const improves = request.improves
    .map((id) => id.replace(/_/g, " "))
    .join(" · ");

  return (
    <GlassPanel
      className={cn(
        "space-y-4 border p-4",
        request.blocksShare
          ? "border-amber-500/35 bg-amber-500/5"
          : "border-white/10",
        className,
      )}
      aria-labelledby={`progressive-request-${request.id}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          {MODULE_LABELS[request.module]}
        </p>
        <div className="flex flex-wrap gap-2 text-xs text-muted">
          <span>{requirementLabel(request.requirement)}</span>
          <span>{effortLabel(request.estimatedMinutes)}</span>
        </div>
      </div>

      <div className="space-y-2">
        <h3
          id={`progressive-request-${request.id}`}
          className="font-display text-lg text-white"
        >
          {request.headline}
        </h3>
        <p className="text-sm leading-relaxed text-white/85">
          <span className="text-muted">Why we ask: </span>
          {request.why}
        </p>
        <p className="text-sm text-white/85">
          <span className="text-muted">What this improves: </span>
          {improves}
        </p>
        <p className="text-sm text-white/85">
          <span className="text-muted">Who can see this: </span>
          {request.whoCanSee}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {onContinue ? (
          <GlowButton type="button" onClick={onContinue} className="px-4 py-2.5 text-xs">
            Continue
          </GlowButton>
        ) : null}
        {onDismiss && request.requirement !== "required" ? (
          <button
            type="button"
            onClick={onDismiss}
            className="min-h-11 rounded-sm border border-white/15 px-3 py-2 text-sm text-muted hover:text-white"
          >
            Not now
          </button>
        ) : null}
        {onSkipSeason && request.dismissal === "season_skip" ? (
          <button
            type="button"
            onClick={onSkipSeason}
            className="min-h-11 rounded-sm border border-white/15 px-3 py-2 text-sm text-muted hover:text-white"
          >
            Skip for this season
          </button>
        ) : null}
        {request.requirement === "required" && onDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            className="min-h-11 rounded-sm border border-white/15 px-3 py-2 text-sm text-muted hover:text-white"
          >
            Exit share for now
          </button>
        ) : null}
      </div>
    </GlassPanel>
  );
}
