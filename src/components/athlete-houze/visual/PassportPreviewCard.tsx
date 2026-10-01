"use client";

import { motion, useReducedMotion } from "framer-motion";
import {
  DEMO_ATHLETE_PASSPORT,
  DEMO_AUTOPILOT_MISSIONS,
  DEMO_MOMENTUM,
} from "@/lib/athlete-houze";
import { MomentumRing, MomentumBars } from "./MomentumRing";
import { staggerContainer, staggerItem } from "./motion-presets";

interface PassportPreviewCardProps {
  /** Show compact product-screen layout for above-the-fold dashboard */
  productScreen?: boolean;
}

export function PassportPreviewCard({ productScreen = false }: PassportPreviewCardProps) {
  const reduced = useReducedMotion();
  const athlete = DEMO_ATHLETE_PASSPORT;
  const topMission = DEMO_AUTOPILOT_MISSIONS[0];

  if (productScreen) {
    return (
      <motion.div
        className="overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-graphite/95 to-carbon/80 shadow-[0_0_40px_rgba(0,180,255,0.08)]"
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
      >
        <div className="border-b border-white/10 bg-graphite/60 px-4 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-hud text-[10px] uppercase tracking-[0.25em] text-gold">
              Athlete Passport
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald/30 bg-emerald/10 px-2.5 py-0.5 font-hud text-[9px] uppercase tracking-wider text-emerald">
              <span aria-hidden>🔒</span>
              Parent-safe share
            </span>
          </div>
        </div>

        <div className="grid gap-4 p-4 md:grid-cols-12 md:p-5">
          <motion.div variants={staggerItem} className="md:col-span-4">
            <div className="rounded-xl border border-white/10 bg-graphite/50 p-4">
              <h2 className="font-display text-xl text-white">{athlete.displayName}</h2>
              <p className="mt-1 text-sm text-muted">
                {athlete.position} · &apos;{String(athlete.gradYear).slice(2)} · {athlete.school}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <ReadinessTag label="Recruiting-ready" status="progress" />
                <ReadinessTag label="Sponsor-ready" status="draft" />
              </div>
            </div>
          </motion.div>

          <motion.div variants={staggerItem} className="md:col-span-3">
            <div className="flex h-full flex-col items-center justify-center rounded-xl border border-white/10 bg-graphite/50 p-3">
              <MomentumRing
                score={DEMO_MOMENTUM.overall}
                size={110}
                sublabel="Activity signals"
              />
            </div>
          </motion.div>

          <motion.div variants={staggerItem} className="md:col-span-3">
            <div className="flex h-full flex-col rounded-xl border border-dashed border-white/20 bg-carbon/60 p-3">
              <p className="font-hud text-[10px] uppercase tracking-wider text-gold">Proof / film</p>
              <div className="mt-2 flex flex-1 flex-col items-center justify-center rounded-lg border border-white/10 bg-graphite/40 py-4">
                <motion.div
                  className="flex h-12 w-12 items-center justify-center rounded-full border border-gold/40 bg-gold/10"
                  initial={reduced ? false : { scale: 0.9, opacity: 0.7 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.5 }}
                >
                  <span className="text-gold">▶</span>
                </motion.div>
                <p className="mt-2 text-xs text-white">Route tree session</p>
                <p className="text-[10px] text-muted">Demo clip · mock</p>
              </div>
            </div>
          </motion.div>

          <motion.div variants={staggerItem} className="md:col-span-2">
            <div className="flex h-full flex-col rounded-xl border border-electric/30 bg-electric/5 p-3">
              <p className="font-hud text-[10px] uppercase tracking-wider text-electric">
                Autopilot · Next
              </p>
              <p className="mt-2 font-display text-sm text-white">{topMission?.title}</p>
              <p className="mt-1 flex-1 text-[10px] text-muted line-clamp-3">
                {topMission?.description}
              </p>
              <p className="mt-2 font-hud text-[9px] uppercase tracking-wider text-amber-200/80">
                Draft only · human review
              </p>
            </div>
          </motion.div>
        </div>

        <div className="border-t border-white/10 px-4 py-3 md:px-5">
          <MomentumBars
            training={DEMO_MOMENTUM.training}
            proof={DEMO_MOMENTUM.proof}
            visibility={DEMO_MOMENTUM.visibility}
            readiness={DEMO_MOMENTUM.readiness}
          />
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      className="overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-graphite/90 to-graphite/50"
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
    >
      <div className="relative p-6">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-electric/10 blur-3xl" />
        <motion.div variants={staggerItem} className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-hud text-[10px] uppercase tracking-[0.25em] text-gold">Athlete Passport</p>
            <h2 className="mt-2 font-display text-2xl text-white md:text-3xl">{athlete.displayName}</h2>
            <p className="mt-1 text-sm text-muted">
              {athlete.position} · &apos;{String(athlete.gradYear).slice(2)}
            </p>
            <p className="mt-1 text-xs text-muted">{athlete.school}</p>
          </div>
          <div className="rounded-full border border-electric/30 bg-electric/10 px-3 py-1">
            <span className="font-hud text-[10px] uppercase tracking-wider text-electric">
              {athlete.archetype.split("/")[0]?.trim()}
            </span>
          </div>
        </motion.div>

        <motion.div
          variants={staggerItem}
          className="mt-6 flex flex-col items-center gap-6 lg:flex-row lg:items-start"
        >
          <MomentumRing
            score={DEMO_MOMENTUM.overall}
            size={140}
            sublabel="Activity signals — not outcome guarantees"
          />
          <div className="w-full flex-1 lg:max-w-xs">
            <MomentumBars
              training={DEMO_MOMENTUM.training}
              proof={DEMO_MOMENTUM.proof}
              visibility={DEMO_MOMENTUM.visibility}
              readiness={DEMO_MOMENTUM.readiness}
            />
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}

interface ReadinessTagProps {
  label: string;
  status: "ready" | "progress" | "draft";
}

export function ReadinessTag({ label, status }: ReadinessTagProps) {
  const styles = {
    ready: "border-emerald/40 bg-emerald/10 text-emerald",
    progress: "border-gold/40 bg-gold/10 text-gold-light",
    draft: "border-white/20 bg-white/5 text-muted",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-hud text-[10px] uppercase tracking-wider ${styles[status]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}
