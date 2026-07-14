"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/cn";
import { USER_JOURNEY_FLOW } from "@/lib/ecosystem/visual-map-data";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import type { DetailSelection } from "./DetailDrawer";

interface UserJourneyMapProps {
  onSelect?: (selection: DetailSelection) => void;
  className?: string;
}

export function UserJourneyMap({ onSelect, className }: UserJourneyMapProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const reduced = useReducedMotion();

  return (
    <div className={cn("relative", className)}>
      <div className="overflow-x-auto pb-4">
        <div className="relative flex min-w-[720px] items-start gap-0 px-2 sm:min-w-0 sm:flex-wrap sm:justify-between">
          <svg
            className="pointer-events-none absolute left-0 right-0 top-6 hidden h-4 sm:block"
            viewBox="0 0 100 4"
            preserveAspectRatio="none"
            aria-hidden
          >
            <motion.path
              d="M 2 2 L 98 2"
              fill="none"
              stroke="#c9a962"
              strokeWidth="0.5"
              strokeOpacity="0.4"
              strokeDasharray={reduced ? undefined : "2 1.5"}
              animate={reduced ? undefined : { strokeDashoffset: [0, -6] }}
              transition={
                reduced ? undefined : { duration: 2.5, repeat: Infinity, ease: "linear" }
              }
            />
          </svg>

          {USER_JOURNEY_FLOW.map((step, index) => {
            const active = activeIndex === index;
            return (
              <button
                key={step.id}
                type="button"
                className={cn(
                  "group relative flex w-[4.5rem] shrink-0 flex-col items-center gap-2 sm:w-auto sm:flex-1",
                  "focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
                )}
                onMouseEnter={() => setActiveIndex(index)}
                onFocus={() => setActiveIndex(index)}
                onClick={() =>
                  onSelect?.({
                    type: "journey",
                    data: {
                      label: step.label,
                      summary: step.summary,
                      modules: step.modules,
                    },
                  })
                }
                aria-label={`${step.label}: ${step.summary}`}
              >
                <motion.div
                  className={cn(
                    "relative flex h-12 w-12 items-center justify-center rounded-full border-2 bg-graphite/90 text-lg transition-colors",
                    active
                      ? "border-gold/70 text-gold shadow-[0_0_20px_rgba(201,169,98,0.35)]"
                      : "border-white/15 text-white/80 group-hover:border-white/35",
                  )}
                  animate={active && !reduced ? { scale: [1, 1.06, 1] } : { scale: 1 }}
                  transition={
                    active && !reduced
                      ? { duration: 1.5, repeat: Infinity, ease: "easeInOut" }
                      : undefined
                  }
                >
                  {step.icon}
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-gold/20 font-hud text-[8px] text-gold">
                    {index + 1}
                  </span>
                </motion.div>
                <span
                  className={cn(
                    "max-w-[4.5rem] text-center font-display text-[10px] leading-tight sm:max-w-none sm:text-xs",
                    active ? "text-white" : "text-muted",
                  )}
                >
                  {step.label}
                </span>
                {active && (
                  <span className="hidden max-w-[5.5rem] text-center text-[9px] leading-snug text-muted sm:block">
                    {step.summary}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4 rounded-sm border border-white/10 bg-graphite/50 px-4 py-3 sm:hidden">
        <p className="font-display text-sm text-white">
          {USER_JOURNEY_FLOW[activeIndex]!.label}
        </p>
        <p className="mt-1 text-xs text-muted">
          {USER_JOURNEY_FLOW[activeIndex]!.summary}
        </p>
      </div>
    </div>
  );
}
