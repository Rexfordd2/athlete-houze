"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";
import { motion } from "framer-motion";
import { DEMO_ATHLETE_PASSPORT, DEMO_MOMENTUM } from "@/lib/athlete-houze";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { HeroSystemLoop } from "./HeroSystemLoop";
import { LiveSignalFeed } from "./LiveSignalFeed";
import { MomentumRing } from "./MomentumRing";

const GrowthPulseCanvas = dynamic(
  () =>
    import("./GrowthPulseCanvas").then((m) => m.GrowthPulseCanvas),
  { ssr: false },
);

interface LiveGrowthStageProps {
  /** Tighter layout for above-the-fold hero */
  variant?: "hero" | "default";
}

export function LiveGrowthStage({ variant = "default" }: LiveGrowthStageProps) {
  const reduced = useReducedMotion();
  const athlete = DEMO_ATHLETE_PASSPORT;
  const compact = variant === "hero";

  return (
    <motion.div
      className="relative"
      initial={{ opacity: 1, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
    >
      <div
        className={`pointer-events-none absolute -z-10 opacity-60 ${compact ? "-inset-4 md:-inset-6" : "-inset-8 md:-inset-12"}`}
      >
        {!reduced ? (
          <Suspense fallback={null}>
            <GrowthPulseCanvas />
          </Suspense>
        ) : (
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(0,180,255,0.12),transparent_65%)]" />
        )}
      </div>

      <div
        className={`relative overflow-hidden rounded-2xl border border-white/10 bg-graphite/30 shadow-[0_0_60px_rgba(0,180,255,0.08)] backdrop-blur-sm ${compact ? "p-3 md:p-4" : "p-4 md:p-5"}`}
      >
        <div className="pointer-events-none absolute inset-0 grid-overlay opacity-25" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_70%_0%,rgba(201,169,98,0.08),transparent_55%)]" />

        <div className="relative mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-gold/30 bg-gold/10 font-display text-sm text-gold">
              {athlete.displayName
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)}
            </div>
            <div>
              <p className="font-hud text-[9px] uppercase tracking-[0.2em] text-gold">
                Sample preview · not a live athlete
              </p>
              <p className="font-display text-sm text-white">{athlete.displayName}</p>
              <p className="text-[11px] text-muted">
                {athlete.position} · Class of {athlete.gradYear}
              </p>
            </div>
          </div>
          <MomentumRing score={DEMO_MOMENTUM.overall} size={72} label="" sublabel="" />
        </div>

        <HeroSystemLoop intervalMs={1800} compact={compact} showFloatingCards={!compact} />

        <div className="relative mt-4 grid gap-3 sm:grid-cols-2">
          <LiveSignalFeed />
          <div className="rounded-xl border border-white/10 bg-carbon/60 p-3">
            <p className="font-hud text-[9px] uppercase tracking-[0.2em] text-electric">
              Growth loop active
            </p>
            <p className="mt-2 text-xs leading-relaxed text-white/80">
              Every action feeds the Athlete Graph — momentum, autopilot, passport, and recruiter
              surfaces stay in sync.
            </p>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
