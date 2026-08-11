"use client";

import type { ReadinessLabel } from "@/lib/athlete-houze/readiness-labels";
import { READINESS_LABELS } from "@/lib/athlete-houze/readiness-labels";
import { cn } from "@/lib/cn";

const STYLES: Record<ReadinessLabel, string> = {
  "usable-now": "border-emerald/40 bg-emerald/10 text-emerald",
  "guided-demo": "border-electric/40 bg-electric/10 text-electric",
  "mock-data": "border-gold/40 bg-gold/10 text-gold-light",
  "future-state": "border-white/20 bg-white/5 text-muted",
};

interface ReadinessLabelBadgeProps {
  label: ReadinessLabel;
  className?: string;
}

export function ReadinessLabelBadge({ label, className }: ReadinessLabelBadgeProps) {
  const config = READINESS_LABELS[label];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-hud text-[9px] uppercase tracking-wider",
        STYLES[label],
        className,
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {config.display}
    </span>
  );
}
