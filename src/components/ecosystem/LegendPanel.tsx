"use client";

import { cn } from "@/lib/cn";

interface LegendPanelProps {
  className?: string;
  compact?: boolean;
}

export function LegendPanel({ className, compact }: LegendPanelProps) {
  const items = [
    { label: "Now / MVP", color: "bg-emerald", border: "border-emerald/50" },
    { label: "Near-Term", color: "bg-gold", border: "border-gold/50" },
    { label: "Future", color: "bg-electric", border: "border-electric/50" },
  ];

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-3 rounded-sm border border-white/10 bg-graphite/60 px-4 py-3 backdrop-blur-sm",
        className,
      )}
    >
      {!compact && (
        <span className="font-hud text-[10px] tracking-[0.2em] text-gold uppercase">
          Legend
        </span>
      )}
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-2">
          <span className={cn("h-2 w-2 rounded-full", item.color, item.border, "border")} />
          <span className="text-xs text-muted">{item.label}</span>
        </div>
      ))}
      <span className="hidden text-white/20 sm:inline">|</span>
      <span className="text-[10px] text-muted">
        Click any node for details · Hover to highlight connections
      </span>
    </div>
  );
}
