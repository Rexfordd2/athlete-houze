"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { getSystemModuleById } from "@/lib/athlete-houze/system-stack";
import { AnimatedFlowLine } from "./AnimatedFlowLine";
import { FlowIcon } from "./icons";
import { HERO_SYSTEM_LOOP } from "./visual-data";
import { staggerContainer, staggerItem } from "./motion-presets";

interface HeroSystemLoopProps {
  /** Loop interval in ms — default ~12s for full cycle */
  intervalMs?: number;
  compact?: boolean;
  className?: string;
  /** Show 3–5 floating state cards tied to active step */
  showFloatingCards?: boolean;
}

const FLOATING_CARD_INDICES = [0, 1, 2, 4, 5];

export function HeroSystemLoop({
  intervalMs = 2400,
  compact = false,
  className = "",
  showFloatingCards = false,
}: HeroSystemLoopProps) {
  const reduced = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (reduced) return;
    const interval = setInterval(() => {
      setActiveIndex((i) => (i + 1) % HERO_SYSTEM_LOOP.length);
    }, intervalMs);
    return () => clearInterval(interval);
  }, [intervalMs, reduced]);

  const activeStep = HERO_SYSTEM_LOOP[activeIndex];

  return (
    <motion.div
      className={`relative overflow-hidden rounded-2xl border border-white/10 bg-graphite/40 ${compact ? "p-4 md:p-5" : "p-4 md:p-6"} ${className}`}
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      aria-label="Animated Athlete Houze system loop"
      aria-live="polite"
    >
      <div className="pointer-events-none absolute inset-0 grid-overlay opacity-30" />

      {showFloatingCards && !reduced ? (
        <div className="relative mb-3 flex flex-wrap justify-center gap-2">
          {FLOATING_CARD_INDICES.map((loopIdx) => {
            const step = HERO_SYSTEM_LOOP[loopIdx];
            if (!step) return null;
            const isActive = loopIdx === activeIndex;
            return (
              <motion.div
                key={step.id}
                className={`rounded-lg border px-2.5 py-1.5 text-center transition ${
                  isActive
                    ? "border-electric/50 bg-electric/15 shadow-[0_0_12px_rgba(0,180,255,0.2)]"
                    : "border-white/10 bg-carbon/50 opacity-60"
                }`}
                animate={isActive ? { y: [0, -3, 0] } : { y: 0 }}
                transition={{ duration: 0.5 }}
              >
                <p className="font-hud text-[8px] uppercase tracking-wider text-electric">
                  {step.label}
                </p>
                {isActive ? (
                  <p className="mt-0.5 max-w-[88px] text-[8px] leading-tight text-muted line-clamp-2">
                    {step.journeyHint}
                  </p>
                ) : null}
              </motion.div>
            );
          })}
        </div>
      ) : null}

      {/* Compact view scrolls horizontally, so it must be reachable by keyboard. */}
      <div
        className={`relative ${compact ? "focus-ring overflow-x-auto pb-2" : ""}`}
        {...(compact
          ? {
              tabIndex: 0,
              role: "region",
              "aria-label": "Athlete Houze system loop — scroll to see all steps",
            }
          : {})}
      >
        <div
          className={`flex items-center ${compact ? "min-w-max gap-0.5 px-1" : "flex-wrap justify-center gap-1 md:gap-2"}`}
        >
          {HERO_SYSTEM_LOOP.map((step, i) => {
            const active = i === activeIndex;
            const mod = step.moduleId ? getSystemModuleById(step.moduleId) : null;

            return (
              <div key={step.id} className="flex items-center">
                <motion.div
                  variants={staggerItem}
                  className={`relative flex flex-col items-center gap-1 rounded-xl border px-3 py-2 text-center transition ${
                    active
                      ? "border-electric/60 bg-electric/10 shadow-[0_0_20px_rgba(0,180,255,0.2)]"
                      : "border-white/10 bg-graphite/60"
                  } ${compact ? "min-w-[72px]" : "min-w-[88px] md:min-w-[96px]"}`}
                  animate={active && !reduced ? { scale: [1, 1.04, 1] } : { scale: 1 }}
                  transition={{ duration: 0.45 }}
                  aria-current={active ? "step" : undefined}
                >
                  <div
                    className={`flex items-center justify-center rounded-lg border bg-carbon/60 ${
                      compact ? "h-8 w-8" : "h-10 w-10"
                    } ${active ? "border-electric/40 text-electric" : "border-white/10 text-gold"}`}
                  >
                    <FlowIcon name={step.icon} />
                  </div>
                  <span
                    className={`font-hud uppercase tracking-wider ${
                      compact ? "text-[8px]" : "text-[9px] md:text-[10px]"
                    } ${active ? "text-electric" : "text-muted"}`}
                  >
                    {step.label}
                  </span>
                  {mod && !compact ? (
                    <span className="text-[8px] text-muted/80">{mod.role.split("·")[0]?.trim()}</span>
                  ) : null}
                  {active && !reduced ? (
                    <motion.div
                      layoutId="hero-loop-pulse"
                      className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-electric/30"
                    />
                  ) : null}
                </motion.div>
                {i < HERO_SYSTEM_LOOP.length - 1 ? (
                  <AnimatedFlowLine
                    animated={active || i === activeIndex - 1}
                    className={compact ? "w-4 md:w-6" : "w-5 md:w-8"}
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {!reduced ? (
        <p className="relative mt-3 text-center font-hud text-[9px] uppercase tracking-wider text-electric">
          {activeStep?.journeyHint}
        </p>
      ) : (
        <p className="relative mt-3 text-center text-xs text-muted">
          System loop: {HERO_SYSTEM_LOOP.map((s) => s.label).join(" → ")}
        </p>
      )}
    </motion.div>
  );
}
