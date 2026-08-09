"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

const LIVE_SIGNALS = [
  { module: "Athlete Graph", event: "Session linked to profile spine", accent: "#00b4ff" },
  { module: "Momentum", event: "Training consistency signal +4", accent: "#c9a962" },
  { module: "Autopilot", event: "Next mission unlocked — film review", accent: "#10b981" },
  { module: "Passport", event: "Proof tile refreshed", accent: "#f0d78c" },
  { module: "Recruiting Board", event: "Target school fit recalculated", accent: "#00b4ff" },
] as const;

export function LiveSignalFeed() {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reduced) return;
    const interval = setInterval(() => {
      setIndex((i) => (i + 1) % LIVE_SIGNALS.length);
    }, 2200);
    return () => clearInterval(interval);
  }, [reduced]);

  const signal = LIVE_SIGNALS[index];

  return (
    <div
      className="overflow-hidden rounded-xl border border-white/10 bg-carbon/70 p-3 backdrop-blur-md"
      aria-live="polite"
      aria-label="Live system signals"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="font-hud text-[9px] uppercase tracking-[0.2em] text-gold">System pulse</p>
        {!reduced ? (
          <motion.span
            className="h-1.5 w-1.5 rounded-full bg-emerald"
            animate={{ opacity: [0.4, 1, 0.4] }}
            transition={{ duration: 1.4, repeat: Infinity }}
            aria-hidden
          />
        ) : null}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={signal.module}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.35 }}
          className="mt-2"
        >
          <p className="font-hud text-[10px] uppercase tracking-wider" style={{ color: signal.accent }}>
            {signal.module}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-white/85">{signal.event}</p>
        </motion.div>
      </AnimatePresence>

      <div className="mt-3 flex gap-1">
        {LIVE_SIGNALS.map((s, i) => (
          <div
            key={s.module}
            className={`h-0.5 flex-1 rounded-full transition ${
              i === index ? "bg-electric" : "bg-white/10"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
