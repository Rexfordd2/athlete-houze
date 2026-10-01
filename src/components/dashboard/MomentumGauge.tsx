import { cn } from "@/lib/cn";
import type { MomentumScore, MomentumStatus } from "@/lib/athlete-graph/types";

interface MomentumGaugeProps {
  label: string;
  momentum: MomentumScore;
  accent?: "gold" | "electric" | "emerald";
}

const accentMap = {
  gold: "stroke-gold",
  electric: "stroke-electric",
  emerald: "stroke-emerald",
};

const statusColor: Record<MomentumStatus, string> = {
  weak: "text-red-300",
  building: "text-muted",
  strong: "text-gold",
  elite: "text-emerald",
};

export function MomentumGauge({
  label,
  momentum,
  accent = "gold",
}: MomentumGaugeProps) {
  const clamped = Math.min(100, Math.max(0, momentum.score));
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative h-24 w-24">
        <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
          <circle
            cx="48"
            cy="48"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="8"
          />
          <circle
            cx="48"
            cy="48"
            r={radius}
            fill="none"
            className={cn(accentMap[accent])}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center font-hud text-lg font-semibold text-white">
          {clamped}
        </span>
      </div>
      <p className="text-center font-hud text-xs uppercase tracking-wider text-muted">
        {label}
      </p>
      <p className={cn("text-center font-hud text-[10px] uppercase", statusColor[momentum.status])}>
        {momentum.status}
      </p>
    </div>
  );
}
