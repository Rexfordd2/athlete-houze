"use client";

import { motion, useInView } from "framer-motion";
import { useRef } from "react";
import { HUDIcon, type HUDIconId } from "@/components/icons/HUDIcons";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { hudStats } from "@/lib/buildings";
import { hudReveal } from "@/lib/motion";
import { cn } from "@/lib/cn";

function HUDStatCard({
  iconId,
  label,
  value,
  description,
  index,
}: {
  iconId: HUDIconId;
  label: string;
  value: string;
  description: string;
  index: number;
}) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-50px" });
  const reducedMotion = useReducedMotion();

  return (
    <motion.div
      ref={ref}
      variants={hudReveal}
      initial="hidden"
      animate={inView ? "visible" : "hidden"}
      transition={{ delay: index * 0.06 }}
      className="glass-hud hud-bracket border-b border-white/5 p-4 md:border-b-0"
    >
      <div className="mb-3 flex items-center justify-between">
        <HUDIcon id={iconId} className="text-gold" />
        <span className="font-hud text-[10px] tracking-[0.2em] text-muted uppercase">
          {label}
        </span>
      </div>
      <motion.p
        className="font-display text-2xl tracking-wide text-white md:text-3xl"
        initial={reducedMotion ? false : { opacity: 0, y: 8 }}
        animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
        transition={{ delay: index * 0.06 + 0.15, duration: 0.4 }}
      >
        {value}
      </motion.p>
      <p className="mt-1 font-hud text-xs text-muted">{description}</p>
    </motion.div>
  );
}

export function HUDOverlay() {
  return (
    <div className="pointer-events-none absolute inset-0 hidden md:block" aria-hidden>
      <div className="absolute top-24 left-4 md:left-8">
        <div className="glass-hud px-3 py-2 font-hud text-[10px] tracking-[0.25em] text-emerald uppercase">
          Campus Status: Online
        </div>
      </div>
      <div className="absolute top-24 right-4 text-right md:right-8">
        <div className="glass-hud px-3 py-2 font-hud text-[10px] tracking-[0.25em] text-electric uppercase">
          Virtual Performance Campus v1.0
        </div>
      </div>
    </div>
  );
}

export function HUDStatsSection() {
  return (
    <section className="relative px-4 py-16 md:px-8 lg:px-16">
      <div className="mx-auto max-w-7xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="mb-10 text-center"
        >
          <p className="font-hud text-xs tracking-[0.3em] text-gold uppercase">
            Campus Overview
          </p>
          <h2 className="mt-3 font-display text-2xl tracking-wide text-white md:text-4xl">
            Built for the Future of Sports
          </h2>
        </motion.div>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-white/10 bg-white/10 md:grid-cols-4 md:gap-4 md:border-0 md:bg-transparent">
          {hudStats.map((stat, i) => (
            <HUDStatCard
              key={stat.id}
              iconId={stat.id}
              label={stat.label}
              value={stat.value}
              description={stat.description}
              index={i}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

export function HeroHUDStrip({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-center gap-3 font-hud text-[10px] tracking-[0.2em] text-muted uppercase lg:justify-start",
        className,
      )}
    >
      <span className="inline-block h-2 w-2 rounded-full bg-emerald motion-safe:animate-pulse" />
      Campus Status: Online
      <span className="text-white/20">|</span>
      9 Campus Areas Active
    </div>
  );
}
