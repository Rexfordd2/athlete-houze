"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/cn";
import { VISUAL_STAKEHOLDERS, polarToPercent } from "@/lib/ecosystem/visual-map-data";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import type { DetailSelection } from "./DetailDrawer";

interface StakeholderMapProps {
  onSelect?: (selection: DetailSelection) => void;
  className?: string;
}

export function StakeholderMap({ onSelect, className }: StakeholderMapProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const reduced = useReducedMotion();

  return (
    <div className={cn("relative", className)}>
      <div className="relative mx-auto aspect-[4/3] w-full max-w-4xl sm:aspect-[16/10]">
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox="0 0 100 75"
          preserveAspectRatio="xMidYMid meet"
          aria-hidden
        >
          {VISUAL_STAKEHOLDERS.map((stakeholder) => {
            const pos = polarToPercent(stakeholder.angle, 30, 50, 37.5);
            const active = activeId === stakeholder.id;
            return (
              <motion.line
                key={stakeholder.id}
                x1={50}
                y1={37.5}
                x2={pos.x}
                y2={pos.y}
                stroke="#c9a962"
                strokeWidth={active ? 0.4 : 0.2}
                strokeOpacity={active ? 0.8 : 0.25}
                strokeDasharray={reduced ? undefined : "1 1"}
                animate={reduced ? undefined : { strokeDashoffset: [0, -3] }}
                transition={
                  reduced ? undefined : { duration: 3, repeat: Infinity, ease: "linear" }
                }
              />
            );
          })}
        </svg>

        <div className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
          <div className="flex h-20 w-20 flex-col items-center justify-center rounded-full border-2 border-gold/50 bg-graphite/90 shadow-[0_0_24px_rgba(201,169,98,0.3)] sm:h-24 sm:w-24">
            <span className="font-display text-sm text-white sm:text-base">Athlete</span>
            <span className="font-display text-sm text-gold sm:text-base">Houze</span>
          </div>
        </div>

        {VISUAL_STAKEHOLDERS.map((stakeholder) => {
          const pos = polarToPercent(stakeholder.angle, 30, 50, 37.5);
          const active = activeId === stakeholder.id;

          return (
            <button
              key={stakeholder.id}
              type="button"
              className={cn(
                "absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5 transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
                active ? "z-20 scale-110" : "hover:z-10 hover:scale-105",
              )}
              style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
              onMouseEnter={() => setActiveId(stakeholder.id)}
              onMouseLeave={() => setActiveId(null)}
              onClick={() => onSelect?.({ type: "stakeholder", data: stakeholder })}
              aria-label={`${stakeholder.role}: ${stakeholder.benefit}`}
            >
              <div
                className={cn(
                  "flex h-12 w-12 items-center justify-center rounded-full border-2 bg-graphite/90 font-display text-lg transition-all sm:h-14 sm:w-14",
                  active
                    ? "border-gold/70 text-gold shadow-[0_0_20px_rgba(201,169,98,0.4)]"
                    : "border-white/20 text-white/90",
                )}
              >
                {stakeholder.icon}
              </div>
              <span className="max-w-[5rem] font-display text-[10px] leading-tight text-white sm:text-xs">
                {stakeholder.shortLabel}
              </span>
              {active && (
                <span className="max-w-[6.5rem] text-[9px] leading-snug text-muted">
                  {stakeholder.benefit}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
