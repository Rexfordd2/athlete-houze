"use client";

import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { GlowButton } from "@/components/ui/GlowButton";
import { GuidancePanel } from "@/components/recruiting-board/GuidancePanel";
import {
  BUILD_FAILURE_MESSAGE,
  BUILD_PATIENCE_MESSAGE,
  getAthleteBuildProgressView,
  type AthleteBuildStepView,
} from "@/lib/recruiting-board/build-progress";
import { RECRUITING_GUIDANCE } from "@/lib/recruiting-board/recruiting-guidance";
import type { ClientRecruitingPackage } from "@/lib/recruiting-board/types";
import { cn } from "@/lib/cn";

interface BuildProgressPanelProps {
  data: ClientRecruitingPackage;
  onRetry?: () => void;
}

export function BuildProgressPanel({ data, onRetry }: BuildProgressPanelProps) {
  const progress = getAthleteBuildProgressView(data);

  return (
    <GlassPanel className="space-y-5">
      <div className="space-y-1">
        <p className="font-hud text-xs uppercase tracking-wider text-gold">
          Building your board
        </p>
        <p className="text-lg text-white">{progress.statusText}</p>
        {progress.isRunning && (
          <p className="text-sm text-muted">{BUILD_PATIENCE_MESSAGE}</p>
        )}
      </div>

      <BuildProgressStepper steps={progress.steps} />

      <GuidancePanel>{RECRUITING_GUIDANCE.buildProgress}</GuidancePanel>

      {progress.isDone && (
        <p className="text-sm text-muted">
          Taking you to your Best 25 board…
        </p>
      )}

      {progress.isFailed && (
        <div
          className="space-y-3 rounded-sm border border-red-500/30 bg-red-500/10 p-4"
          role="alert"
          aria-live="assertive"
        >
          <p className="text-sm text-red-100">
            {data.failure?.userMessage ?? BUILD_FAILURE_MESSAGE}
          </p>
          {data.failure && !data.failure.retryable ? (
            <div className="flex flex-wrap gap-2">
              <Link
                href="/dashboard/recruiting-board?new=1"
                className="inline-flex min-h-11 items-center justify-center rounded-sm border border-white/15 px-4 py-2 text-sm text-white hover:bg-white/5"
              >
                Start a new board
              </Link>
              <Link
                href="/football"
                className="inline-flex min-h-11 items-center justify-center rounded-sm border border-white/15 px-4 py-2 text-sm text-white hover:bg-white/5"
              >
                Open public preview
              </Link>
            </div>
          ) : onRetry ? (
            <GlowButton type="button" onClick={onRetry} variant="ghost" className="w-full sm:w-auto">
              Try again
            </GlowButton>
          ) : (
            <Link
              href="/dashboard/recruiting-board"
              className="inline-flex min-h-11 items-center justify-center rounded-sm border border-white/15 px-4 py-2 text-sm text-white hover:bg-white/5"
            >
              Try again
            </Link>
          )}
        </div>
      )}
    </GlassPanel>
  );
}

function BuildProgressStepper({ steps }: { steps: AthleteBuildStepView[] }) {
  return (
    <ol className="space-y-2" aria-label="Build progress">
      {steps.map((step, index) => (
        <li
          key={step.label}
          className={cn(
            "flex items-start gap-3 rounded-sm border px-3 py-2.5 text-sm transition",
            step.status === "active" && "border-gold/40 bg-gold/10",
            step.status === "complete" && "border-white/10 bg-black/20 text-white/80",
            step.status === "pending" && "border-white/5 bg-black/10 text-muted",
          )}
        >
          <StepIndicator status={step.status} stepNumber={index + 1} />
          <span className={cn(step.status === "active" && "font-medium text-white")}>
            {step.label}
          </span>
        </li>
      ))}
    </ol>
  );
}

function StepIndicator({
  status,
  stepNumber,
}: {
  status: AthleteBuildStepView["status"];
  stepNumber: number;
}) {
  if (status === "complete") {
    return (
      <span
        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-xs text-emerald-300"
        aria-hidden
      >
        ✓
      </span>
    );
  }

  if (status === "active") {
    return (
      <span
        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center"
        aria-hidden
      >
        <span className="inline-flex h-3 w-3 animate-pulse rounded-full bg-gold" />
      </span>
    );
  }

  return (
    <span
      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/15 text-[10px] text-muted"
      aria-hidden
    >
      {stepNumber}
    </span>
  );
}
