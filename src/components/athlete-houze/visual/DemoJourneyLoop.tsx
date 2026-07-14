"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AnimatedFlowLine } from "./AnimatedFlowLine";
import { DEMO_JOURNEY_LOOP } from "./visual-data";
import { staggerContainer, staggerItem } from "./motion-presets";

interface DemoJourneyLoopProps {
  intervalMs?: number;
  className?: string;
}

export function DemoJourneyLoop({ intervalMs = 2500, className = "" }: DemoJourneyLoopProps) {
  const reduced = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (reduced) return;
    const interval = setInterval(() => {
      setActiveIndex((i) => (i + 1) % DEMO_JOURNEY_LOOP.length);
    }, intervalMs);
    return () => clearInterval(interval);
  }, [intervalMs, reduced]);

  return (
    <motion.div
      className={`relative overflow-hidden rounded-xl border border-white/10 bg-carbon/60 p-4 ${className}`}
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      aria-label="Animated sample athlete journey"
    >
      <div className="overflow-x-auto pb-1">
        <div className="flex min-w-max items-center gap-0.5">
          {DEMO_JOURNEY_LOOP.map((step, i) => {
            const active = i === activeIndex;
            return (
              <div key={step.id} className="flex items-center">
                <motion.div
                  variants={staggerItem}
                  className={`rounded-lg border px-3 py-2 text-center transition ${
                    active
                      ? "border-gold/50 bg-gold/10 shadow-[0_0_16px_rgba(201,169,98,0.15)]"
                      : "border-white/10 bg-graphite/50"
                  }`}
                  aria-current={active ? "step" : undefined}
                >
                  <span
                    className={`font-hud text-[9px] uppercase tracking-wider ${
                      active ? "text-gold-light" : "text-muted"
                    }`}
                  >
                    {step.label}
                  </span>
                </motion.div>
                {i < DEMO_JOURNEY_LOOP.length - 1 ? (
                  <AnimatedFlowLine
                    animated={active || i === activeIndex - 1}
                    className="w-4 md:w-6"
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
      <p className="mt-3 text-xs text-muted">
        {reduced
          ? `Journey: ${DEMO_JOURNEY_LOOP.map((s) => s.label).join(" → ")}`
          : DEMO_JOURNEY_LOOP[activeIndex]?.journeyHint}
      </p>
    </motion.div>
  );
}
