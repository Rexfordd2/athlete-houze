"use client";

import { motion } from "framer-motion";
import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import { ReadinessLabelBadge } from "./ReadinessLabelBadge";
import { staggerContainer, staggerItem } from "../visual/motion-presets";

const ACTIONS = [
  {
    id: "proof-checklist",
    title: "Build your proof checklist",
    description: "See missing film, measurables, and story assets.",
    href: "/dashboard/passport",
    hash: "#proof-assets",
    label: "usable-now" as const,
  },
  {
    id: "readiness-gaps",
    title: "See your readiness gaps",
    description: "Recruiting-readiness and sponsor-readiness checks.",
    href: "/dashboard/passport",
    hash: "#readiness",
    label: "usable-now" as const,
  },
  {
    id: "seven-day-plan",
    title: "Generate a 7-day plan",
    description: "Autopilot actions you can copy today.",
    href: "/dashboard/passport",
    hash: "#autopilot",
    label: "usable-now" as const,
  },
  {
    id: "coach-outreach",
    title: "Draft coach outreach",
    description: "Draft-only message — human-reviewed.",
    href: "/dashboard/recruiting-board",
    hash: "",
    label: "usable-now" as const,
  },
  {
    id: "parent-summary",
    title: "Share a parent/coach summary",
    description: "Safe snapshot with no outcome guarantees.",
    href: "/dashboard/passport",
    hash: "#summary",
    label: "usable-now" as const,
  },
] as const;

interface WhatYouCanDoTodayProps {
  className?: string;
}

export function WhatYouCanDoToday({ className }: WhatYouCanDoTodayProps) {
  return (
    <section className={className} aria-labelledby="what-you-can-do-today">
      <p className="font-hud text-[10px] uppercase tracking-[0.25em] text-gold">
        Usable now
      </p>
      <h2 id="what-you-can-do-today" className="mt-2 font-display text-xl text-white">
        What you can do today
      </h2>
      <p className="mt-1 text-sm text-muted">
        Put in a few details. Athlete Houze shows what to do next.
      </p>

      <motion.div
        className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
        variants={staggerContainer}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true }}
      >
        {ACTIONS.map((action) => (
          <motion.div key={action.id} variants={staggerItem}>
            <PrefetchSafeLink
              href={`${action.href}${action.hash}`}
              className="group flex h-full flex-col rounded-xl border border-white/10 bg-graphite/50 p-4 transition hover:-translate-y-0.5 hover:border-gold/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              <ReadinessLabelBadge label={action.label} />
              <h3 className="mt-3 font-display text-base text-white group-hover:text-gold">
                {action.title}
              </h3>
              <p className="mt-1 flex-1 text-xs text-muted">{action.description}</p>
              <span className="mt-3 font-hud text-[10px] uppercase tracking-wider text-electric">
                Open →
              </span>
            </PrefetchSafeLink>
          </motion.div>
        ))}
      </motion.div>
    </section>
  );
}
