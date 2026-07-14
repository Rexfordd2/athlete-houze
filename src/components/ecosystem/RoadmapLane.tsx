"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/cn";
import { ECOSYSTEM_MODULES } from "@/lib/ecosystem";
import { FOUNDER_INTERNAL_MODULE_IDS } from "@/lib/ecosystem";
import { ROADMAP_ITEMS } from "@/lib/ecosystem/visual-map-data";
import type { TimelineBucketId } from "@/lib/ecosystem";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import type { DetailSelection } from "./DetailDrawer";

const LANE_META: Record<
  TimelineBucketId,
  { title: string; subtitle: string; border: string; header: string; glow: string }
> = {
  now: {
    title: "Now / MVP",
    subtitle: "Core engine live or in demo",
    border: "border-emerald/30",
    header: "text-emerald",
    glow: "from-emerald/10",
  },
  "near-term": {
    title: "Near-Term",
    subtitle: "Next integrations & surfaces",
    border: "border-gold/30",
    header: "text-gold-light",
    glow: "from-gold/10",
  },
  "future-state": {
    title: "Future-State",
    subtitle: "Full ecosystem vision",
    border: "border-electric/30",
    header: "text-electric",
    glow: "from-electric/10",
  },
};

const LANES: TimelineBucketId[] = ["now", "near-term", "future-state"];

interface RoadmapLaneProps {
  onSelect?: (selection: DetailSelection) => void;
  className?: string;
}

export function RoadmapLane({ onSelect, className }: RoadmapLaneProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const reduced = useReducedMotion();

  return (
    <div className={cn("grid gap-4 lg:grid-cols-3", className)}>
      {LANES.map((laneId, laneIndex) => {
        const meta = LANE_META[laneId];
        const items = ROADMAP_ITEMS.filter(
          (item) =>
            item.phase === laneId &&
            (!item.moduleId || !FOUNDER_INTERNAL_MODULE_IDS.has(item.moduleId)),
        );

        return (
          <motion.div
            key={laneId}
            className={cn(
              "relative overflow-hidden rounded-sm border bg-graphite/50 p-4 backdrop-blur-sm",
              meta.border,
            )}
            initial={reduced ? false : { opacity: 0, y: 16 }}
            whileInView={reduced ? undefined : { opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-40px" }}
            transition={{ delay: laneIndex * 0.12, duration: 0.45 }}
          >
            <div
              className={cn(
                "pointer-events-none absolute inset-0 bg-gradient-to-b to-transparent opacity-60",
                meta.glow,
              )}
              aria-hidden
            />
            <div className="relative">
              <h3 className={cn("font-display text-lg", meta.header)}>{meta.title}</h3>
              <p className="mt-0.5 text-xs text-muted">{meta.subtitle}</p>

              <div className="mt-4 flex flex-wrap gap-2">
                {items.map((item, itemIndex) => {
                  const mod = item.moduleId
                    ? ECOSYSTEM_MODULES.find((m) => m.id === item.moduleId)
                    : undefined;
                  const active = hoveredId === item.id;

                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      className={cn(
                        "rounded-full border px-3 py-1.5 font-hud text-[10px] tracking-wider uppercase transition-all",
                        active
                          ? "border-gold/60 bg-gold/15 text-gold"
                          : "border-white/15 bg-white/5 text-muted hover:border-white/30 hover:text-white",
                      )}
                      onMouseEnter={() => setHoveredId(item.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      onClick={() => {
                        if (mod) onSelect?.({ type: "module", data: mod });
                      }}
                      initial={reduced ? false : { opacity: 0, scale: 0.9 }}
                      whileInView={reduced ? undefined : { opacity: 1, scale: 1 }}
                      viewport={{ once: true }}
                      transition={{ delay: laneIndex * 0.1 + itemIndex * 0.04 }}
                      disabled={!mod}
                    >
                      {item.label}
                    </motion.button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
